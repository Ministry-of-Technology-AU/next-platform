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
