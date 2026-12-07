import "server-only"

import { NextResponse } from "next/server"
import { getAuthenticatedUser, hasAccess } from "@/lib/auth"
import { privateError } from "@/lib/api-route"
import { withCacheControl } from "@/lib/cache/headers"
import { isPageOwner } from "@/app/platform/meetcat/_server/access"
import { getSlotsPage } from "@/app/platform/meetcat/_server/slots"
import type { SlotsPage } from "@/app/platform/meetcat/types"

/** Shared plumbing for the MeetCat routes. */

export interface MeetCatUser {
    uid: number
    email: string
}

/** The signed-in user's Strapi id and email, or the error response to send instead. */
export async function requireMeetCatUser(): Promise<MeetCatUser | NextResponse> {
    const user = await getAuthenticatedUser()
    if (!user) return privateError("Sign in to use MeetCat.", 401)
    if (!hasAccess(user, ["platform"])) return privateError("MeetCat is for Ashoka accounts.", 403)
    if (!user.uid) return privateError("We couldn't find your account. Sign out, sign back in and try again.", 404)
    return { uid: user.uid, email: user.email }
}

/**
 * An error the client acts on, not just shows: `{ success: false, error, code }`, plus any extra
 * fields (e.g. the booking that hit the limit). Never cached.
 */
export function refusal(code: string, message: string, status: number, extra: Record<string, unknown> = {}): NextResponse {
    return withCacheControl(NextResponse.json({ success: false, error: message, code, ...extra }, { status }), "private")
}

/** A Slots page by uid or slug, or the 404 to send. */
export async function findSlotsPage(id: string): Promise<SlotsPage | NextResponse> {
    const page = await getSlotsPage(id)
    return page ?? privateError("This Slots page doesn't exist, or the link is wrong.", 404)
}

/** A Slots page the caller owns, or the 404 / 403 to send. */
export async function findOwnedSlotsPage(id: string, user: MeetCatUser): Promise<SlotsPage | NextResponse> {
    const page = await findSlotsPage(id)
    if (page instanceof NextResponse) return page
    return isPageOwner(page, user) ? page : privateError("Only the page's owner can do that.", 403)
}
