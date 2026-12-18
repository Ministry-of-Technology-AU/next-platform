'use server';

import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { API_LIMITS, checkRateLimit } from '@/lib/rate-limit';
import { platform } from '@/lib/platform-logger';
import { browse, getPage, getPreview, getTags, getWikiData } from './data';

const id = z.string().regex(/^[1-9]\d{0,9}$/);
const listing = z.object({
  page: z.number().int().positive().max(100000),
  folder: id.nullable(),
  query: z.string().trim().max(100),
  tags: z.array(z.string().max(255)).max(20),
  favourites: z.array(id).max(1000).optional(),
});

async function authorized() {
  const auth = await requireAuth();
  return 'user' in auth && checkRateLimit(`wiki:${auth.user.email}`, API_LIMITS.read).ok;
}

export async function loadTags() {
  if (!await authorized()) return null;
  return getTags().catch(() => null);
}

export async function loadPreview(documentId: string) {
  if (!await authorized() || !id.safeParse(documentId).success) return null;
  try {
    return await getPreview(documentId);
  } catch {
    platform.warn('Wiki preview unavailable', documentId);
    return null;
  }
}

export async function loadListing(input: z.input<typeof listing>) {
  if (!await authorized()) return null;
  const parsed = listing.safeParse(input);
  if (!parsed.success) return null;
  const { page, folder, query, tags, favourites } = parsed.data;
  try {
    if (folder) {
      const directory = await getWikiData();
      if (!directory.folders.some((f) => f.id === folder)) return null;
    }
    // Only finite, shared browse pages belong in the persistent cache.
    return query || tags.length || favourites
      ? await getPage(page, folder, query, tags, favourites)
      : await browse(page, folder);
  } catch {
    platform.warn('Wiki listing unavailable');
    return null;
  }
}
