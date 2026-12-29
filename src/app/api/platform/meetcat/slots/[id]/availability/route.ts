import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError } from "@/lib/api-route"
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit"
import { isInvited, isPageOwner } from "@/app/platform/meetcat/_server/access"
import { MAX_RANGE_DAYS, SLOTS_VIEW_LIMIT, availableSlots, slotsViewKey } from "@/app/platform/meetcat/_server/availability"
import { publicBooking } from "@/app/platform/meetcat/_server/bookings"
import { publicPage } from "@/app/platform/meetcat/_server/slots"
import { AvailabilityQuerySchema } from "@/app/platform/meetcat/schema"
import type { SlotsAvailabilityResponse } from "@/app/platform/meetcat/types"
import { findSlotsPage, refusal, requireMeetCatUser } from "../../../helper"

export const dynamic = "force-dynamic"

/**
 * GET ?from&to (ISO, at most 31 days apart) -> SlotsAvailabilityResponse: what a booker may see
 * of the page, the slots they can book, and their own bookings on it. Never other bookers.
 * 503 `calendar_unavailable` when the owner's calendar can't be read (booking is paused).
 * Reads the owner's private calendar, so `private, no-store`.
 */

const DAY_MS = 24 * 60 * 60 * 1000

type Context = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const limit = checkRateLimit(slotsViewKey(user.uid), SLOTS_VIEW_LIMIT)
        if (!limit.ok) return tooManyRequests(limit.retryAfter)

        const query = AvailabilityQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
        if (!query.success) return privateError("Pass from and to as ISO dates.", 400)
        const { from, to } = query.data
        if (from && to && (Date.parse(to) < Date.parse(from) || Date.parse(to) - Date.parse(from) > MAX_RANGE_DAYS * DAY_MS)) {
            return privateError(`Ask for at most ${MAX_RANGE_DAYS} days at a time.`, 400)
        }

        const page = await findSlotsPage((await params).id)
        if (page instanceof NextResponse) return page
        if (!isInvited(page, user.email) && !isPageOwner(page, user)) {
            return refusal("not_invited", "This page is invite-only, and your email isn't on the list.", 403)
        }

        const result = await availableSlots(page, user.email, { from, to })
        if (!result.ok) {
            return refusal("calendar_unavailable", "Booking is paused on this page for now. Try again later.", 503, { page: publicPage(page) })
        }

        const response: SlotsAvailabilityResponse = {
            page: publicPage(page),
            slots: result.slots,
            myBookings: result.mine.map(publicBooking),
        }
        return ok(response)
    } catch (error) {
        platform.error("GET /api/platform/meetcat/slots/[id]/availability failed:", error)
        return privateError("Free times didn't load. Reload the page in a minute.", 500)
    }
}
