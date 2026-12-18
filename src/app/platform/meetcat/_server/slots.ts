import "server-only";

import { randomUUID } from "node:crypto";
import { SlotsConfigSchema, type CreateSlotsBody, type UpdateSlotsBody } from "../schema";
import type { MeetCatRecord, PublicSlotsPage, SlotsConfig, SlotsListResponse, SlotsPage, TimeTableGrid } from "../types";
import { dateKey, displayName } from "../utils";
import { withPageLock } from "./lock";
import { listBookingsByEmail, listBookingsOnPages, listPageBookings, publicBooking, type BookingQuery, type BookingRow } from "./bookings";
import { getMeetCatRecord, insertRecord, listWhere, writeRecord } from "./pages";

/**
 * Slots pages: `when2meet-drafts` records with `kind: "slots"` and settings in `config`
 * (PRD §5). Painted availability is `grid.lockedTimes`, in 30-minute cells.
 */

interface Owner {
    uid: number;
    email: string;
}

/** A record as a Slots page, or null if it isn't one or its settings don't parse. */
export function asSlotsPage(record: MeetCatRecord | null): SlotsPage | null {
    if (!record || record.kind !== "slots") return null;
    const config = SlotsConfigSchema.safeParse(record.config);
    if (!config.success) {
        platform.warn("MeetCat: Slots page with unreadable config", record.uid, config.error.issues[0]?.message);
        return null;
    }
    return { ...record, config: config.data };
}

export async function getSlotsPage(uidOrSlug: string): Promise<SlotsPage | null> {
    return asSlotsPage(await getMeetCatRecord(uidOrSlug));
}

function slotsGrid(grid: CreateSlotsBody["grid"], uid: string, owner: Owner): TimeTableGrid {
    return {
        dateMode: "dates",
        startDate: grid.startDate,
        endDate: grid.endDate,
        slotMode: "custom",
        customSlotDuration: 30,
        owner: String(owner.uid),
        users: [String(owner.uid), owner.email],
        blockedTimes: {},
        onlyShareOwnerAvail: false,
        lockedTimes: grid.lockedTimes,
        uid,
    };
}

export interface CreateSlotsInput extends CreateSlotsBody {
    /** The tool that made the page, e.g. "inductions", and its own id for it. */
    linkedSource?: string;
    linkedRef?: string;
}

/** Creates a Slots page. A taken slug gets a short random suffix; the saved one is returned. */
export async function createSlotsPage(input: CreateSlotsInput, owner: Owner): Promise<{ uid: string; slug: string | null }> {
    const uid = randomUUID();
    const data = {
        title: input.title,
        uid,
        kind: "slots",
        status: "active",
        owner: owner.uid,
        grid: slotsGrid(input.grid, uid, owner),
        config: input.config,
        linked_source: input.linkedSource ?? null,
        linked_ref: input.linkedRef ?? null,
    };
    return { uid, slug: await insertRecord(data, input.slug ?? null) };
}

/**
 * Owner edits: any of title, grid, settings, link, status. Bookings already made stay as they
 * are; `inviteeMeta` set by a linked tool is kept unless the edit sends its own.
 */
export async function updateSlotsPage(uid: string, patch: UpdateSlotsBody, owner: Owner): Promise<SlotsPage | null> {
    return withPageLock(uid, async () => {
        const fresh = await getSlotsPage(uid);
        if (!fresh) return null;
        const config: SlotsConfig | undefined = patch.config
            ? { ...patch.config, inviteeMeta: Object.keys(patch.config.inviteeMeta).length ? patch.config.inviteeMeta : fresh.config.inviteeMeta }
            : undefined;
        const data = {
            ...(patch.title ? { title: patch.title } : {}),
            ...(patch.grid ? { grid: slotsGrid(patch.grid, fresh.uid, owner) } : {}),
            ...(config ? { config } : {}),
            ...(patch.status ? { status: patch.status } : {}),
        };
        const slug = await writeRecord(fresh, data, patch.slug);
        return { ...fresh, ...data, slug };
    });
}

/** The owner's Slots pages, newest first. */
export async function listOwnedSlotsPages(ownerId: number): Promise<SlotsPage[]> {
    const records = await listWhere({ kind: { $eq: "slots" }, owner: { id: { $eq: ownerId } } }, true);
    return records.map(asSlotsPage).filter((page): page is SlotsPage => page !== null);
}

/**
 * The Slots home: the owner's pages with upcoming booking counts and the next booked time, plus
 * the upcoming bookings they made on anyone's page. Used by the home page and `GET /slots`.
 */
export async function slotsOverview(user: Owner): Promise<SlotsListResponse> {
    const now = new Date().toISOString();
    const pages = await listOwnedSlotsPages(user.uid);
    const [onMyPages, mine] = await Promise.all([
        listBookingsOnPages(pages.map((p) => p.id), { from: now, status: "confirmed" }),
        listBookingsByEmail(user.email, { from: now, status: "confirmed" }),
    ]);
    // Rows come earliest first, so the first one seen per page is its next booking.
    const upcoming = new Map<number, { count: number; next: string }>();
    for (const booking of onMyPages) {
        if (booking.pageId === null) continue;
        const seen = upcoming.get(booking.pageId);
        upcoming.set(booking.pageId, { count: (seen?.count ?? 0) + 1, next: seen?.next ?? booking.start });
    }

    return {
        pages: pages.map((page) => ({
            uid: page.uid,
            slug: page.slug,
            title: page.title,
            status: page.status,
            createdAt: page.createdAt,
            startDate: dateKey(page.grid.startDate),
            endDate: dateKey(page.grid.endDate),
            durationMin: page.config.durationMin,
            capacity: page.config.capacity,
            upcomingBookings: upcoming.get(page.id)?.count ?? 0,
            nextBookingAt: upcoming.get(page.id)?.next ?? null,
        })),
        bookings: mine.map((row) => ({ ...publicBooking(row), pageTitle: row.pageTitle, pageSlug: row.pageSlug })),
    };
}

/** Pages another tool made for one of its own things, e.g. an inductions round. */
export async function findPagesByLink(source: string, ref: string): Promise<SlotsPage[]> {
    const records = await listWhere({ kind: { $eq: "slots" }, linked_source: { $eq: source }, linked_ref: { $eq: ref } }, true);
    return records.map(asSlotsPage).filter((page): page is SlotsPage => page !== null);
}

/**
 * Hidden answers a linked tool attaches to one invitee, e.g. their application id. Copied onto
 * the booking when they book; never shown to them.
 */
export async function setInviteeMeta(pageUid: string, email: string, values: Record<string, string>): Promise<boolean> {
    return withPageLock(pageUid, async () => {
        const fresh = await getSlotsPage(pageUid);
        if (!fresh) return false;
        const inviteeMeta = { ...fresh.config.inviteeMeta, [email.toLowerCase()]: values };
        await writeRecord(fresh, { config: { ...fresh.config, inviteeMeta } });
        return true;
    });
}

/** Bookings on a page, by its uid or slug. Empty when there's no such Slots page. */
export async function listBookings(pageUidOrSlug: string, query: BookingQuery = {}): Promise<BookingRow[]> {
    const page = await getSlotsPage(pageUidOrSlug);
    return page ? listPageBookings(page, query) : [];
}

/** The owner's display name. `slotsGrid` saves their email in `grid.users`, so this costs no lookup. */
function hostName(page: SlotsPage): string {
    const email = page.grid.users.find((user) => user.includes("@"));
    return email ? displayName(email) : "the host";
}

/** The page as a booker may see it: no invitees, overrides, access list or hidden questions. */
export function publicPage(page: SlotsPage): PublicSlotsPage {
    return {
        uid: page.uid,
        slug: page.slug,
        title: page.title,
        host: hostName(page),
        status: page.status,
        durationMin: page.config.durationMin,
        capacity: page.config.capacity,
        maxPerPerson: page.config.maxPerPerson,
        venue: page.config.venue,
        fields: page.config.fields.filter((field) => !field.hidden),
        disclaimer: page.config.disclaimer ?? null,
        startDate: dateKey(page.grid.startDate),
        endDate: dateKey(page.grid.endDate),
    };
}
