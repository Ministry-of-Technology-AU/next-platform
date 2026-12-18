import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError, readJson } from "@/lib/api-route"
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit"
import { isInvited } from "@/app/platform/meetcat/_server/access"
import { bookSlot } from "@/app/platform/meetcat/_server/booking"
import { publicBooking } from "@/app/platform/meetcat/_server/bookings"
import { BookingBodySchema } from "@/app/platform/meetcat/schema"
import type { Booking, BookingRefusal } from "@/app/platform/meetcat/types"
import { checkAnswers } from "@/app/platform/meetcat/utils"
import { findSlotsPage, refusal, requireMeetCatUser } from "../../../helper"

export const dynamic = "force-dynamic"

/**
 * POST body { start, answers } -> the new Booking (201). Google sends the invite.
 * Refusals carry a `code`: 409 slot_unavailable (refresh the slots), 409 limit_reached (with
 * `existing`), 409 closed, 403 not_invited, 503 calendar_unavailable.
 */

const BOOK_LIMIT = { limit: 10, windowMs: 60_000 }

const REFUSALS: Record<BookingRefusal, { status: number; message: string }> = {
    slot_unavailable: { status: 409, message: "Someone just took that time, or it no longer works for the host. Pick another." },
    limit_reached: { status: 409, message: "You've already booked as many times as this page allows." },
    closed: { status: 409, message: "This page isn't taking bookings right now." },
    not_invited: { status: 403, message: "This page is invite-only, and your email isn't on the list." },
    calendar_unavailable: { status: 503, message: "Booking is paused on this page for now. Try again later." },
}

type Context = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const limit = checkRateLimit(`meetcat-slots-book:${user.uid}`, BOOK_LIMIT)
        if (!limit.ok) return tooManyRequests(limit.retryAfter)

        const body = BookingBodySchema.safeParse(await readJson(request))
        if (!body.success) return privateError(body.error.issues[0]?.message ?? "Check your answers and try again.", 400)

        const page = await findSlotsPage((await params).id)
        if (page instanceof NextResponse) return page
        if (!isInvited(page, user.email)) return refusal("not_invited", REFUSALS.not_invited.message, 403)

        const email = user.email.toLowerCase()
        const answers = checkAnswers(page.config.fields, body.data.answers, page.config.inviteeMeta[email])
        if (!answers.ok) return refusal("invalid_answer", answers.message, 400, { fieldId: answers.fieldId })

        const result = await bookSlot(page.uid, user, body.data.start, answers.answers)
        if (!result.ok) {
            const { status, message } = REFUSALS[result.refusal]
            const existing: Booking | undefined = result.existing ? publicBooking(result.existing) : undefined
            return refusal(result.refusal, message, status, existing ? { existing } : {})
        }
        return ok(publicBooking(result.booking), "private", 201)
    } catch (error) {
        platform.error("POST /api/platform/meetcat/slots/[id]/bookings failed:", error)
        return privateError("Couldn't book that time. Try again in a minute.", 500)
    }
}
