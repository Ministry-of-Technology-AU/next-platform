import 'server-only';
import qs from 'qs';
import { z } from 'zod';
import { strapiGet } from '@/lib/apis/strapi';
import { sharedCache } from '@/lib/cache/shared';
import { CACHE_TAGS } from '@/lib/cache/tags';
import { matchesResource, toGoogleEmbedUrl } from '../utils';
import { collaborators } from '../collaborators';
import { PAGE_SIZE, type WikiData, type WikiDocument, type WikiDocumentBody, type WikiPage, type WikiSummary } from '../types';

const cache = { tags: [CACHE_TAGS.ashokaWiki], revalidate: 86400 } as const;
const id = z.number().int().positive().transform(String);
const tag = z.object({ name: z.string().trim().min(1) });
const tags = z.array(tag).nullish().transform((items) =>
  Array.from(new Set((items ?? []).map((item) => item.name))),
);
const named = z.object({ id, attributes: tag });
const category = named.extend({
  attributes: named.shape.attributes.extend({
    parent: z.object({ data: z.object({ id }).nullable() }),
    collaborator: z.enum(Object.keys(collaborators) as (keyof typeof collaborators)[]).nullish(),
  }),
});
const resource = z.object({
  id,
  attributes: z.object({
    name: z.string().trim().min(1),
    updatedAt: z.string(),
    submittedBy: z.string().trim().min(1),
    link: z.string().nullish(),
    content: z.string().nullish(),
    category: z.object({ data: z.object({ id }).nullable() }),
    tags,
  }),
});
const envelope = z.object({
  data: z.array(z.unknown()),
  meta: z.object({ pagination: z.object({ pageCount: z.number().int().nonnegative() }) }),
});

async function read(endpoint: string, params: Record<string, unknown>) {
  // Indexed arrays preserve nested AND / OR groups in Strapi v4.
  const query = qs.stringify(params, { encodeValuesOnly: true });
  return envelope.parse(await strapiGet(endpoint, query));
}

export const getWikiData = sharedCache(async (): Promise<WikiData> => {
  const folders: WikiData['folders'] = [];
  for (let page = 1; ; page++) {
    const result = await read('/wiki-categories', {
      fields: ['name', 'collaborator'], populate: { parent: { fields: ['name'] } },
      pagination: { page, pageSize: 100 }, sort: ['name:asc', 'id:asc'],
    });
    for (const row of result.data) {
      const { id, attributes: a } = category.parse(row);
      folders.push({ id, name: a.name, parentId: a.parent.data?.id ?? null, collaborator: a.collaborator ?? null });
    }
    if (page >= result.meta.pagination.pageCount) return { folders };
  }
}, ['wiki-categories'], cache);

// Keep the empty-catalogue decision short-lived even without a publish webhook.
const hasPublishedResources = sharedCache(async () => {
  const result = await read('/platform-resources', {
    fields: ['id'], publicationState: 'live', pagination: { page: 1, pageSize: 1 },
  });
  return result.data.length > 0;
}, ['wiki-has-published-resources'], { ...cache, revalidate: 60 });

export async function getInitialWikiData(): Promise<WikiData> {
  if (await hasPublishedResources()) return getWikiData();
  const { PLACEHOLDER_FOLDERS, PLACEHOLDER_DOCUMENTS } = await import('./samples');
  return { folders: PLACEHOLDER_FOLDERS, samples: PLACEHOLDER_DOCUMENTS };
}

const fields = ['name', 'submittedBy', 'updatedAt', 'link'];
const populate = { category: { fields: ['name'] }, tags: { fields: ['name'] } };

function linkBody(link: string): Extract<WikiDocumentBody, { url: string }> {
  const url = URL.parse(link);
  if (url?.protocol === 'https:' && url.pathname.toLowerCase().endsWith('.pdf')) {
    return { kind: 'pdf', url: link };
  }
  const embedUrl = toGoogleEmbedUrl(link);
  if (embedUrl) {
    return { kind: 'embed', url: link, embedUrl };
  }
  return { kind: 'link', url: link };
}

function summary(row: z.output<typeof resource>): WikiSummary {
  const a = row.attributes;
  const link = a.link?.trim();
  return {
    id: row.id, title: a.name, submittedBy: a.submittedBy, updatedAt: a.updatedAt,
    kind: link ? linkBody(link).kind : 'content', folderId: a.category.data?.id ?? '',
    tags: a.tags,
  };
}

const fetchPreview = sharedCache(async (documentId: string): Promise<WikiDocument> => {
  const result = await read('/platform-resources', {
    fields: [...fields, 'content'], populate, filters: { id: { $eq: documentId } }, pagination: { pageSize: 1 },
  });
  const row = resource.parse(result.data[0]);
  const link = row.attributes.link?.trim();
  const markdown = row.attributes.content?.trim();
  if (link) {
    if (!z.url({ protocol: /^https?$/ }).safeParse(link).success) {
      throw new Error('Invalid wiki resource link');
    }
    return {
      ...summary(row),
      body: linkBody(link),
      ...(markdown ? { markdown } : {}),
    };
  }
  if (markdown) return { ...summary(row), body: { kind: 'content', markdown } };
  throw new Error('Expected at least one valid wiki resource body (link or content)');
}, ['wiki-preview-v4'], cache);

// Probe embed URLs server-side (browsers don't fire iframe onError on cross-origin
// login redirects or X-Frame-Options blocks). Short TTL lets permission fixes take effect.
const canEmbedUrl = sharedCache(async (embedUrl: string): Promise<boolean> => {
  try {
    const res = await fetch(embedUrl, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(3000),
    });

    if (res.status === 401 || res.status === 403 || res.status === 404) {
      return false;
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location') ?? '';
      if (location.includes('accounts.google.com')) {
        return false;
      }
    }

    const xfo = res.headers.get('x-frame-options')?.trim().toLowerCase() ?? '';
    if (xfo === 'deny' || xfo === 'sameorigin') {
      return false;
    }

    return true;
  } catch {
    return true;
  }
}, ['wiki-embed-check'], { ...cache, revalidate: 300 });

export async function getPreview(documentId: string): Promise<WikiDocument> {
  const doc = await fetchPreview(documentId);
  if (doc.body.kind !== 'embed') return doc;
  if (await canEmbedUrl(doc.body.embedUrl)) return doc;
  return { ...doc, body: { kind: 'link', url: doc.body.url, previewUnavailable: true } };
}

// Components have no standalone endpoint. Build the search index lazily in
// bounded cache entries. Only matching page IDs are populated for display.
const indexRow = z.object({ id, attributes: z.object({
  name: z.string(), tags, category: resource.shape.attributes.shape.category,
}) });
const sort = ['updatedAt:desc', 'id:desc'];
const indexPage = sharedCache(async (page: number) => {
  const result = await read('/platform-resources', {
    fields: ['name'], populate, sort, pagination: { page, pageSize: 100 },
  });
  return {
    pages: result.meta.pagination.pageCount,
    rows: result.data.map((raw) => {
      const { id, attributes: a } = indexRow.parse(raw);
      return { id, name: a.name, tags: a.tags, folder: a.category.data?.id };
    }),
  };
}, ['wiki-search-index'], cache);

async function* indexRows() {
  for (let page = 1; ; page++) {
    const batch = await indexPage(page);
    yield* batch.rows;
    if (page >= batch.pages) return;
  }
}

export const getTags = sharedCache(async () => {
  const names = new Set<string>();
  for await (const row of indexRows()) {
    for (const name of row.tags) names.add(name);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}, ['wiki-component-tags'], cache);

export async function getPage(page: number, folder: string | null, query = '', selectedTags: string[] = [], favourites?: string[]): Promise<WikiPage> {
  const saved = favourites && new Set(favourites);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  let keys: string[] | undefined;
  let count = 0;
  if (words.length || selectedTags.length || (saved && saved.size > PAGE_SIZE)) {
    const children = folder ? (await getWikiData()).folders.filter((f) => f.parentId === folder) : [];
    const scope = new Set([folder, ...children.map((f) => f.id)]);
    keys = [];
    for await (const row of indexRows()) {
      if (folder && (!row.folder || !scope.has(row.folder))) continue;
      if (saved && !saved.has(row.id)) continue;
      if (!matchesResource(row.name, row.tags, words, selectedTags)) continue;
      if (count >= (page - 1) * PAGE_SIZE && keys.length < PAGE_SIZE) keys.push(row.id);
      count++;
    }
  } else if (favourites) {
    keys = favourites;
    count = favourites.length;
  }
  if (keys?.length === 0) return { documents: [], totalPages: Math.ceil(count / PAGE_SIZE) };
  const filters = keys ? { id: { $in: keys } }
    : folder ? { category: { $or: [{ id: folder }, { parent: { id: folder } }] } } : undefined;
  const result = await read('/platform-resources', {
    fields, populate, filters, sort, pagination: { page: keys ? 1 : page, pageSize: PAGE_SIZE },
  });
  const totalPages = keys ? Math.ceil(count / PAGE_SIZE) : result.meta.pagination.pageCount;
  return { documents: result.data.map((row) => summary(resource.parse(row))), totalPages };
}

export const browse = sharedCache(async (page: number, folder: string | null) => {
  const result = await getPage(page, folder);
  if (page > Math.max(1, result.totalPages)) throw new Error('Invalid wiki page');
  return result;
}, ['wiki-browse-v3'], cache);
