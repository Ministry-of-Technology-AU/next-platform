import "server-only";

import { createHash } from "node:crypto";
import {
    deleteEvent,
    getEvent,
    insertEvent,
    listEvents,
    patchEvent,
    type CalendarEvent,
    type CalendarResult,
    type CalendarUnavailable,
} from "@/lib/google/user-calendar";
import type { SlotsPage, SlotTime } from "../types";
import { displayName, istToUtc, overlaps } from "../utils";

/**
 * MeetCat's events on the owner's primary Google Calendar (PRD §5, "Identifying our events").
 * One event per slot, with an id fixed by page and slot start, so a retry can't make a second
 * event and every booker of a group slot lands on the same one.
 */

const PAGE_PROPERTY = "meetcatPageUid";
const SLOT_PROPERTY = "meetcatSlotStart";
const BASE32HEX = "0123456789abcdefghijklmnopqrstuv";
const EVENT_ID_LENGTH = 40;
const BUSY_FIELDS = "id,status,start,end,transparency,attendees(self,responseStatus),extendedProperties";
const SITE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "";

function base32hex(bytes: Buffer): string {
    let bits = 0;
    let value = 0;
    let out = "";
    for (const byte of bytes) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += BASE32HEX[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    return out;
}

/** "mc" + base32hex(sha256(pageUid + slotStart)), 40 characters. Google allows a-v and 0-9. */
export function eventIdFor(pageUid: string, slotStart: string): string {
    const digest = createHash("sha256").update(`${pageUid}${slotStart}`).digest();
    return `mc${base32hex(digest)}`.slice(0, EVENT_ID_LENGTH);
}

// ── Busy times ───────────────────────────────────────────────────────────────

export interface BusyInterval {
    start: number;
    end: number;
}

function eventBounds(event: CalendarEvent): BusyInterval | null {
    // Timed events carry dateTime; all-day ones carry date, which we read as IST days.
    const start = event.start?.dateTime ? Date.parse(event.start.dateTime) : event.start?.date ? istToUtc(event.start.date, 0).getTime() : NaN;
    const end = event.end?.dateTime ? Date.parse(event.end.dateTime) : event.end?.date ? istToUtc(event.end.date, 0).getTime() : NaN;
    return Number.isFinite(start) && Number.isFinite(end) ? { start, end } : null;
}

/**
 * The conflict rule (PRD §5): an event blocks when it's not marked free, the owner hasn't
 * declined it, and it isn't one of this page's own events (capacity is counted from Strapi).
 * Events from the owner's other MeetCat pages do block.
 */
function blocks(event: CalendarEvent, pageUid: string): boolean {
    if (event.status === "cancelled") return false;
    if (event.transparency === "transparent") return false;
    if (event.attendees?.some((a) => a.self && a.responseStatus === "declined")) return false;
    return event.extendedProperties?.private?.[PAGE_PROPERTY] !== pageUid;
}

/** The owner's busy times between `from` and `to` (ms), for clash checks on one page. */
export async function busyIntervals(
    page: SlotsPage,
    ownerId: number,
    from: number,
    to: number,
): Promise<{ ok: true; busy: BusyInterval[] } | { ok: false; reason: CalendarUnavailable }> {
    const result = await listEvents(ownerId, { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), fields: BUSY_FIELDS });
    if (!result.ok) return { ok: false, reason: result.reason === "not_found" || result.reason === "conflict" ? "failed" : result.reason };
    const busy = result.value
        .filter((event) => blocks(event, page.uid))
        .map(eventBounds)
        .filter((interval): interval is BusyInterval => interval !== null);
    return { ok: true, busy };
}

/** True when the slot, widened by the page's buffer on both sides, touches any busy time. */
export function clashes(slot: SlotTime, busy: readonly BusyInterval[], bufferMin: number): boolean {
    const pad = bufferMin * 60_000;
    const start = Date.parse(slot.start) - pad;
    const end = Date.parse(slot.end) + pad;
    return busy.some((interval) => overlaps(start, end, interval.start, interval.end));
}

// ── Writing bookings into the event ──────────────────────────────────────────

/** Venue for one slot: its override, else the page's text venue. Meet is handled separately. */
export function slotVenue(page: SlotsPage, slotStart: string): string | null {
    const override = page.config.slotOverrides[slotStart]?.venue;
    if (override) return override;
    return page.config.venue?.kind === "text" ? page.config.venue.text : null;
}

/** Everyone on the event besides bookers: page invitees and the slot's leader. */
function standingGuests(page: SlotsPage, slotStart: string): string[] {
    const leader = page.config.slotOverrides[slotStart]?.leaderEmail;
    return [...page.config.invitees, ...(leader ? [leader] : [])];
}

function guestList(emails: readonly string[]): { email: string }[] {
    return [...new Set(emails.map((e) => e.toLowerCase()))].map((email) => ({ email }));
}

/** The event as MeetCat writes it. `newMeet` asks Google for a Meet link (new or restored events only). */
function eventBody(page: SlotsPage, slot: SlotTime, bookers: readonly string[], newMeet: boolean): Record<string, unknown> {
    const venue = slotVenue(page, slot.start);
    const oneOnOne = page.config.capacity === 1 && bookers.length === 1;
    const link = SITE_URL ? `${SITE_URL}/platform/meetcat/slots/${page.slug ?? page.uid}` : null;
    return {
        summary: oneOnOne && bookers[0] ? `${page.title} with ${displayName(bookers[0])}` : page.title,
        description: ["Booked with MeetCat Slots.", link ? `Manage or cancel: ${link}` : null, page.config.disclaimer ?? null]
            .filter(Boolean)
            .join("\n\n"),
        ...(venue ? { location: venue } : {}),
        start: { dateTime: slot.start, timeZone: page.config.timezone },
        end: { dateTime: slot.end, timeZone: page.config.timezone },
        attendees: guestList([...standingGuests(page, slot.start), ...bookers]),
        extendedProperties: { private: { [PAGE_PROPERTY]: page.uid, [SLOT_PROPERTY]: slot.start } },
        ...(newMeet && page.config.venue?.kind === "meet"
            ? { conferenceData: { createRequest: { requestId: eventIdFor(page.uid, slot.start), conferenceSolutionKey: { type: "hangoutsMeet" } } } }
            : {}),
    };
}

const WRITE = { sendUpdates: "all", withConference: true } as const;

/**
 * Puts the booker on the slot's event, creating it on the first booking. `bookers` is every
 * confirmed booker of the slot including this one, so the event always matches Strapi. A deleted
 * event keeps its id at Google (insert gives 409), so it is restored instead.
 */
export async function upsertSlotEvent(
    page: SlotsPage,
    ownerId: number,
    slot: SlotTime,
    bookers: readonly string[],
): Promise<CalendarResult<{ eventId: string }>> {
    const eventId = eventIdFor(page.uid, slot.start);

    const inserted = await insertEvent(ownerId, { id: eventId, ...eventBody(page, slot, bookers, true) }, WRITE);
    if (inserted.ok) return { ok: true, value: { eventId } };
    if (inserted.reason !== "conflict") return inserted;

    const existing = await getEvent(ownerId, eventId);
    if (!existing.ok) return existing;
    // Keep anyone the owner added by hand; replace nothing they set except our own fields.
    const kept = (existing.value.attendees ?? []).map((a) => a.email).filter((e): e is string => Boolean(e));
    // A live event already has its Meet link, so only a restored one asks for a new one.
    const restoring = existing.value.status === "cancelled";
    const patch = restoring
        ? { ...eventBody(page, slot, bookers, true), status: "confirmed" }
        : { ...eventBody(page, slot, bookers, false), attendees: guestList([...kept, ...standingGuests(page, slot.start), ...bookers]) };
    const patched = await patchEvent(ownerId, eventId, patch, WRITE);
    return patched.ok ? { ok: true, value: { eventId } } : patched;
}

/**
 * Takes a booker off the slot's event. `remaining` is every other confirmed booker; when none are
 * left the event is deleted, so Google tells the guests it's off.
 */
export async function removeFromSlotEvent(
    page: SlotsPage,
    ownerId: number,
    slot: SlotTime,
    booker: string,
    remaining: readonly string[],
): Promise<CalendarResult<null>> {
    const eventId = eventIdFor(page.uid, slot.start);
    if (remaining.length === 0) return deleteEvent(ownerId, eventId, WRITE);

    const existing = await getEvent(ownerId, eventId);
    if (!existing.ok) return existing.reason === "not_found" ? { ok: true, value: null } : existing;
    const gone = booker.toLowerCase();
    const attendees = (existing.value.attendees ?? [])
        .map((a) => a.email?.toLowerCase())
        .filter((e): e is string => Boolean(e) && e !== gone);
    const patched = await patchEvent(ownerId, eventId, { attendees: guestList(attendees) }, WRITE);
    return patched.ok || patched.reason === "not_found" ? { ok: true, value: null } : patched;
}
