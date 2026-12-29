import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError, readJson } from "@/lib/api-route"
import { isPageOwner } from "@/app/platform/meetcat/_server/access"
import {
    deleteMeetCatRecord,
    getMeetCatRecord,
    saveAvailability,
    updateCommonTimeSettings,
} from "@/app/platform/meetcat/_server/pages"
import { UpdateCommonTimeBodySchema } from "@/app/platform/meetcat/schema"
import type { CommonTimeResponse, MeetCatRecord } from "@/app/platform/meetcat/types"
import { requireMeetCatUser } from "../../helper"

export const dynamic = "force-dynamic"

/**
 * One CommonTime, by uid or custom slug.
 *
 * GET    -> CommonTimeResponse (the poll plus whether the caller owns it)
 * PUT    -> body { timetable, isAvailabilityUpdate, slug? }. true: saves the caller's own availability.
 *           false: owner-only settings change (and custom link); responses are kept from the stored record.
 * DELETE -> owner only.
 */

type Context = { params: Promise<{ id: string }> }

async function findCommonTime(id: string): Promise<MeetCatRecord | null> {
    const record = await getMeetCatRecord(id)
    return record && record.kind === "common_time" ? record : null
}

export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const record = await findCommonTime((await params).id)
        if (!record) return privateError("This CommonTime doesn't exist, or the link is wrong.", 404)

        const response: CommonTimeResponse = {
            title: record.title,
            grid: record.grid,
            slug: record.slug,
            status: record.status,
            isOwner: isPageOwner(record, user),
        }
        return ok(response)
    } catch (error) {
        platform.error("GET /api/platform/meetcat/common-time/[id] failed:", error)
        return privateError("This CommonTime didn't load. Reload the page in a minute.", 500)
    }
}

export async function PUT(request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const body = UpdateCommonTimeBodySchema.safeParse(await readJson(request))
        if (!body.success) {
            return privateError(body.error.issues[0]?.message ?? "Check the details and try again.", 400)
        }

        const record = await findCommonTime((await params).id)
        if (!record) return privateError("This CommonTime doesn't exist, or the link is wrong.", 404)

        if (body.data.isAvailabilityUpdate) {
            // Only the caller's own row is read from the request; everyone else's comes from Strapi.
            const mine = body.data.timetable.grid.blockedTimes[user.email] ?? []
            await saveAvailability(record.uid, user.email, mine)
            return ok({ saved: true })
        }

        if (!isPageOwner(record, user)) {
            return privateError("Only the person who made this CommonTime can change its settings.", 403)
        }
        // A taken slug gets a short random suffix; the response says which one was saved.
        const updated = await updateCommonTimeSettings(record.uid, body.data.timetable, user.uid, body.data.slug)
        if (!updated) return privateError("This CommonTime doesn't exist, or the link is wrong.", 404)
        return ok({ saved: true, slug: updated.slug })
    } catch (error) {
        platform.error("PUT /api/platform/meetcat/common-time/[id] failed:", error)
        return privateError("Couldn't save. Try again in a minute.", 500)
    }
}

export async function DELETE(_request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const record = await findCommonTime((await params).id)
        if (!record) return privateError("This CommonTime doesn't exist, or the link is wrong.", 404)
        if (!isPageOwner(record, user)) {
            return privateError("Only the person who made this CommonTime can delete it.", 403)
        }

        await deleteMeetCatRecord(record)
        return ok({ deleted: true })
    } catch (error) {
        platform.error("DELETE /api/platform/meetcat/common-time/[id] failed:", error)
        return privateError("Couldn't delete the CommonTime. Try again in a minute.", 500)
    }
}
