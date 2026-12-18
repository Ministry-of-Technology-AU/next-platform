import { NextResponse } from 'next/server';
import DOMPurify from 'isomorphic-dompurify';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { strapiGet } from '@/lib/apis/strapi';
import { withCacheControl } from '@/lib/cache/headers';
import { sharedCache } from '@/lib/cache/shared';
import { CACHE_TAGS } from '@/lib/cache/tags';
import { sanitizeHtml } from '@/lib/forms/sanitize';
import { platform } from '@/lib/platform-logger';
import type { IntercolEvent } from '@/app/platform/intercol-events/types';

const optionalText = z.string().nullish();
const link = z.url({ protocol: /^https?$/ }).nullable().catch(null);
const fields = z.object({
  event_title: optionalText, college_name: optionalText, location: optionalText,
  category: z.string().trim().toLowerCase().pipe(z.enum(['sports', 'cultural', 'academic', 'tech', 'other'])).catch('other'),
  event_type: z.enum(['fest', 'single_event', 'seminar', 'conference']).catch('single_event'),
  short_description: optionalText, description: z.string().catch(''),
  from: optionalText, to: optionalText, deadline: optionalText, tag: optionalText,
  image_url: link, form_link: link, website_link: link,
});

const rows = z.array(z.object({
  id: z.union([z.string(), z.number()]),
  attributes: fields.nullish(),
}).passthrough());
const envelope = z.object({ data: rows });
const responseSchema = z.union([rows, envelope, z.object({ data: envelope })]);

const getEvents = sharedCache(async (): Promise<IntercolEvent[]> => {
  const result = responseSchema.parse(await strapiGet('/intercollegiate-events', {
    sort: ['from:asc'],
    pagination: { pageSize: 1000 },
  }));
  const data = Array.isArray(result) ? result : result.data;
  const events = Array.isArray(data) ? data : data.data;

  return events.map(item => {
    const attrs = item.attributes ?? fields.parse(item);
    const source = attrs.description || attrs.short_description || '';
    const html = sanitizeHtml(source);
    // Editor exports can wrap escaped Markdown in paragraphs and breaks.
    const markdown = source
      .replace(/<br\s*\/?>|<\/p>/gi, '\n')
      .replace(/<p>/gi, '')
      .replace(/\\(?=[*#_]|[ \t]*$)/gm, '')
      .trim();
    const isMarkdown = !/<[a-z][^>]*>/i.test(html) ||
      (!/<(?!p\b|br\b)[a-z]/i.test(html) && /(\*\*|^#{1,6} )/m.test(markdown));

    return {
      id: String(item.id),
      name: attrs.event_title || 'Untitled Event',
      hostCollege: attrs.college_name || 'College not specified',
      category: attrs.category,
      eventType: attrs.event_type,
      description: DOMPurify.sanitize(attrs.short_description ?? '', {
        ALLOWED_TAGS: [], RETURN_DOM_FRAGMENT: true,
      }).textContent
        ?.replace(/\\(?=[*#_]|[ \t]*$)/gm, '')
        .replace(/\*\*|^#{1,6} /gm, '') ?? '',
      fullDescription: isMarkdown ? markdown : html,
      descriptionFormat: isMarkdown ? 'markdown' : 'html',
      bannerUrl: attrs.image_url,
      location: attrs.location || 'Location not specified',
      startDate: attrs.from || '',
      endDate: attrs.to || null,
      registrationUrl: attrs.form_link,
      registrationDeadline: attrs.deadline || null,
      websiteUrl: attrs.website_link,
      tags: attrs.tag || '',
    };
  });
}, ['intercol-events-v2'], {
  tags: [CACHE_TAGS.intercolEvents],
  revalidate: 24 * 60 * 60,
});

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth instanceof NextResponse) return withCacheControl(auth, 'private');
    const events = await getEvents();
    return withCacheControl(NextResponse.json({ success: true, data: { events } }), 'private');
  } catch (error) {
    platform.error('Unable to load intercollegiate events', error);
    return withCacheControl(NextResponse.json({
      success: false, error: 'Unable to load events.',
    }, { status: 500 }), 'private');
  }
}
