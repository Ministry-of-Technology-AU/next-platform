
'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { format, parseISO } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import { CalendarDays } from 'lucide-react';
import { TourStep, useTour } from '@/components/guided-tour';
import { Input } from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { addDaysToDateString, getCurrentDateISTString, toISTString } from '@/lib/date-utils';
import { platform } from '@/lib/platform-logger';
import { haptic } from '@/lib/haptics';
import Loader from '../loading';
import { EventCard } from './_components/event-card';
import type { EventCategory, IntercolEvent } from './types';
import { CATEGORY_LABELS } from './utils';
import { getEvents } from './data';

type CategoryFilter = EventCategory | 'all';

const FILTER_OPTIONS: CategoryFilter[] = [
  'all',
  'sports',
  'cultural',
  'academic',
  'tech',
  'other',
];

export function EventsClient() {
  const [events, setEvents] = React.useState<IntercolEvent[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState<CategoryFilter>('all');

  const [range, setRange] = React.useState<DateRange>();
  const [open, setOpen] = React.useState(false);
  const eventId = useSearchParams().get('event');
  const [today, setToday] = React.useState(getCurrentDateISTString);

  // Refresh date-based visibility and registration even when a tab stays open overnight.
  React.useEffect(() => {
    const refresh = () => setToday(getCurrentDateISTString());
    const midnight = Date.parse(addDaysToDateString(today, 1) + 'T00:00:00+05:30');
    const timer = window.setTimeout(refresh, Math.max(0, midnight - Date.now()) + 100);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [today]);

  const { startTour } = useTour();
  React.useEffect(() => {
    if (loading || error || eventId || open || range || query || category !== 'all') return;
    const key = 'INTERCOL_EVENTS_TOUR_V1';
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      if (document.querySelector('[role="dialog"]')) return;
      startTour();
      try {
        localStorage.setItem(key, 'seen');
      } catch {
        // The navbar can still replay the tour without local storage.
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [loading, error, eventId, open, range, query, category, startTour]);

  // Fetch events from the Next.js API
  React.useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      try {
        const fetchedEvents = await getEvents();

        if (!cancelled) {
          setEvents(fetchedEvents);
        }
      } catch (err) {
        if (!cancelled) {
          setError('Unable to load events. Please try again later.');
          platform.error('Unable to load events', err);
          void haptic.error();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadEvents();

    return () => {
      cancelled = true;
    };
  }, []);

  const upcoming = React.useMemo(() => events.flatMap(event => {
    const start = new Date(event.startDate);
    if (!Number.isFinite(start.getTime())) return [];
    const end = new Date(event.endDate || event.startDate);
    const last = toISTString(end >= start ? end : start);
    return last < today ? [] : [{ event, first: toISTString(start), last, time: start.getTime() }];
  }).sort((a, b) => a.time - b.time), [events, today]);

  const visibleEvents = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    const from = range?.from && format(range.from, 'yyyy-MM-dd');
    const to = range?.to && format(range.to, 'yyyy-MM-dd');
    return upcoming.filter(({ event, first, last }) =>
      (!from || last >= from) && (!to || first <= to) &&
      (category === 'all' || event.category === category) &&
      [event.name, event.hostCollege, event.location].some(field => field.toLowerCase().includes(needle))
    );
  }, [upcoming, query, category, range]);

  React.useEffect(() => {
    if (loading || error || !eventId || visibleEvents.some(({ event }) => event.id === eventId)) return;
    toast.info('This event has ended or is unavailable.');
    const url = new URL(window.location.href);
    url.searchParams.delete('event');
    window.history.replaceState(null, '', url);
  }, [eventId, visibleEvents, loading, error]);

  const label = range?.from
    ? [format(range.from, 'd MMM yy'), range.to ? format(range.to, 'd MMM yy') : '…'].join(' – ')
    : 'Available dates';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <TourStep id="intercol-search" order={1} title="Find an event"
          content="Search by event name, host college or city." className="min-w-0 basis-full sm:flex-1">
          <Input type="search" aria-label="Search events" placeholder="Search events, colleges or cities"
            className="h-10" value={query} onChange={e => setQuery(e.target.value)} />
        </TourStep>
        <TourStep id="intercol-dates" order={2} title="Choose your dates"
          content="Pick a start and end date. Events that overlap any part of your range will appear."
          className="w-full sm:w-auto">
          <Popover open={open} onOpenChange={value => {
            setOpen(value);
            if (value) void haptic.tap();
          }}>
            <PopoverTrigger asChild>
              <Button variant="outline" className="h-10 w-full"><CalendarDays />{label}</Button>
            </PopoverTrigger>
            <PopoverContent align="end" collisionPadding={8}
              className="max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[95vw] overflow-auto p-0">
              <Calendar mode="range" min={1} resetOnSelect selected={range}
                defaultMonth={range?.from ?? parseISO(today)} disabled={{ before: parseISO(today) }}
                onSelect={next => {
                  void haptic.select();
                  setRange(next);
                  if (next?.to) setOpen(false);
                }} />
              <Button variant="ghost" className="w-full" disabled={!range} onClick={() => {
                void haptic.tap();
                setRange(undefined);
                setOpen(false);
              }}>Clear dates</Button>
            </PopoverContent>
          </Popover>
        </TourStep>
      </div>
      <TourStep id="intercol-category" order={3} title="Filter by category"
        content="Choose a category or select All to see every category." className="flex flex-wrap gap-2">
        {FILTER_OPTIONS.map(option => (
          <Button key={option} aria-pressed={category === option}
            variant={category === option ? 'default' : 'outline'} size="sm" className="rounded-full"
            onClick={() => {
              void haptic.select();
              setCategory(option);
            }}>
            {option === 'all' ? 'All' : CATEGORY_LABELS[option]}
          </Button>
        ))}
      </TourStep>

      {loading ? (
        <div role="status" aria-label="Loading events" className="relative h-80 overflow-hidden">
          <Loader />
        </div>
      ) : error ? (
        <p role="alert" className="py-12 text-center text-destructive">{error}</p>
      ) : visibleEvents.length ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visibleEvents.map(({ event }, index) => index === 0 ? (
            <TourStep key={event.id} id="intercol-card" order={4} title="View event details"
              content="Open a card for the schedule, venue and registration links." className="min-w-0">
              <EventCard event={event} today={today} linked={event.id === eventId} />
            </TourStep>
          ) : <EventCard key={event.id} event={event} today={today} linked={event.id === eventId} />)}
        </div>
      ) : (
        <div className="space-y-3 py-12 text-center">
          <p role="status">{upcoming.length ? 'No events match your filters.' : 'No upcoming events yet.'}</p>
          {upcoming.length > 0 && (
            <Button variant="outline" onClick={() => {
              void haptic.tap();
              setQuery('');
              setRange(undefined);
              setCategory('all');
            }}>Clear filters</Button>
          )}
        </div>
      )}
    </div>
  );
}
