import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError, readJson } from "@/lib/api-route"
import { createCommonTime, listOwnedCommonTimes } from "@/app/platform/meetcat/_server/pages"
import { CreateCommonTimeBodySchema } from "@/app/platform/meetcat/schema"
import type { CreateCommonTimeResponse } from "@/app/platform/meetcat/types"
import { requireMeetCatUser } from "../helper"

export const dynamic = "force-dynamic"

/**
 * GET  -> the signed-in user's CommonTimes from the last 90 days (CommonTimeSummary[]).
 * POST -> body { timetable, slug? }; creates a CommonTime owned by the caller. A taken slug gets a
 *         short random suffix; the response's `slug` is the one saved.
 *
 * Per-user, so every response is `private, no-store`.
 */

export async function GET() {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user
        return ok(await listOwnedCommonTimes(user))
    } catch (error) {
        platform.error("GET /api/platform/meetcat/common-time failed:", error)
        return privateError("Your CommonTimes didn't load. Reload the page in a minute.", 500)
    }
}

export async function POST(request: NextRequest) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const body = CreateCommonTimeBodySchema.safeParse(await readJson(request))
        if (!body.success) {
            return privateError(body.error.issues[0]?.message ?? "Check the details and try again.", 400)
        }

        const created: CreateCommonTimeResponse = await createCommonTime(body.data.timetable, user, body.data.slug ?? null)
        return ok(created, "private", 201)
    } catch (error) {
        platform.error("POST /api/platform/meetcat/common-time failed:", error)
        return privateError("Couldn't create the CommonTime. Try again in a minute.", 500)
    }
}
