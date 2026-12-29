import "server-only"

import { NextResponse, type NextRequest } from "next/server"
import { describeStrapiError } from "@/lib/apis/strapi"
import { getAuthenticatedUser } from "@/lib/auth"
import {
    STATE_COOKIE,
    STATE_COOKIE_PATH,
    clientLabel,
    connectOutcomeUrl,
    emailFromIdToken,
    exchangeCode,
    isConfigError,
    revokeToken,
    safeReturnTo,
    verifyState,
} from "@/lib/google/oauth"
import { hasCalendarScope, saveCalendarConnection } from "@/lib/google/user-calendar"

/**
 * The stored-connection branch of /api/calendar/callback (MeetCat PRD, flow F1).
 * Outcomes come back on `returnTo` as `?calendar=`: connected, denied, wrong_account,
 * missing_scope, expired, not_configured or failed (with a reason outside production).
 * Nothing is stored unless every check passes.
 */
export async function handleCalendarConnect(request: NextRequest, state: string): Promise<NextResponse> {
    const params = request.nextUrl.searchParams
    const cookieNonce = request.cookies.get(STATE_COOKIE)?.value

    const finish = (returnTo: string, outcome: string, detail?: string): NextResponse => {
        if (outcome !== "connected") platform.warn("Google Calendar connect:", outcome, detail ?? "")
        const response = NextResponse.redirect(connectOutcomeUrl(request.url, returnTo, outcome, detail))
        response.cookies.set(STATE_COOKIE, "", { path: STATE_COOKIE_PATH, maxAge: 0 })
        return response
    }

    let payload: ReturnType<typeof verifyState>
    try {
        payload = verifyState(state, cookieNonce)
    } catch (error) {
        return finish("/platform/profile", isConfigError(error) ? "not_configured" : "failed", error instanceof Error ? error.message : undefined)
    }
    if (!payload) {
        return finish(
            "/platform/profile",
            "expired",
            cookieNonce
                ? "state signature or 10-minute expiry check failed"
                : `no ${STATE_COOKIE} cookie on the callback: CALENDAR_CALLBACK_URL's host (${request.nextUrl.host}) must match the host you browse on`,
        )
    }
    const returnTo = safeReturnTo(payload.returnTo)
    if (params.get("error")) return finish(returnTo, "denied")

    try {
        const user = await getAuthenticatedUser()
        if (!user || user.uid !== payload.uid) return finish(returnTo, "failed", "signed-in user changed during the flow")

        const code = params.get("code")
        if (!code) return finish(returnTo, "failed", "Google returned no code")

        const result = await exchangeCode(code)
        if (!result.ok) return finish(returnTo, "failed", `token exchange: ${result.error}; ${clientLabel()}`)
        const { tokens } = result
        const dropTokens = () => revokeToken(tokens.refresh_token ?? tokens.access_token)

        const email = emailFromIdToken(tokens.id_token)
        if (!email || email !== user.email.toLowerCase()) {
            await dropTokens()
            return finish(returnTo, "wrong_account", `Google account ${email ?? "unknown"}, signed in as ${user.email}`)
        }
        if (!hasCalendarScope(tokens.scope)) {
            // The calendar box was unticked on the consent screen.
            await dropTokens()
            return finish(returnTo, "missing_scope")
        }
        if (!tokens.refresh_token) return finish(returnTo, "failed", "Google returned no refresh token")

        await saveCalendarConnection(user.uid, { email, scopes: tokens.scope.split(" "), refreshToken: tokens.refresh_token })
        return finish(returnTo, "connected")
    } catch (error) {
        platform.error("Google Calendar connect: callback failed", error)
        if (isConfigError(error)) return finish(returnTo, "not_configured", error.message)
        // Most likely the Strapi save: missing `integrations` field or no update permission on users.
        return finish(returnTo, "failed", `saving the connection: ${describeStrapiError(error)}`)
    }
}
