import "server-only";

import { z } from "zod";
import { strapiDelete, strapiGet, strapiPost, strapiPut, type StrapiFilters } from "@/lib/apis/strapi";
import { AnswerValueSchema } from "../schema";
import type { Answers, Booking, BookingStatus } from "../types";

/**
 * Strapi access for `meetcat-bookings` (PRD §5): one row per booking. Per-user data, never
 * cached on the server.
 */

const COLLECTION = "/meetcat-bookings";
const PAGE_SIZE = 500;
const MAX_PAGES = 10;

type StrapiEntry = { id?: number; attributes?: Record<string, unknown> } & Record<string, unknown>;
type StrapiList = { data?: StrapiEntry[]; meta?: { pagination?: { pageCount?: number } } } | StrapiEntry[] | null;

/** The page a booking belongs to, from a populated `page` relation (v4 `{ data }` or flat). */
const PageRefSchema = z
    .unknown()
    .optional()
    .transform((raw) => {
        const node = (raw as { data?: unknown } | null)?.data ?? raw;
        if (!node || typeof node !== "object") return null;
        const flat = { id: (node as { id?: unknown }).id, ...((node as { attributes?: object }).attributes ?? node) } as Record<string, unknown>;
        return {
            id: typeof flat.id === "number" ? flat.id : null,
            uid: typeof flat.uid === "string" ? flat.uid : "",
            title: typeof flat.title === "string" ? flat.title : "",
            slug: typeof flat.slug === "string" ? flat.slug : null,
        };
    });

const RowSchema = z.object({
    id: z.number(),
    uid: z.string(),
    start: z.string(),
    end: z.string(),
    booker_email: z.string(),
    booker_name: z.string().nullable().catch(null),
    answers: z.record(z.string(), AnswerValueSchema).nullable().catch(null),
    status: z.enum(["confirmed", "cancelled"]).catch("confirmed"),
    google_event_id: z.string().nullable().catch(null),
    cancelled_by: z.enum(["booker", "owner"]).nullable().catch(null),
    createdAt: z.string().nullable().catch(null),
    page: PageRefSchema,
});

/** A booking with what the server needs to change it: its Strapi id and its page. */
export interface BookingRow extends Booking {
    id: number;
    pageId: number | null;
    pageTitle: string;
    pageSlug: string | null;
}

function flatten(entry: StrapiEntry): Record<string, unknown> {
    return { id: entry.id, ...(entry.attributes ?? entry) };
}

function toRow(entry: StrapiEntry, fallbackPageUid = ""): BookingRow | null {
    const parsed = RowSchema.safeParse(flatten(entry));
    if (!parsed.success) {
        platform.warn("MeetCat: skipped a malformed booking", entry.id, parsed.error.issues[0]?.message);
        return null;
    }
    const r = parsed.data;
    return {
        id: r.id,
        uid: r.uid,
        pageId: r.page?.id ?? null,
        pageUid: r.page?.uid || fallbackPageUid,
        pageTitle: r.page?.title ?? "",
        pageSlug: r.page?.slug ?? null,
        // Normalised so slot keys compare exactly.
        start: new Date(r.start).toISOString(),
        end: new Date(r.end).toISOString(),
        bookerEmail: r.booker_email.toLowerCase(),
        bookerName: r.booker_name ?? "",
        answers: r.answers ?? {},
        status: r.status,
        googleEventId: r.google_event_id,
        cancelledBy: r.cancelled_by,
        createdAt: r.createdAt,
    };
}

/** Strips server-only fields before a booking leaves the server. */
export function publicBooking(row: BookingRow): Booking {
    return {
        uid: row.uid,
        pageUid: row.pageUid,
        start: row.start,
        end: row.end,
        bookerEmail: row.bookerEmail,
        bookerName: row.bookerName,
        answers: row.answers,
        status: row.status,
        googleEventId: row.googleEventId,
        cancelledBy: row.cancelledBy,
        createdAt: row.createdAt,
    };
}

const PAGE_POPULATE = { page: { fields: ["uid", "title", "slug"] } };

async function listWhere(filters: StrapiFilters, fallbackPageUid?: string): Promise<BookingRow[]> {
    const rows: BookingRow[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
        const response = (await strapiGet(COLLECTION, {
            filters,
            populate: PAGE_POPULATE,
            sort: ["start:asc"],
            pagination: { page, pageSize: PAGE_SIZE },
        })) as StrapiList;
        const entries = Array.isArray(response) ? response : (response?.data ?? []);
        for (const entry of entries) {
            const row = toRow(entry, fallbackPageUid);
            if (row) rows.push(row);
        }
        const pageCount = Array.isArray(response) ? 1 : (response?.meta?.pagination?.pageCount ?? 1);
        if (page >= pageCount || entries.length < PAGE_SIZE) break;
    }
    return rows;
}

export interface BookingQuery {
    /** ISO; bookings starting at or after. */
    from?: string;
    /** ISO; bookings starting before. */
    to?: string;
    status?: BookingStatus;
}

function rangeFilters(query: BookingQuery): StrapiFilters {
    const start: Record<string, string> = {};
    if (query.from) start.$gte = query.from;
    if (query.to) start.$lt = query.to;
    return {
        ...(Object.keys(start).length ? { start } : {}),
        ...(query.status ? { status: { $eq: query.status } } : {}),
    };
}

export function listPageBookings(page: { id: number; uid: string }, query: BookingQuery = {}): Promise<BookingRow[]> {
    return listWhere({ page: { id: { $eq: page.id } }, ...rangeFilters(query) }, page.uid);
}

/** Bookings on any of these pages, e.g. upcoming counts for the owner's list. */
export function listBookingsOnPages(pageIds: number[], query: BookingQuery = {}): Promise<BookingRow[]> {
    if (pageIds.length === 0) return Promise.resolve([]);
    return listWhere({ page: { id: { $in: pageIds } }, ...rangeFilters(query) });
}

export function listBookingsByEmail(email: string, query: BookingQuery = {}): Promise<BookingRow[]> {
    return listWhere({ booker_email: { $eqi: email.toLowerCase() }, ...rangeFilters(query) });
}

export async function getBooking(uid: string): Promise<BookingRow | null> {
    const rows = await listWhere({ uid: { $eq: uid } });
    return rows[0] ?? null;
}

export interface NewBooking {
    uid: string;
    pageId: number;
    start: string;
    end: string;
    bookerId: number | null;
    bookerEmail: string;
    bookerName: string;
    answers: Answers;
    googleEventId: string;
}

/** Writes a confirmed booking and returns its Strapi id. */
export async function insertBooking(input: NewBooking): Promise<number> {
    const response = (await strapiPost(COLLECTION, {
        data: {
            uid: input.uid,
            page: input.pageId,
            start: input.start,
            end: input.end,
            ...(input.bookerId !== null ? { booker: input.bookerId } : {}),
            booker_email: input.bookerEmail.toLowerCase(),
            booker_name: input.bookerName,
            answers: input.answers,
            status: "confirmed",
            google_event_id: input.googleEventId,
        },
    })) as { data?: { id?: unknown } } | null;
    const id = response?.data?.id;
    if (typeof id !== "number") throw new Error("MeetCat: Strapi returned no id for a new booking");
    return id;
}

export async function markCancelled(id: number, by: "booker" | "owner"): Promise<void> {
    await strapiPut(`${COLLECTION}/${id}`, { data: { status: "cancelled", cancelled_by: by } });
}

/** Rollback only: a booking that must not exist (capacity overflow, failed follow-up). */
export async function removeBooking(id: number): Promise<void> {
    await strapiDelete(`${COLLECTION}/${id}`);
}
