import "server-only"

import type { NextResponse } from "next/server"
import { getAuthenticatedUser, hasAccess } from "@/lib/auth"
import { privateError } from "@/lib/api-route"

/** The signed-in user's Strapi id and email, or the error response to send instead. */
export async function requireIntegrationUser(): Promise<{ uid: number; email: string } | NextResponse> {
    const user = await getAuthenticatedUser()
    if (!user) return privateError("Sign in to manage connected accounts.", 401)
    if (!hasAccess(user, ["platform"])) return privateError("Connected accounts are for Ashoka accounts.", 403)
    if (!user.uid) return privateError("We couldn't find your account. Sign out, sign back in and try again.", 404)
    return { uid: user.uid, email: user.email }
}
