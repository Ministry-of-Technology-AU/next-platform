import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError } from "@/lib/api-route"
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit"
import { isPageOwner } from "@/app/platform/meetcat/_server/access"
import { cancelBooking } from "@/app/platform/meetcat/_server/booking"
import { getBooking } from "@/app/platform/meetcat/_server/bookings"
import { findSlotsPage, requireMeetCatUser } from "../../../../helper"

export const dynamic = "force-dynamic"

/**
 * DELETE -> cancels one booking. The booker may cancel their own; the page owner may cancel any.
 * The booker comes off the Google event (deleted when nobody is left). Cancelling twice is fine.
 */

const CANCEL_LIMIT = { limit: 10, windowMs: 60_000 }

type Context = { params: Promise<{ id: string; bookingUid: string }> }

export async function DELETE(_request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const limit = checkRateLimit(`meetcat-slots-cancel:${user.uid}`, CANCEL_LIMIT)
        if (!limit.ok) return tooManyRequests(limit.retryAfter)

        const { id, bookingUid } = await params
        const page = await findSlotsPage(id)
        if (page instanceof NextResponse) return page

        const booking = await getBooking(bookingUid)
        // Same answer for "no such booking" and "not yours", so ids can't be probed.
        const notFound = privateError("This booking doesn't exist.", 404)
        if (!booking || booking.pageUid !== page.uid) return notFound
        const isBooker = booking.bookerEmail === user.email.toLowerCase()
        const isOwner = isPageOwner(page, user)
        if (!isBooker && !isOwner) return notFound

        const result = await cancelBooking(bookingUid, isBooker ? "booker" : "owner")
        if (result === "not_found") return notFound
        return ok({ status: "cancelled" })
    } catch (error) {
        platform.error("DELETE /api/platform/meetcat/slots/[id]/bookings/[bookingUid] failed:", error)
        return privateError("Couldn't cancel the booking. Try again in a minute.", 500)
    }
}
