import { NextResponse, type NextRequest } from "next/server"
import { privateError } from "@/lib/api-route"
import { withCacheControl } from "@/lib/cache/headers"
import { listPageBookings } from "@/app/platform/meetcat/_server/bookings"
import { bookingsCsv } from "@/app/platform/meetcat/_server/csv"
import { findOwnedSlotsPage, requireMeetCatUser } from "../../../helper"

export const dynamic = "force-dynamic"

/** GET ?status=confirmed|all (default confirmed) -> the page's bookings as a CSV download. Owner only. */

type Context = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Context) {
    try {
        const user = await requireMeetCatUser()
        if (user instanceof NextResponse) return user
        const page = await findOwnedSlotsPage((await params).id, user)
        if (page instanceof NextResponse) return page

        const all = request.nextUrl.searchParams.get("status") === "all"
        const rows = await listPageBookings(page, all ? {} : { status: "confirmed" })
        const filename = `${page.slug ?? "meetcat-slots"}-bookings.csv`
        const response = new NextResponse(bookingsCsv(page, rows), {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="${filename}"`,
            },
        })
        return withCacheControl(response, "private")
    } catch (error) {
        platform.error("GET /api/platform/meetcat/slots/[id]/export failed:", error)
        return privateError("Couldn't export the bookings. Try again in a minute.", 500)
    }
}
