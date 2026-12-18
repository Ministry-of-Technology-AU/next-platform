import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError } from "@/lib/api-route"
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit"
import { previewSlug } from "@/app/platform/meetcat/_server/slugs"
import { SlugSchema } from "@/app/platform/meetcat/schema"
import { requireMeetCatUser } from "../helper"

export const dynamic = "force-dynamic"

/**
 * GET ?value=<slug>&exclude=<uid> -> { available, slug }
 * Live check for the custom-link field. `slug` is what would be saved: the value itself if it's
 * free, otherwise a suffixed variant. `exclude` is the record being edited. A preview only:
 * the create and update routes claim the slug under a lock.
 * Rate limited per user: the field checks at most once per typing pause, so 30 a minute is
 * far above real use and stops anyone scripting it.
 */

const CHECK_LIMIT = { limit: 30, windowMs: 60_000 }
export async function GET(request: NextRequest) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const limit = checkRateLimit(`meetcat-slug:${user.uid}`, CHECK_LIMIT)
        if (!limit.ok) return tooManyRequests(limit.retryAfter)

        const params = request.nextUrl.searchParams
        const value = SlugSchema.safeParse(params.get("value") ?? "")
        if (!value.success) return privateError(value.error.issues[0]?.message ?? "Check the link.", 400)

        const exclude = params.get("exclude")?.slice(0, 100) || undefined
        return ok(await previewSlug(value.data, exclude))
    } catch (error) {
        platform.error("GET /api/platform/meetcat/slug failed:", error)
        return privateError("Couldn't check that link right now.", 500)
    }
}
