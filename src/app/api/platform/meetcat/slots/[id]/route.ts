import { NextResponse, type NextRequest } from "next/server"
import { ok, privateError, readJson } from "@/lib/api-route"
import { closeSlotsPageAndCancel } from "@/app/platform/meetcat/_server/booking"
import { listPageBookings, publicBooking } from "@/app/platform/meetcat/_server/bookings"
import { updateSlotsPage } from "@/app/platform/meetcat/_server/slots"
import { UpdateSlotsBodySchema } from "@/app/platform/meetcat/schema"
import type { SlotsOwnerResponse } from "@/app/platform/meetcat/types"
import { findOwnedSlotsPage, requireMeetCatUser } from "../../helper"

export const dynamic = "force-dynamic"

/**
 * One Slots page, owner only (bookers use ./availability and ./bookings).
 * GET    -> SlotsOwnerResponse: the page with every booking, past and cancelled included.
 * PUT    -> body: any of { title, grid, config, slug, status }. Returns the updated page.
 * DELETE -> closes the page and cancels its upcoming bookings (guests get Google's cancellation).
 */

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user
        const page = await findOwnedSlotsPage((await params).id, user)
        if (page instanceof NextResponse) return page

        const bookings = await listPageBookings(page)
        const response: SlotsOwnerResponse = { page, bookings: bookings.map(publicBooking) }
        return ok(response)
    } catch (error) {
        platform.error("GET /api/platform/meetcat/slots/[id] failed:", error)
        return privateError("This page didn't load. Reload in a minute.", 500)
    }
}

export async function PUT(request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user

        const body = UpdateSlotsBodySchema.safeParse(await readJson(request))
        if (!body.success) return privateError(body.error.issues[0]?.message ?? "Check the details and try again.", 400)

        const page = await findOwnedSlotsPage((await params).id, user)
        if (page instanceof NextResponse) return page

        const updated = await updateSlotsPage(page.uid, body.data, user)
        if (!updated) return privateError("This Slots page doesn't exist anymore.", 404)
        return ok(updated)
    } catch (error) {
        platform.error("PUT /api/platform/meetcat/slots/[id] failed:", error)
        return privateError("Couldn't save your changes. Try again in a minute.", 500)
    }
}

export async function DELETE(_request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user
        const page = await findOwnedSlotsPage((await params).id, user)
        if (page instanceof NextResponse) return page

        // Closed first, so nobody books while the cancellations go out.
        const closed = await updateSlotsPage(page.uid, { status: "closed" }, user)
        const { cancelled } = await closeSlotsPageAndCancel(closed ?? page)
        return ok({ status: "closed", cancelled })
    } catch (error) {
        platform.error("DELETE /api/platform/meetcat/slots/[id] failed:", error)
        return privateError("Couldn't close the page. Try again in a minute.", 500)
    }
}
