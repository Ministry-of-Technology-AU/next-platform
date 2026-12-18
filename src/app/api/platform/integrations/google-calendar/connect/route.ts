import { NextResponse, type NextRequest } from "next/server"
import { getAuthenticatedUser } from "@/lib/auth"
import { checkRateLimit } from "@/lib/rate-limit"
import {
    STATE_COOKIE,
    STATE_COOKIE_PATH,
    STATE_TTL_SECONDS,
    buildConsentUrl,
    connectOutcomeUrl,
    createState,
    isConfigError,
    safeReturnTo,
} from "@/lib/google/oauth"

export const dynamic = "force-dynamic"

/**
 * GET ?returnTo=/platform/... -> 302 to Google's consent screen for calendar access.
 * Sets a short-lived nonce cookie that the callback checks against the signed `state`.
 * A navigation, not a fetch: errors come back as `?calendar=<outcome>` on `returnTo`.
 */

const CONNECT_LIMIT = { limit: 5, windowMs: 60_000 }

function backTo(request: NextRequest, returnTo: string, outcome: string, detail?: string): NextResponse {
    return NextResponse.redirect(connectOutcomeUrl(request.url, returnTo, outcome, detail))
}

export async function GET(request: NextRequest) {
    const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"))
    try {
        const user = await getAuthenticatedUser()
        if (!user) return NextResponse.redirect(new URL(`/login?callbackUrl=${encodeURIComponent(returnTo)}`, request.url))
        if (!user.uid) return backTo(request, returnTo, "failed", "session has no Strapi user id")

        if (!checkRateLimit(`google-calendar-connect:${user.uid}`, CONNECT_LIMIT).ok) return backTo(request, returnTo, "busy")

        const { state, nonce } = createState(user.uid, returnTo)
        const response = NextResponse.redirect(buildConsentUrl(state, user.email))
        response.cookies.set(STATE_COOKIE, nonce, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            // Lax: sent on Google's top-level redirect back to the callback.
            sameSite: "lax",
            path: STATE_COOKIE_PATH,
            maxAge: STATE_TTL_SECONDS,
        })
        return response
    } catch (error) {
        platform.error("GET /api/platform/integrations/google-calendar/connect failed:", error)
        if (isConfigError(error)) return backTo(request, returnTo, "not_configured", error.message)
        return backTo(request, returnTo, "failed", error instanceof Error ? error.message : "unknown error")
    }
}
