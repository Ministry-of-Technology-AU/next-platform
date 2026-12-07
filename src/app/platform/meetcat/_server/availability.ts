import "server-only";

import type { CalendarUnavailable } from "@/lib/google/user-calendar";
import type { FreeSlot, SlotsPage, SlotTime } from "../types";
import { generateSlots, slotKey } from "../utils";
import { listPageBookings, type BookingRow } from "./bookings";
import { busyIntervals, clashes, slotVenue } from "./calendar-events";

/**
 * Free slots for a booker: painted windows, minus full slots (counted from Strapi), minus
 * anything that clashes with the owner's calendar (PRD §5, conflict rule). Never cached: it
 * reads the owner's private calendar.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Widest range one request may ask for. */
export const MAX_RANGE_DAYS = 31;

/**
 * Views of free times per user per minute, booking page and availability route together:
 * each one reads the owner's Google Calendar.
 */
export const SLOTS_VIEW_LIMIT = { limit: 60, windowMs: 60_000 };
export const slotsViewKey = (uid: number) => `meetcat-slots-view:${uid}`;

/** Places on one slot: its override, else the page's capacity. */
export function capacityAt(page: SlotsPage, start: string): number {
    return page.config.slotOverrides[start]?.capacity ?? page.config.capacity;
}

/** The earliest start a booker may pick now, after the page's notice period. */
export function earliestStart(page: SlotsPage, now = Date.now()): number {
    return now + page.config.minNoticeHours * 60 * 60 * 1000;
}

/** The page's slot starting at `start`, if it offers one and it's not inside the notice period. */
export function findBookableSlot(page: SlotsPage, start: string, now = Date.now()): SlotTime | null {
    const key = slotKey(start);
    if (!key || Date.parse(key) < earliestStart(page, now)) return null;
    return generateSlots(page.grid.lockedTimes, page.config.durationMin, page.config.bufferMin).find((slot) => slot.start === key) ?? null;
}

function venueLabel(page: SlotsPage, start: string): string | null {
    return slotVenue(page, start) ?? (page.config.venue?.kind === "meet" ? "Google Meet" : null);
}

export type AvailabilityResult =
    | { ok: true; slots: FreeSlot[]; mine: BookingRow[] }
    | { ok: false; reason: CalendarUnavailable };

/**
 * Slots `viewerEmail` can book between `from` and `to` (ISO; defaults: now, and 31 days on),
 * plus their own upcoming bookings on the page.
 */
export async function availableSlots(page: SlotsPage, viewerEmail: string, range: { from?: string; to?: string } = {}): Promise<AvailabilityResult> {
    const now = Date.now();
    const me = viewerEmail.toLowerCase();
    const from = Math.max(range.from ? Date.parse(range.from) : now, earliestStart(page, now));
    const to = Math.min(range.to ? Date.parse(range.to) : from + MAX_RANGE_DAYS * DAY_MS, from + MAX_RANGE_DAYS * DAY_MS);

    const upcoming = await listPageBookings(page, { from: new Date(now).toISOString(), status: "confirmed" });
    const mine = upcoming.filter((b) => b.bookerEmail === me);
    if (page.status !== "active") return { ok: true, slots: [], mine };

    const candidates = generateSlots(page.grid.lockedTimes, page.config.durationMin, page.config.bufferMin).filter((slot) => {
        const start = Date.parse(slot.start);
        return start >= from && start < to;
    });
    if (candidates.length === 0) return { ok: true, slots: [], mine };
    if (page.ownerId === null) return { ok: false, reason: "not_connected" };

    const taken = new Map<string, number>();
    for (const booking of upcoming) taken.set(booking.start, (taken.get(booking.start) ?? 0) + 1);
    const myStarts = new Set(mine.map((b) => b.start));

    const pad = page.config.bufferMin * 60_000;
    const first = Date.parse(candidates[0]?.start ?? "") - pad;
    const last = Date.parse(candidates.at(-1)?.end ?? "") + pad;
    const busy = await busyIntervals(page, page.ownerId, first, last);
    if (!busy.ok) return { ok: false, reason: busy.reason };

    const slots: FreeSlot[] = [];
    for (const slot of candidates) {
        const spotsLeft = capacityAt(page, slot.start) - (taken.get(slot.start) ?? 0);
        if (spotsLeft <= 0 || myStarts.has(slot.start) || clashes(slot, busy.busy, page.config.bufferMin)) continue;
        slots.push({ ...slot, spotsLeft, venue: venueLabel(page, slot.start) });
    }
    return { ok: true, slots, mine };
}
