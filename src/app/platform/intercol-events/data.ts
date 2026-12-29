import 'client-only';
import type { IntercolEvent, IntercolEventPayload } from './types';

interface EventsApiResponse {
  success: boolean;
  data?: {
    events: IntercolEventPayload[];
  };
  error?: string;
}

export async function getEvents(): Promise<IntercolEvent[]> {
  const response = await fetch('/api/platform/intercol-events', { cache: 'no-store' });

  if (!response.ok) {
    throw new Error('Failed to fetch intercollegiate events');
  }

  const result: EventsApiResponse = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error || 'Unable to load events');
  }

  if (!result.data.events.length) return [];

  // Load the browser entry only after fetching. Keep hooks local to this catalogue.
  const { default: DOMPurify } = await import('isomorphic-dompurify');
  const purifier = DOMPurify(window);
  purifier.addHook('afterSanitizeAttributes', node => {
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });

  return result.data.events.map(({ rawSummary, rawDescription, ...event }) => {
    const source = rawDescription || rawSummary;
    const html = purifier.sanitize(source, {
      ALLOWED_TAGS: [
        'p', 'br', 'strong', 'em', 'u', 's', 'a', 'ul', 'ol', 'li',
        'h1', 'h2', 'h3', 'blockquote',
      ],
      ALLOWED_ATTR: ['href'],
      ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:)/i,
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    });
    // Editor exports can wrap escaped Markdown in paragraphs and breaks.
    const markdown = source
      .replace(/<br\s*\/?>|<\/p>/gi, '\n')
      .replace(/<p>/gi, '')
      .replace(/\\(?=[*#_]|[ \t]*$)/gm, '')
      .trim();
    const isMarkdown = !/<[a-z][^>]*>/i.test(html) ||
      (!/<(?!p\b|br\b)[a-z]/i.test(html) && /(\*\*|^#{1,6} )/m.test(markdown));

    return {
      ...event,
      description: purifier.sanitize(rawSummary, {
        ALLOWED_TAGS: [], RETURN_DOM_FRAGMENT: true,
      }).textContent
        ?.replace(/\\(?=[*#_]|[ \t]*$)/gm, '')
        .replace(/\*\*|^#{1,6} /gm, '') ?? '',
      fullDescription: isMarkdown ? markdown : html,
      descriptionFormat: isMarkdown ? 'markdown' : 'html',
    };
  });
}
