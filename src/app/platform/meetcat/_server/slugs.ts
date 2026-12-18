import "server-only";

import { randomInt } from "node:crypto";
import { describeStrapiError, strapiGet, type StrapiFilters } from "@/lib/apis/strapi";
import { withPageLock } from "./lock";

/**
 * Custom links for MeetCat pages (CommonTime now, Slots later). A slug is unique across the
 * `when2meet-drafts` collection.
 *
 * Two people asking for the same link at once: every claim runs under one in-process lock
 * (the platform is a single Next.js instance), so the check and the write can't interleave.
 * If the link is taken, 4 random lowercase letters or digits are added to the end. Strapi's
 * unique constraint is the backstop for writers outside this app: a unique violation retries
 * once with a fresh suffix.
 */

const COLLECTION = "/when2meet-drafts";
const SLUG_LOCK = "meetcat:slugs";
const SUFFIX_LENGTH = 4;
const MAX_TRIES = 6;
const MAX_SLUG_LENGTH = 40;
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

type Row = { id?: number; uid?: string; attributes?: { uid?: string } };
type ListResponse = { data?: Row[] } | Row[] | null;

function rows(response: ListResponse): Row[] {
    return Array.isArray(response) ? response : (response?.data ?? []);
}

/** The record that holds `slug`, if any: its Strapi id and uid. */
async function holderOf(slug: string): Promise<{ id: number; uid: string } | null> {
    const filters: StrapiFilters = { slug: { $eq: slug } };
    const response = (await strapiGet(COLLECTION, { filters, fields: ["uid"], pagination: { pageSize: 1 } })) as ListResponse;
    const row = rows(response)[0];
    if (!row || typeof row.id !== "number") return null;
    return { id: row.id, uid: row.attributes?.uid ?? row.uid ?? "" };
}

async function isTaken(slug: string, excludeId?: number): Promise<boolean> {
    const holder = await holderOf(slug);
    return holder !== null && holder.id !== excludeId;
}

/** `base` cut to fit, plus "-" and 4 random characters, e.g. "fest-sync-k3x9". */
function withSuffix(base: string): string {
    const room = MAX_SLUG_LENGTH - SUFFIX_LENGTH - 1;
    const stem = base.slice(0, room).replace(/-+$/, "");
    let suffix = "";
    for (let i = 0; i < SUFFIX_LENGTH; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
    return `${stem}-${suffix}`;
}

/** `requested` if free, otherwise the first free suffixed variant. */
async function firstFree(requested: string, excludeId?: number): Promise<string> {
    if (!(await isTaken(requested, excludeId))) return requested;
    for (let i = 0; i < MAX_TRIES; i++) {
        const candidate = withSuffix(requested);
        if (!(await isTaken(candidate, excludeId))) return candidate;
    }
    throw new Error(`MeetCat: no free variant of slug "${requested}" after ${MAX_TRIES} tries`);
}

function isUniqueViolation(error: unknown): boolean {
    return describeStrapiError(error).toLowerCase().includes("unique");
}

/**
 * Claims a slug and writes it in one locked step. `write` receives the final slug (the
 * requested one, or a suffixed variant) and must save it. Returns the slug that was saved.
 * `excludeId` is the record being edited, so it doesn't count as taking its own link.
 */
export async function claimSlug(requested: string, write: (slug: string) => Promise<unknown>, excludeId?: number): Promise<string> {
    return withPageLock(SLUG_LOCK, async () => {
        const slug = await firstFree(requested, excludeId);
        try {
            await write(slug);
            return slug;
        } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            const retry = await firstFree(withSuffix(requested), excludeId);
            await write(retry);
            return retry;
        }
    });
}

/**
 * For the live check in the wizard: is `requested` free, and if not, what we'd use instead.
 * Not locked, so the answer is a preview; `claimSlug` decides for real.
 */
export async function previewSlug(requested: string, excludeUid?: string): Promise<{ available: boolean; slug: string }> {
    const holder = await holderOf(requested);
    if (!holder || (excludeUid && holder.uid === excludeUid)) return { available: true, slug: requested };
    return { available: false, slug: await firstFree(withSuffix(requested)) };
}
