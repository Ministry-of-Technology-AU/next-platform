import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { strapiDelete, strapiGet, strapiPost, strapiPut, type StrapiFilters } from "@/lib/apis/strapi";
import { SlotModeSchema, SlugSchema, TimeTableGridSchema, isUuidShaped } from "../schema";
import type { CommonTimeSummary, MeetCatKind, MeetCatRecord, MeetCatStatus, TimeSlot, TimeTableDraft } from "../types";
import { countResponses } from "../utils";
import { isPageOwner } from "./access";
import { withPageLock } from "./lock";
import { claimSlug } from "./slugs";

/**
 * Strapi access for MeetCat pages. Both CommonTime and Slots live in the `when2meet-drafts`
 * collection, told apart by `kind` (PRD §5). Per-user data: never cached on the server.
 */

const COLLECTION = "/when2meet-drafts";
const LIST_WINDOW_DAYS = 90;
const LIST_LIMIT = 100;

type StrapiEntry = { id?: number; attributes?: Record<string, unknown> } & Record<string, unknown>;
type StrapiList = { data?: StrapiEntry[] } | StrapiEntry[] | null;

// Optional: list queries don't populate `owner`, and zod v4 treats a bare unknown().transform()
// key as required, which silently dropped every record from "My CommonTimes".
const OwnerSchema = z
    .unknown()
    .optional()
    .transform((raw): number | null => {
        // v4: { data: { id } } or { data: null }. v5 / flattened: { id }.
        const node = (raw as { data?: unknown } | null)?.data ?? raw;
        const id = (node as { id?: unknown } | null)?.id;
        return typeof id === "number" ? id : null;
    });

/** Stored grids are older than validation; fill gaps instead of rejecting the whole record. */
const StoredGridSchema = TimeTableGridSchema.extend({
    dateMode: z.enum(["dates", "days"]).catch("dates"),
    startDate: z.coerce.date().catch(new Date(0)),
    endDate: z.coerce.date().catch(new Date(0)),
    selectedDays: z.array(z.string()).optional().catch(undefined),
    slotMode: SlotModeSchema.catch("custom"),
    customSlotDuration: z.union([z.literal(30), z.literal(60)]).catch(30),
    // Kept as stored, never re-validated: a save writes these back, so dropping one bad slot
    // here would erase someone's availability. Only non-objects are filtered out.
    blockedTimes: z
        .record(z.string(), z.unknown())
        .catch({})
        .transform((byEmail) =>
            Object.fromEntries(
                Object.entries(byEmail)
                    .filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]))
                    .map(([email, slots]) => [email, storedSlots(slots)]),
            ),
        ),
    lockedTimes: z.unknown().optional().transform((raw) => (Array.isArray(raw) ? storedSlots(raw) : [])),
});

function storedSlots(raw: unknown[]): TimeSlot[] {
    return raw.filter((slot): slot is TimeSlot => typeof slot === "object" && slot !== null);
}

const RecordSchema = z.object({
    id: z.number(),
    uid: z.string(),
    title: z.string().catch("Untitled"),
    grid: StoredGridSchema,
    kind: z.enum(["common_time", "slots"]).nullable().catch(null).transform((v): MeetCatKind => v ?? "common_time"),
    slug: z.string().nullable().catch(null),
    status: z.enum(["active", "paused", "closed"]).nullable().catch(null).transform((v): MeetCatStatus => v ?? "active"),
    owner: OwnerSchema,
    linked_source: z.string().nullable().catch(null),
    linked_ref: z.string().nullable().catch(null),
    createdAt: z.string().nullable().catch(null),
    config: z.unknown().optional().transform((raw) => raw ?? null),
});

function flatten(entry: StrapiEntry): Record<string, unknown> {
    return { id: entry.id, ...(entry.attributes ?? entry) };
}

function listOf(response: StrapiList): StrapiEntry[] {
    if (Array.isArray(response)) return response;
    return response?.data ?? [];
}

function toRecord(entry: StrapiEntry): MeetCatRecord | null {
    const parsed = RecordSchema.safeParse(flatten(entry));
    if (!parsed.success) {
        platform.warn("MeetCat: skipped a malformed record", entry.id, parsed.error.issues[0]?.message);
        return null;
    }
    const r = parsed.data;
    return {
        id: r.id,
        uid: r.uid,
        title: r.title,
        grid: r.grid,
        kind: r.kind,
        slug: r.slug,
        status: r.status,
        ownerId: r.owner,
        linkedSource: r.linked_source,
        linkedRef: r.linked_ref,
        createdAt: r.createdAt,
        config: r.config,
    };
}

async function findOne(filters: StrapiFilters): Promise<MeetCatRecord | null> {
    const response = (await strapiGet(COLLECTION, {
        filters,
        populate: { owner: { fields: ["id"] } },
        pagination: { pageSize: 1 },
    })) as StrapiList;
    const first = listOf(response)[0];
    return first ? toRecord(first) : null;
}

/**
 * A record by uid or custom slug, in one lookup when the shape says which: uids are UUIDs and
 * slugs never look like one. Only a slug-shaped key that matches no slug tries the uid too, in
 * case an old record has an unusual uid; that second lookup happens on misses only. Separate
 * lookups, not one `$or`: `strapiGet` sends arrays in brackets format, which Strapi reads back
 * as a single AND-ed object.
 */
export async function getMeetCatRecord(uidOrSlug: string): Promise<MeetCatRecord | null> {
    const key = uidOrSlug.trim();
    if (!key) return null;
    if (isUuidShaped(key)) return findOne({ uid: { $eq: key } });
    const slug = SlugSchema.safeParse(key);
    if (slug.success) {
        const bySlug = await findOne({ slug: { $eq: slug.data } });
        if (bySlug) return bySlug;
    }
    return findOne({ uid: { $eq: key } });
}

interface Owner {
    uid: number;
    email: string;
}

/**
 * Writes a new record. With a requested slug, a taken one gets a short random suffix (see
 * `claimSlug`); returns the slug actually saved. Shared by CommonTime and Slots.
 */
export async function insertRecord(data: Record<string, unknown>, requestedSlug: string | null): Promise<string | null> {
    if (!requestedSlug) {
        await strapiPost(COLLECTION, { data: { ...data, slug: null } });
        return null;
    }
    return claimSlug(requestedSlug, (claimed) => strapiPost(COLLECTION, { data: { ...data, slug: claimed } }));
}

/**
 * Saves `data` on an existing record, and its custom link: a string claims that link (suffixed
 * if taken), null removes it, undefined keeps it. Call inside the record's page lock. Returns
 * the slug the record ends up with.
 */
export async function writeRecord(record: MeetCatRecord, data: Record<string, unknown>, slug?: string | null): Promise<string | null> {
    const url = `${COLLECTION}/${record.id}`;
    if (slug === undefined || slug === record.slug) {
        await strapiPut(url, { data });
        return record.slug;
    }
    if (slug === null) {
        await strapiPut(url, { data: { ...data, slug: null } });
        return null;
    }
    return claimSlug(slug, (next) => strapiPut(url, { data: { ...data, slug: next } }), record.id);
}

/**
 * Creates a CommonTime. A requested slug that is already taken gets a short random suffix
 * (see `claimSlug`); the slug actually saved is returned.
 */
export async function createCommonTime(
    draft: TimeTableDraft,
    owner: Owner,
    requestedSlug: string | null,
): Promise<{ uid: string; slug: string | null }> {
    const uid = randomUUID();
    const grid = {
        ...draft.grid,
        uid,
        owner: String(owner.uid),
        // Owner id and email, so the poll shows in their lists either way.
        users: [String(owner.uid), owner.email],
    };
    const data = { title: draft.title, uid, grid, kind: "common_time", status: "active", owner: owner.uid };
    return { uid, slug: await insertRecord(data, requestedSlug) };
}

/** Saves one respondent's availability. Locked per record so two saves can't overwrite each other. */
export async function saveAvailability(uid: string, email: string, slots: TimeSlot[]): Promise<boolean> {
    return withPageLock(uid, async () => {
        const fresh = await getMeetCatRecord(uid);
        if (!fresh) return false;
        const users = fresh.grid.users.includes(email) ? fresh.grid.users : [...fresh.grid.users, email];
        await strapiPut(`${COLLECTION}/${fresh.id}`, {
            data: {
                grid: {
                    ...fresh.grid,
                    blockedTimes: { ...fresh.grid.blockedTimes, [email]: slots },
                    users,
                },
            },
        });
        return true;
    });
}

/**
 * Owner changes title and settings. Responses and participants are kept from the stored
 * record, never taken from the request. Also fills `owner` on records made before it existed.
 * `slug`: a string claims that link (suffixed if taken), null removes it, undefined keeps it.
 * Returns the slug the record ends up with, or null when the record is gone.
 */
export async function updateCommonTimeSettings(
    uid: string,
    draft: TimeTableDraft,
    ownerUid: number | null,
    slug?: string | null,
): Promise<{ slug: string | null } | null> {
    return withPageLock(uid, async () => {
        const fresh = await getMeetCatRecord(uid);
        if (!fresh) return null;
        const data = {
            title: draft.title,
            grid: {
                ...draft.grid,
                uid: fresh.grid.uid || fresh.uid,
                owner: fresh.grid.owner,
                blockedTimes: fresh.grid.blockedTimes,
                users: fresh.grid.users,
            },
            ...(fresh.ownerId === null && ownerUid !== null ? { owner: ownerUid } : {}),
        };

        return { slug: await writeRecord(fresh, data, slug) };
    });
}

export async function deleteMeetCatRecord(record: MeetCatRecord): Promise<void> {
    await withPageLock(record.uid, () => strapiDelete(`${COLLECTION}/${record.id}`));
}

/** Matches CommonTimes, including records made before `kind` existed (it is empty on those). */
const COMMON_TIME_KIND: StrapiFilters = {
    // Indexed object, not an array: see getMeetCatRecord.
    $or: { 0: { kind: { $eq: "common_time" } }, 1: { kind: { $null: true } } },
};
const LIST_FIELDS = ["uid", "title", "grid", "kind", "slug", "status", "createdAt", "linked_source", "linked_ref"];

/** Records matching `filters`, newest first, up to 100. `withConfig` adds Slots settings. */
export async function listWhere(filters: StrapiFilters, withConfig = false): Promise<MeetCatRecord[]> {
    const response = (await strapiGet(COLLECTION, {
        filters,
        fields: withConfig ? [...LIST_FIELDS, "config"] : LIST_FIELDS,
        sort: ["createdAt:desc"],
        pagination: { pageSize: LIST_LIMIT },
    })) as StrapiList;
    return listOf(response)
        .map(toRecord)
        .filter((r): r is MeetCatRecord => r !== null);
}

/**
 * The owner's CommonTimes created in the last 90 days, newest first.
 *
 * Records made before the `owner` relation existed only carry `grid.owner` (a user id, or an
 * email on the oldest). Those are found too, and claimed: `owner` is set on them in the
 * background, so the backfill script is a speed-up rather than a requirement.
 */
export async function listOwnedCommonTimes(owner: Owner): Promise<CommonTimeSummary[]> {
    const since = new Date(Date.now() - LIST_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const inWindow: StrapiFilters = { createdAt: { $gte: since } };

    const [owned, unowned] = await Promise.all([
        listWhere({ ...inWindow, owner: { id: { $eq: owner.uid } }, ...COMMON_TIME_KIND }),
        listWhere({ ...inWindow, owner: { id: { $null: true } }, ...COMMON_TIME_KIND }),
    ]);

    const legacy = unowned.filter((r) => isPageOwner(r, { uid: owner.uid, email: owner.email }));
    for (const record of legacy) {
        void strapiPut(`${COLLECTION}/${record.id}`, { data: { owner: owner.uid } }).catch((error: unknown) => {
            platform.warn("MeetCat: couldn't claim legacy CommonTime", record.uid, error);
        });
    }

    const seen = new Set<string>();
    return [...owned, ...legacy]
        .filter((r) => (seen.has(r.uid) ? false : (seen.add(r.uid), true)))
        .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
        .map((r) => ({
            uid: r.uid,
            slug: r.slug,
            title: r.title,
            createdAt: r.createdAt,
            dateMode: r.grid.dateMode,
            startDate: r.grid.dateMode === "dates" ? r.grid.startDate.toISOString() : null,
            endDate: r.grid.dateMode === "dates" ? r.grid.endDate.toISOString() : null,
            selectedDays: r.grid.selectedDays ?? [],
            slotMode: r.grid.slotMode,
            customSlotDuration: r.grid.customSlotDuration,
            responses: countResponses(r.grid.blockedTimes),
            respondents: Object.entries(r.grid.blockedTimes)
                .filter(([, slots]) => slots.length > 0)
                .slice(0, 3)
                .map(([email]) => email),
        }));
}

const RecentPageSchema = RecordSchema.pick({ uid: true, title: true, kind: true });

/** Only the signed-in creator's newest links. No grids, answers or calendar reads. */
export async function recentPages(ownerId: number) {
    const response = (await strapiGet(COLLECTION, {
        filters: { owner: { id: { $eq: ownerId } } },
        fields: ["uid", "title", "kind"],
        sort: ["createdAt:desc", "id:desc"],
        pagination: { pageSize: 3 },
    })) as StrapiList;
    return listOf(response).flatMap((entry) => {
        const parsed = RecentPageSchema.safeParse(flatten(entry));
        return parsed.success ? [parsed.data] : [];
    });
}
