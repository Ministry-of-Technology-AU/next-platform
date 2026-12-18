/**
 * One-off MeetCat backfill (PRD §5). For `when2meet-drafts` records created in the last 90 days:
 *   - sets `owner` from `grid.owner` (a user id, or an email on the oldest records)
 *   - sets `kind` to `common_time` where it is empty
 * Goes through Strapi's API, never the database. Output uses platform.log, so run it without
 * NODE_ENV=production or it prints nothing.
 *
 * Dry run (prints what it would change):
 *   npx tsx --env-file=.env src/scripts/meetcat-backfill-owner.ts
 * Apply:
 *   npx tsx --env-file=.env src/scripts/meetcat-backfill-owner.ts --apply
 */
import { strapiGet, strapiPut } from "@/lib/apis/strapi"
import { platform } from "@/lib/platform-logger"

const WINDOW_DAYS = 90
const PAGE_SIZE = 100
const apply = process.argv.includes("--apply")

type Entry = { id: number; attributes?: Record<string, unknown> } & Record<string, unknown>
type ListResponse = { data?: Entry[]; meta?: { pagination?: { pageCount?: number } } }

function attrs(entry: Entry): Record<string, unknown> {
    return entry.attributes ?? entry
}

function hasOwner(raw: unknown): boolean {
    const node = (raw as { data?: unknown } | null)?.data ?? raw
    return typeof (node as { id?: unknown } | null)?.id === "number"
}

const idByEmail = new Map<string, number | null>()

async function userIdFor(legacyOwner: string): Promise<number | null> {
    if (/^\d+$/.test(legacyOwner)) return Number(legacyOwner)
    if (!legacyOwner.includes("@")) return null
    const email = legacyOwner.toLowerCase()
    if (idByEmail.has(email)) return idByEmail.get(email) ?? null
    const users = (await strapiGet("/users", { filters: { email: { $eq: email } }, fields: ["id"] })) as { id?: number }[] | null
    const id = Array.isArray(users) && typeof users[0]?.id === "number" ? users[0].id : null
    idByEmail.set(email, id)
    return id
}

async function main(): Promise<void> {
    const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
    let page = 1
    let pageCount = 1
    let changed = 0
    let skipped = 0

    while (page <= pageCount) {
        const response = (await strapiGet("/when2meet-drafts", {
            filters: { createdAt: { $gte: since } },
            fields: ["uid", "grid", "kind"],
            populate: { owner: { fields: ["id"] } },
            pagination: { page, pageSize: PAGE_SIZE },
        })) as ListResponse
        pageCount = response.meta?.pagination?.pageCount ?? 1

        for (const entry of response.data ?? []) {
            const a = attrs(entry)
            const update: Record<string, unknown> = {}

            if (!hasOwner(a.owner)) {
                const legacyOwner = String((a.grid as { owner?: unknown } | null)?.owner ?? "")
                const ownerId = legacyOwner ? await userIdFor(legacyOwner) : null
                if (ownerId !== null) update.owner = ownerId
            }
            if (!a.kind) update.kind = "common_time"

            if (Object.keys(update).length === 0) {
                skipped++
                continue
            }
            changed++
            platform.log(`${apply ? "Updating" : "Would update"} #${entry.id} (${String(a.uid)}):`, update)
            if (apply) await strapiPut(`/when2meet-drafts/${entry.id}`, { data: update })
        }
        page++
    }

    platform.log(`${apply ? "Updated" : "Would update"} ${changed} record(s). ${skipped} already fine.`)
    if (!apply) platform.log("Dry run only. Add --apply to write.")
}

main().catch((error: unknown) => {
    platform.error("Backfill failed:", error)
    process.exit(1)
})
