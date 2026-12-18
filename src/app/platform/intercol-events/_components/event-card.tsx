
import type { ReactNode } from 'react';
import { CalendarDays, Clock, ExternalLink, MapPin, Share2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { memo, useState } from 'react';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';
import { Dialog, DialogClose, DialogContent, DialogTrigger, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getOptimizedImageUrl } from '@/lib/apis/cloudinary-url';
import { haptic } from '@/lib/haptics';
import { addDaysToDateString, formatISTDate, getDeadlineStatusIST, toISTString, type DeadlineStatusIST } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import type { IntercolEvent } from '../types';
import { CATEGORY_LABELS } from '../utils';

function formatDateRange(start: string, end: string | null): string {
  const startText = formatISTDate(start);
  if (!end) return startText;
  return `${startText} – ${formatISTDate(end)}`;
}

function formatEventType(type: string): string {
  return type
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

interface BannerProps {
  event: IntercolEvent;
  expanded?: boolean;
}

// Shows the banner image, or a coloured block with the college's initial.
function Banner({ event, expanded = false }: BannerProps) {
  const [failed, setFailed] = useState(false);
  const className = expanded ? 'h-52 sm:h-80' : 'h-80 sm:h-88';
  if (event.bannerUrl && !failed) {
    const width = expanded ? 1200 : 720;
    return (
      <Image
        unoptimized
        width={width}
        height={480}
        loading={expanded ? 'eager' : 'lazy'}
        decoding="async"
        src={getOptimizedImageUrl(event.bannerUrl, { width, crop: 'limit' })}
        onError={() => setFailed(true)}
        alt={expanded ? event.name : ''}
        className={cn('block w-full', className, expanded ? 'bg-muted object-contain' : 'object-cover')}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex w-full items-center justify-center bg-red-900 text-6xl font-bold text-white',
        className
      )}
    >
      {event.hostCollege.charAt(0).toUpperCase()}
    </div>
  );
}

interface DetailRowProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function DetailRow({ icon, label, value }: DetailRowProps) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 text-muted-foreground">{icon}</div>
      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

interface EventCardProps {
  event: IntercolEvent;
}

async function shareEvent(event: IntercolEvent) {
  void haptic.tap();
  const link = new URL(window.location.pathname, window.location.origin);
  link.searchParams.set('event', event.id);
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: event.name, url: link.href });
      return;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(link.href);
    toast.success('Event link copied');
  } catch {
    toast.error('Could not copy the link. Copy it from the address bar.');
  }
}

export const EventCard = memo(function EventCard({ event, linked, today }: EventCardProps & { linked: boolean; today: string }) {
  const categoryLabel = CATEGORY_LABELS[event.category];
  const dateText = formatDateRange(event.startDate, event.endDate);
  const status = getDeadlineStatusIST(
    formatISTDate(event.registrationDeadline) ? event.registrationDeadline : null,
    today + 'T00:00:00+05:30'
  );
  const deadline = status.formattedDeadline;
  const deadlineText = status.isExpired ? 'Registration closed' : 'Register by ' + deadline;

  return (
    <Dialog open={linked} onOpenChange={open => {
      void (open ? haptic.press() : haptic.tap());
      const url = new URL(window.location.href);
      if (open) url.searchParams.set('event', event.id);
      else url.searchParams.delete('event');
      window.history.replaceState(null, '', url);
    }}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          aria-label={['View ' + event.name, dateText, deadline && deadlineText].filter(Boolean).join(', ')}
          className="relative h-auto w-full min-w-0 overflow-hidden whitespace-normal rounded-3xl border p-0 text-left transition-transform motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none"
        >
          <Banner event={event} />
          <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 p-4 text-white [overflow-wrap:anywhere] sm:p-6">
            <span className="mb-3 flex flex-wrap items-center gap-2">
              <Badge className="bg-white/90 text-black">{categoryLabel}</Badge>
              {status.isEndingSoon && (
                <Badge className="gap-1 bg-red-700 text-white"><Clock /> {status.label}</Badge>
              )}
            </span>
            <span className="line-clamp-2 text-lg font-semibold leading-tight sm:text-xl">{event.name}</span>
            <span className="mt-1 block truncate text-sm">{event.hostCollege}</span>
            <span className="mt-2 line-clamp-2 text-sm text-white/90">{event.description}</span>
            <span className="mt-3 flex items-center gap-2 text-xs sm:text-sm">
              <CalendarDays />
              {dateText}
            </span>
            {deadline && (
              <span className="mt-1 flex items-center gap-2 text-xs font-semibold sm:text-sm">
                <Clock /> {deadlineText}
              </span>
            )}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent
        initial={false}
        showCloseButton={false}
        className="block max-h-[90dvh] w-[94vw] max-w-3xl overflow-y-auto overscroll-contain rounded-3xl p-0 [overflow-wrap:anywhere]"
      >
        <div className="absolute top-3 right-3 z-10 flex gap-2">
          <Button size="icon" variant="outline" className="rounded-full bg-background"
            aria-label="Share event" onClick={() => void shareEvent(event)}>
            <Share2 />
          </Button>
          <DialogClose asChild>
            <Button size="icon" variant="outline" className="rounded-full bg-background" aria-label="Close">
              <X />
            </Button>
          </DialogClose>
        </div>
        <EventDetails event={event} dateText={dateText} status={status} />
      </DialogContent>
    </Dialog>
  );
});

function EventDetails({ event, dateText, status }: EventCardProps & { dateText: string; status: DeadlineStatusIST }) {
  const deadline = status.formattedDeadline;
  const start = toISTString(new Date(event.startDate));
  const end = new Date(event.endDate || event.startDate);
  const last = end >= new Date(event.startDate) ? toISTString(end) : start;
  // Google Calendar uses an exclusive end date for all-day events.
  const calendar = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.name,
    dates: [start, addDaysToDateString(last, 1)].join('/').replaceAll('-', ''),
    location: event.location,
    details: [
      event.name + ', by ' + event.hostCollege,
      [dateText, event.location].filter(Boolean).join(' · '),
      deadline && 'Registration deadline: ' + deadline,
      event.websiteUrl && 'Website: ' + event.websiteUrl,
      event.registrationUrl && 'Register: ' + event.registrationUrl,
    ].filter(Boolean).join('\n'),
  });

  const tags = (event.tags || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  return (
    <>
      <Banner event={event} expanded />
      <div className="space-y-6 p-4 sm:p-8">
        <div className="text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <DialogTitle className="min-w-0 text-2xl sm:text-3xl">{event.name}</DialogTitle>
            <Badge>{CATEGORY_LABELS[event.category]}</Badge>
          </div>
          <DialogDescription className="mt-1">{event.hostCollege}</DialogDescription>
        </div>
        {/* Dates and location */}
        <div className="grid gap-4 sm:grid-cols-2">
          <DetailRow
            icon={<CalendarDays className="h-4 w-4" />}
            label="When"
            value={dateText}
          />

          {event.location && (
            <DetailRow
              icon={<MapPin className="h-4 w-4" />}
              label="Where"
              value={event.location}
            />
          )}

          {deadline && (
            <div className={cn(
              'flex items-center gap-3 text-muted-foreground',
              status.isExpired && 'rounded-lg bg-muted px-3 py-2',
              status.isEndingSoon && 'rounded-lg bg-red-50 px-3 py-2 text-red-800 dark:bg-red-950 dark:text-red-200'
            )}>
              <Clock className="size-5 shrink-0" />
              <div className={cn(
                'text-sm',
                !status.isExpired && !status.isEndingSoon && 'text-red-700 dark:text-red-300'
              )}>
                <p className="font-semibold">{status.isExpired ? 'Registration closed' : 'Register by'}</p>
                <p>{deadline}{status.isEndingSoon && ' · ' + status.label}</p>
              </div>
            </div>
          )}

          {event.eventType && (
            <DetailRow
              icon={<CalendarDays className="h-4 w-4" />}
              label="Event type"
              value={formatEventType(event.eventType)}
            />
          )}
        </div>

        {/* Tags */}
        {tags.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Tags
            </p>

            <div className="flex flex-wrap gap-2">
              {tags.map((tag, index) => (
                <Badge key={`${tag}-${index}`} variant="secondary" className="max-w-full whitespace-normal">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {event.fullDescription && (
          <div
            className="space-y-3 text-sm leading-relaxed [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_:is(h1,h2,h3)]:font-semibold"
          >
            {event.descriptionFormat === 'html' ? (
              <div className="space-y-3" dangerouslySetInnerHTML={{ __html: event.fullDescription }} />
            ) : (
              <ReactMarkdown
                skipHtml
                disallowedElements={['img']}
                components={{ p: props => <p className="whitespace-pre-line">{props.children}</p> }}
              >
                {event.fullDescription}
              </ReactMarkdown>
            )}
          </div>
        )}

        {/* Registration and website links */}
        <div className="flex flex-col items-center justify-center gap-3 min-[760px]:flex-row [&>*]:h-10 [&>*]:w-full min-[760px]:[&>*]:w-52">
          <Button asChild variant="outline">
            <a
              href={'https://calendar.google.com/calendar/render?' + calendar.toString()}
              onClick={() => void haptic.tap()}
              target="_blank"
              rel="noopener noreferrer"
            >
              <CalendarDays /> Add to Google Calendar
            </a>
          </Button>

          {event.websiteUrl && (
            <Button asChild variant="outline">
              <a
                href={event.websiteUrl}
                onClick={() => void haptic.press()}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink /> Visit Website
              </a>
            </Button>
          )}

          {status.isExpired ? (
            <Button disabled>Registration closed</Button>
          ) : event.registrationUrl && (
            <Button asChild>
              <a
                href={event.registrationUrl}
                onClick={() => void haptic.press()}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink /> Register
              </a>
            </Button>
          )}
        </div>
        {!status.isExpired && !event.registrationUrl && !event.websiteUrl && (
          <p className="text-center text-sm text-muted-foreground">
            Registration details coming soon.
          </p>
        )}
      </div>
    </>
  );
}
