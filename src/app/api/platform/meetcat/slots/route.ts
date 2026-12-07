import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError, readJson } from "@/lib/api-route"
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit"
import { getCalendarStatus } from "@/lib/google/user-calendar"
import { createSlotsPage, slotsOverview } from "@/app/platform/meetcat/_server/slots"
import { CreateSlotsBodySchema } from "@/app/platform/meetcat/schema"
import type { CreateSlotsResponse, SlotsListResponse } from "@/app/platform/meetcat/types"
import { refusal, requireMeetCatUser } from "../helper"

export const dynamic = "force-dynamic"

/**
 * GET  -> SlotsListResponse: the caller's Slots pages (with upcoming booking counts) and the
 *         upcoming bookings they made on anyone's page.
 * POST -> body { title, grid, config, slug? }; needs a connected Google Calendar (412 otherwise).
 *         A taken slug gets a short random suffix; the response's `slug` is the one saved.
 * Per-user: `private, no-store`.
 */

const CREATE_LIMIT = { limit: 10, windowMs: 60_000 }

export async function GET() {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const response: SlotsListResponse = await slotsOverview(user)
        return ok(response)
    } catch (error) {
        platform.error("GET /api/platform/meetcat/slots failed:", error)
        return privateError("Your Slots pages didn't load. Reload the page in a minute.", 500)
    }
}

export async function POST(request: NextRequest) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const limit = checkRateLimit(`meetcat-slots-create:${user.uid}`, CREATE_LIMIT)
        if (!limit.ok) return tooManyRequests(limit.retryAfter)

        const body = CreateSlotsBodySchema.safeParse(await readJson(request))
        if (!body.success) return privateError(body.error.issues[0]?.message ?? "Check the details and try again.", 400)

        const calendar = await getCalendarStatus(user.uid)
        if (calendar.state !== "connected") {
            return refusal("calendar_not_connected", "Connect your Google Calendar on your profile page first, so bookings can go into it.", 412)
        }

        const created: CreateSlotsResponse = await createSlotsPage(body.data, user)
        return ok(created, "private", 201)
    } catch (error) {
        platform.error("POST /api/platform/meetcat/slots failed:", error)
        return privateError("Couldn't create the Slots page. Try again in a minute.", 500)
    }
}
