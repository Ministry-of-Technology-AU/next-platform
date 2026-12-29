const FAVOURITES_KEY = 'ashoka-wiki:favourites';

// UTC so the server and the browser print the same date.
const DATE_FORMAT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function formatUpdated(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? 'Unknown' : DATE_FORMAT.format(date);
}

export function loadFavourites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVOURITES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && /^[1-9]\d*$/.test(v)) : [];
  } catch {
    return [];
  }
}

export function saveFavourites(ids: string[]): void {
  try {
    window.localStorage.setItem(FAVOURITES_KEY, JSON.stringify(ids));
  } catch {
    // Storage blocked or full. Favourites still work for this visit.
  }
}

const subjectTints = ['bg-sky-500/15', 'bg-teal-500/15', 'bg-violet-500/15', 'bg-amber-500/15'];

export function tagStyle(tag: string, index: number): string {
  const base = 'text-xs font-medium text-foreground';
  if (index !== 0) return base;
  const hash = Array.from(tag).reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return `${base} border-transparent ${subjectTints[hash % subjectTints.length]}`;
}

export function matchesResource(title: string, tags: string[], words: string[], selected: string[]) {
  if (!selected.every((tag) => tags.includes(tag))) return false;
  const text = [title, ...tags].join(' ').toLowerCase();
  return words.every((word) => text.includes(word));
}

const GOOGLE_ID = /^[a-zA-Z0-9_-]+$/;

/**
 * Converts standard Google Docs, Sheets, Slides, Forms, and Drive file links
 * into iframe-embeddable URLs. Returns null when the URL should fall back to
 * PDF or external link handling.
 */
export function toGoogleEmbedUrl(rawLink: string): string | null {
  const url = URL.parse(rawLink.trim());
  if (!url || url.protocol !== 'https:') return null;

  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  const resourceKey = url.searchParams.get('resourcekey');
  const applyResourceKey = (target: URL) => {
    if (resourceKey) target.searchParams.set('resourcekey', resourceKey);
    return target.toString();
  };

  if (host === 'docs.google.com') {
    const pubMatch = path.match(/^\/(document|spreadsheets|presentation)(?:\/u\/\d+)?\/d\/e\/([a-zA-Z0-9_-]+)(?:\/([^/?#]*))?/);
    if (pubMatch) {
      const [, type, pubId, action] = pubMatch;
      if (type === 'document') {
        const out = new URL(`https://docs.google.com/document/d/e/${pubId}/pub`);
        out.searchParams.set('embedded', 'true');
        return applyResourceKey(out);
      }
      if (type === 'spreadsheets') {
        const out = new URL(`https://docs.google.com/spreadsheets/d/e/${pubId}/pubhtml`);
        const gid = url.searchParams.get('gid');
        if (gid) out.searchParams.set('gid', gid);
        out.searchParams.set('widget', 'true');
        out.searchParams.set('headers', 'false');
        return applyResourceKey(out);
      }
      if (type === 'presentation') {
        const out = new URL(`https://docs.google.com/presentation/d/e/${pubId}/embed`);
        if (action === 'embed' && url.search) out.search = url.search;
        return applyResourceKey(out);
      }
    }

    const docMatch = path.match(/^\/(document|spreadsheets|presentation)(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
    if (docMatch) {
      const [, type, docId] = docMatch;
      if (type === 'document') {
        const out = new URL(`https://docs.google.com/document/d/${docId}/preview`);
        const tab = url.searchParams.get('tab');
        if (tab) out.searchParams.set('tab', tab);
        return applyResourceKey(out);
      }
      if (type === 'spreadsheets') {
        const out = new URL(`https://docs.google.com/spreadsheets/d/${docId}/preview`);
        const gid = url.searchParams.get('gid') ?? new URLSearchParams(url.hash.replace(/^#/, '')).get('gid');
        if (gid && /^\d+$/.test(gid)) out.hash = `gid=${gid}`;
        return applyResourceKey(out);
      }
      if (type === 'presentation') {
        const out = new URL(`https://docs.google.com/presentation/d/${docId}/embed`);
        const slide = new URLSearchParams(url.hash.replace(/^#/, '')).get('slide');
        if (slide) out.hash = `slide=${slide}`;
        return applyResourceKey(out);
      }
    }

    const formPubMatch = path.match(/^\/forms(?:\/u\/\d+)?\/d\/e\/([a-zA-Z0-9_-]+)(?:\/|$)/);
    if (formPubMatch) {
      const out = new URL(`https://docs.google.com/forms/d/e/${formPubMatch[1]}/viewform`);
      out.searchParams.set('embedded', 'true');
      return applyResourceKey(out);
    }
    const formMatch = path.match(/^\/forms(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)\/viewform(?:\/|$)/);
    if (formMatch) {
      const out = new URL(`https://docs.google.com/forms/d/${formMatch[1]}/viewform`);
      out.searchParams.set('embedded', 'true');
      return applyResourceKey(out);
    }

    return null;
  }

  if (host === 'drive.google.com') {
    const fileMatch = path.match(/^\/file(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
    if (fileMatch) {
      const out = new URL(`https://drive.google.com/file/d/${fileMatch[1]}/preview`);
      return applyResourceKey(out);
    }
    if (path === '/open' || path === '/uc') {
      const fileId = url.searchParams.get('id');
      if (fileId && GOOGLE_ID.test(fileId)) {
        const out = new URL(`https://drive.google.com/file/d/${fileId}/preview`);
        return applyResourceKey(out);
      }
    }
    return null;
  }

  return null;
}
