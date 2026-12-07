import { NextResponse } from "next/server"
import { ok, privateError } from "@/lib/api-route"
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit"
import { disconnectCalendar, getCalendarStatus, type CalendarConnectionStatus } from "@/lib/google/user-calendar"
import { requireIntegrationUser } from "../helper"

export const dynamic = "force-dynamic"

/**
 * The signed-in user's Google Calendar connection.
 * GET    -> CalendarConnectionStatus { state: none | connected | revoked, email, connectedAt }. Never the token.
 * DELETE -> revokes the token at Google and forgets it.
 * Per-user: `private, no-store`.
 */

const DISCONNECT_LIMIT = { limit: 5, windowMs: 60_000 }

export async function GET() {
    try {
        const user = await requireIntegrationUser()
        if (user instanceof NextResponse) return user
        const status: CalendarConnectionStatus = await getCalendarStatus(user.uid)
        return ok(status)
    } catch (error) {
        platform.error("GET /api/platform/integrations/google-calendar failed:", error)
        return privateError("Couldn't check your calendar connection. Reload the page in a minute.", 500)
    }
}

export async function DELETE() {
    try {
        const user = await requireIntegrationUser()
        if (user instanceof NextResponse) return user

        const limit = checkRateLimit(`google-calendar-disconnect:${user.uid}`, DISCONNECT_LIMIT)
        if (!limit.ok) return tooManyRequests(limit.retryAfter)

        await disconnectCalendar(user.uid)
        return ok({ state: "none" })
    } catch (error) {
        platform.error("DELETE /api/platform/integrations/google-calendar failed:", error)
        return privateError("Couldn't disconnect your calendar. Try again in a minute.", 500)
    }
}
