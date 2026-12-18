import "server-only";

import { randomUUID } from "node:crypto";
import type { CalendarResult } from "@/lib/google/user-calendar";
import type { Answers, BookingRefusal, SlotsPage, SlotTime } from "../types";
import { displayName } from "../utils";
import { isInvited } from "./access";
import { capacityAt, findBookableSlot } from "./availability";
import { getBooking, insertBooking, listPageBookings, markCancelled, removeBooking, type BookingRow } from "./bookings";
import { busyIntervals, clashes, removeFromSlotEvent, upsertSlotEvent } from "./calendar-events";
import { withPageLock } from "./lock";
import { getSlotsPage } from "./slots";

/**
 * Booking and cancelling (PRD §3, F3 and F4). Every change runs under one lock per page owner,
 * so two bookings can't both pass the capacity and calendar checks, even across the owner's
 * pages. After the write, bookings are counted again and an overflow is rolled back (PRD §13).
 */

const ownerLock = (ownerId: number) => `meetcat:owner:${ownerId}`;

function slotRange(slot: SlotTime): { from: string; to: string } {
    return { from: slot.start, to: new Date(Date.parse(slot.start) + 1).toISOString() };
}

/** Confirmed bookers of one slot, oldest booking first. */
async function slotBookings(page: SlotsPage, slot: SlotTime): Promise<BookingRow[]> {
    const rows = await listPageBookings(page, { ...slotRange(slot), status: "confirmed" });
    return rows.sort((a, b) => a.id - b.id);
}

/** Logs a calendar failure during cleanup; the caller has already decided the outcome. */
function logCleanup(result: CalendarResult<null>, what: string): void {
    if (!result.ok) platform.warn(`MeetCat: ${what} left the calendar unchanged:`, result.reason);
}

export interface Booker {
    uid: number | null;
    email: string;
}

export type BookResult = { ok: true; booking: BookingRow } | { ok: false; refusal: BookingRefusal; existing?: BookingRow };

/**
 * Books `start` on the page for `booker`. `answers` must already be checked with
 * `checkAnswers` (hidden values included). The page is re-read inside the lock, so a page paused
 * or edited a moment ago is respected.
 */
export async function bookSlot(pageUid: string, booker: Booker, start: string, answers: Answers): Promise<BookResult> {
    const page = await getSlotsPage(pageUid);
    if (!page) return { ok: false, refusal: "closed" };
    const ownerId = page.ownerId;
    if (ownerId === null) return { ok: false, refusal: "calendar_unavailable" };
    const email = booker.email.toLowerCase();

    return withPageLock(ownerLock(ownerId), async (): Promise<BookResult> => {
        const fresh = await getSlotsPage(pageUid);
        if (!fresh || fresh.status !== "active") return { ok: false, refusal: "closed" };
        if (!isInvited(fresh, email)) return { ok: false, refusal: "not_invited" };

        const slot = findBookableSlot(fresh, start);
        if (!slot) return { ok: false, refusal: "slot_unavailable" };

        const confirmed = await listPageBookings(fresh, { status: "confirmed" });
        const mine = confirmed.filter((b) => b.bookerEmail === email);
        if (mine.length >= fresh.config.maxPerPerson) return { ok: false, refusal: "limit_reached", existing: mine[0] };
        const atSlot = confirmed.filter((b) => b.start === slot.start);
        const capacity = capacityAt(fresh, slot.start);
        if (atSlot.length >= capacity) return { ok: false, refusal: "slot_unavailable" };

        const pad = fresh.config.bufferMin * 60_000;
        const busy = await busyIntervals(fresh, ownerId, Date.parse(slot.start) - pad, Date.parse(slot.end) + pad);
        if (!busy.ok) return { ok: false, refusal: "calendar_unavailable" };
        if (clashes(slot, busy.busy, fresh.config.bufferMin)) return { ok: false, refusal: "slot_unavailable" };

        // Calendar first: if Google refuses, nothing is written. The event id is fixed per slot,
        // so a retry after a failure below never makes a second event.
        const others = atSlot.map((b) => b.bookerEmail);
        const event = await upsertSlotEvent(fresh, ownerId, slot, [...others, email]);
        if (!event.ok) {
            if (event.reason === "not_found" || event.reason === "conflict") throw new Error(`MeetCat: event write failed (${event.reason})`);
            return { ok: false, refusal: "calendar_unavailable" };
        }

        const uid = randomUUID();
        let id: number;
        try {
            id = await insertBooking({
                uid,
                pageId: fresh.id,
                start: slot.start,
                end: slot.end,
                bookerId: booker.uid,
                bookerEmail: email,
                bookerName: displayName(email),
                answers,
                googleEventId: event.value.eventId,
            });
        } catch (error) {
            logCleanup(await removeFromSlotEvent(fresh, ownerId, slot, email, others), "rollback after a failed booking write");
            throw error;
        }

        // Second guard: count again. Anyone past capacity (by write order) is rolled back.
        const after = await slotBookings(fresh, slot);
        const position = after.findIndex((b) => b.id === id);
        if (position >= capacity) {
            await removeBooking(id);
            const kept = after.filter((b) => b.id !== id).map((b) => b.bookerEmail);
            logCleanup(await removeFromSlotEvent(fresh, ownerId, slot, email, kept), "rollback after a capacity overflow");
            return { ok: false, refusal: "slot_unavailable" };
        }

        const booking = after.find((b) => b.id === id) ?? (await getBooking(uid));
        if (!booking) throw new Error("MeetCat: booking written but not readable");
        return { ok: true, booking };
    });
}

export type CancelResult = "cancelled" | "already_cancelled" | "not_found";

/**
 * Cancels a booking: takes the booker off the slot's event (deleting it when nobody is left),
 * then marks the row cancelled. Who may cancel is the caller's check. If the owner's calendar
 * can't be reached the booking is still cancelled; the event is left for the owner to remove.
 */
export async function cancelBooking(bookingUid: string, by: "booker" | "owner"): Promise<CancelResult> {
    const row = await getBooking(bookingUid);
    if (!row) return "not_found";
    if (row.status === "cancelled") return "already_cancelled";

    const page = await getSlotsPage(row.pageUid);
    if (!page || page.ownerId === null) {
        await markCancelled(row.id, by);
        return "cancelled";
    }
    const ownerId = page.ownerId;
    const slot: SlotTime = { start: row.start, end: row.end };

    return withPageLock(ownerLock(ownerId), async (): Promise<CancelResult> => {
        const current = await getBooking(bookingUid);
        if (!current || current.status === "cancelled") return "already_cancelled";
        const remaining = (await slotBookings(page, slot)).filter((b) => b.uid !== bookingUid).map((b) => b.bookerEmail);
        logCleanup(await removeFromSlotEvent(page, ownerId, slot, current.bookerEmail, remaining), "cancelling a booking");
        await markCancelled(current.id, by);
        return "cancelled";
    });
}

/**
 * Closes a page and cancels its upcoming bookings, one event deletion per slot. Past bookings
 * stay as they are, for the record.
 */
export async function closeSlotsPageAndCancel(page: SlotsPage): Promise<{ cancelled: number }> {
    const ownerId = page.ownerId;
    const upcoming = await listPageBookings(page, { from: new Date().toISOString(), status: "confirmed" });
    if (ownerId === null) {
        await Promise.all(upcoming.map((b) => markCancelled(b.id, "owner")));
        return { cancelled: upcoming.length };
    }
    return withPageLock(ownerLock(ownerId), async () => {
        const bySlot = new Map<string, BookingRow[]>();
        for (const booking of upcoming) bySlot.set(booking.start, [...(bySlot.get(booking.start) ?? []), booking]);
        for (const bookings of bySlot.values()) {
            const first = bookings[0];
            if (!first) continue;
            logCleanup(
                await removeFromSlotEvent(page, ownerId, { start: first.start, end: first.end }, first.bookerEmail, []),
                "closing a page",
            );
            await Promise.all(bookings.map((b) => markCancelled(b.id, "owner")));
        }
        return { cancelled: upcoming.length };
    });
}
