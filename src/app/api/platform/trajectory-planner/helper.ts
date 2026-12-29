import "server-only"

import type { NextResponse } from "next/server"
import { getAuthenticatedUser, hasAccess } from "@/lib/auth"
import { privateError } from "@/lib/api-route"

export { ok, privateError, readJson } from "@/lib/api-route"

/** Shared plumbing for the trajectory planner routes. */

/** The signed-in student's Strapi id, or the error response to send instead. */
export async function requirePlannerUser(): Promise<{ uid: number } | NextResponse> {
    const user = await getAuthenticatedUser()
    if (!user) return privateError("Sign in to use the trajectory planner.", 401)
    if (!hasAccess(user, ["platform"])) return privateError("The trajectory planner is for Ashoka students.", 403)
    if (!user.uid) return privateError("We couldn't find your account. Sign out, sign back in and try again.", 404)
    return { uid: user.uid }
}
