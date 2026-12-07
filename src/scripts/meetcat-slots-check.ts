/**
 * MeetCat M4 acceptance check (PRD §11): S1, S2 and S5 against real Strapi and a real Google
 * Calendar, using only the exports in `meetcat/_server/` plus the shared calendar library.
 *
 * Needs a user who has connected Google Calendar on their profile page. Runs 3 days from now,
 * 10:00 to 12:00 IST, and cleans up after itself (page, bookings, events). Google sends real
 * invites and cancellations to the three test bookers, which are plus-addresses of the owner
 * (`you+mc1@ashoka.edu.in` and so on), so they all land in the owner's inbox.
 *
 *   npx tsx --conditions=react-server --env-file=.env src/scripts/meetcat-slots-check.ts \
 *     --owner-uid <Strapi user id> --owner-email <their email>
 *
 * Output uses platform.log, so run it without NODE_ENV=production.
 */
import "@/lib/platform-logger"
import { deleteEvent, getCalendarStatus, getEvent, insertEvent } from "@/lib/google/user-calendar"
import { eventIdFor } from "@/app/platform/meetcat/_server/calendar-events"
import { removeBooking } from "@/app/platform/meetcat/_server/bookings"
import { deleteMeetCatRecord } from "@/app/platform/meetcat/_server/pages"
import {
    availableSlots,
    bookSlot,
    closeSlotsPageAndCancel,
    createSlotsPage,
    findPagesByLink,
    getSlotsPage,
    listBookings,
} from "@/app/platform/meetcat/_server"
import { SlotsConfigSchema } from "@/app/platform/meetcat/schema"
import type { TimeSlot } from "@/app/platform/meetcat/types"
import { dateFromKey, istToUtc } from "@/app/platform/meetcat/utils"

function arg(name: string): string {
    const index = process.argv.indexOf(`--${name}`)
    const value = index >= 0 ? process.argv[index + 1] : undefined
    if (!value) throw new Error(`Pass --${name}`)
    return value
}

const ownerUid = Number(arg("owner-uid"))
const ownerEmail = arg("owner-email").toLowerCase()
const owner = { uid: ownerUid, email: ownerEmail }
const runId = `check-${Date.now()}`
const [local, domain] = ownerEmail.split("@")
const booker = (n: number) => `${local}+mc${n}@${domain}`

const failures: string[] = []
function check(ok: boolean, label: string): void {
    platform.log(`${ok ? "PASS" : "FAIL"}  ${label}`)
    if (!ok) failures.push(label)
}

// 3 days ahead, as an IST calendar day.
const day = new Date(Date.now() + (330 + 3 * 24 * 60) * 60_000).toISOString().slice(0, 10)
const cell = (startTime: string, endTime: string): TimeSlot => ({ date: dateFromKey(day), day: "Monday", startTime, endTime, slotMode: "custom" })
const at = (minutes: number) => istToUtc(day, minutes).toISOString()
const TEN = at(600)
const TEN_THIRTY = at(630)

async function main(): Promise<void> {
    const status = await getCalendarStatus(ownerUid)
    if (status.state !== "connected") throw new Error(`User ${ownerUid} has no connected calendar (${status.state})`)

    const created = await createSlotsPage(
        {
            title: "MeetCat check (safe to delete)",
            grid: {
                startDate: dateFromKey(day),
                endDate: dateFromKey(day),
                lockedTimes: [cell("10:00am", "10:30am"), cell("10:30am", "11:00am"), cell("11:00am", "11:30am"), cell("11:30am", "12:00pm")],
            },
            config: SlotsConfigSchema.parse({ durationMin: 30, capacity: 2, minNoticeHours: 0, maxPerPerson: 1 }),
            linkedSource: "meetcat-check",
            linkedRef: runId,
        },
        owner,
    )
    const page = await getSlotsPage(created.uid)
    if (!page) throw new Error("Created page didn't read back")

    let busyEventId: string | null = null
    try {
        // S5: another tool finds its page by link.
        check((await findPagesByLink("meetcat-check", runId)).length === 1, "S5 findPagesByLink finds the page")

        // S1: a busy event at 10:30 hides that slot and only that slot.
        const busy = await insertEvent(ownerUid, {
            summary: "MeetCat check: busy (safe to delete)",
            start: { dateTime: TEN_THIRTY },
            end: { dateTime: at(660) },
        })
        if (!busy.ok) throw new Error(`Couldn't add the busy event: ${busy.reason}`)
        busyEventId = busy.value.id
        const free = await availableSlots(page, booker(1))
        if (!free.ok) throw new Error(`Availability failed: ${free.reason}`)
        const starts = free.slots.map((s) => s.start)
        check(!starts.includes(TEN_THIRTY), "S1 busy event hides the 10:30 slot")
        check(starts.includes(TEN) && starts.includes(at(660)), "S1 other slots stay free")

        // S1 at booking time: the busy slot can't be booked even if asked for directly.
        const clash = await bookSlot(page.uid, { uid: null, email: booker(1) }, TEN_THIRTY, {})
        check(!clash.ok && clash.refusal === "slot_unavailable", "S1 booking the busy slot is refused")

        // S2: three people book a capacity-2 slot at the same moment.
        const results = await Promise.all([1, 2, 3].map((n) => bookSlot(page.uid, { uid: null, email: booker(n) }, TEN, {})))
        check(results.filter((r) => r.ok).length === 2, "S2 exactly 2 of 3 simultaneous bookings succeed")
        check(results.some((r) => !r.ok && r.refusal === "slot_unavailable"), "S2 the third is told the slot is full")
        const confirmed = await listBookings(page.uid, { status: "confirmed" })
        check(confirmed.length === 2, "S2 Strapi holds 2 confirmed bookings")

        // No duplicate event: both bookers are on one event with the fixed id.
        const event = await getEvent(ownerUid, eventIdFor(page.uid, TEN))
        const guests = event.ok ? (event.value.attendees ?? []).map((a) => a.email?.toLowerCase()) : []
        check(event.ok && confirmed.every((b) => guests.includes(b.bookerEmail)), "One event holds both bookers")

        // A retry by someone who already booked is refused, not doubled.
        const winner = confirmed[0]
        if (winner) {
            const retry = await bookSlot(page.uid, { uid: null, email: winner.bookerEmail }, at(660), {})
            check(!retry.ok && retry.refusal === "limit_reached", "Booking again past maxPerPerson is refused")
        }

        // Closing cancels everything and removes the event.
        const { cancelled } = await closeSlotsPageAndCancel(page)
        check(cancelled === 2, "Closing the page cancels both bookings")
        const gone = await getEvent(ownerUid, eventIdFor(page.uid, TEN))
        check(!gone.ok || gone.value.status === "cancelled", "Closing deletes the slot's event")
    } finally {
        if (busyEventId) await deleteEvent(ownerUid, busyEventId)
        for (const row of await listBookings(page.uid)) await removeBooking(row.id)
        await deleteMeetCatRecord(page)
    }
}

main()
    .then(() => {
        platform.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll checks passed. Test data removed.")
        process.exit(failures.length ? 1 : 0)
    })
    .catch((error: unknown) => {
        platform.error("Check aborted:", error)
        process.exit(1)
    })
