import "server-only"

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { z } from "zod"

/**
 * Google OAuth for a user's own calendar, shared by every tool (MeetCat Slots first).
 * Uses the platform's one OAuth client, the same one sign-in uses: AUTH_CLIENT_ID /
 * AUTH_CLIENT_SECRET, with CALENDAR_CALLBACK_URL registered on it as a redirect URI.
 * The `state` parameter is signed with a key derived from NEXTAUTH_SECRET and bound to the
 * signed-in user and a cookie nonce.
 */

const CLIENT_ID = process.env.AUTH_CLIENT_ID
const CLIENT_SECRET = process.env.AUTH_CLIENT_SECRET
const REDIRECT_URI = process.env.CALENDAR_CALLBACK_URL
const AUTH_SECRET = process.env.NEXTAUTH_SECRET
const HOSTED_DOMAIN = process.env.ALLOWED_EMAIL_DOMAIN || "ashoka.edu.in"

export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"
const SCOPES = ["openid", "email", CALENDAR_SCOPE]

/** Cookie holding the nonce that `state` must carry. Scoped to the callback path. */
export const STATE_COOKIE = "google_oauth_nonce"
export const STATE_COOKIE_PATH = "/api/calendar"
export const STATE_TTL_SECONDS = 10 * 60

/** Marks a `state` as ours, so the shared callback can tell this flow from the semester planner's. */
const STATE_PREFIX = "gc1."

function required(value: string | undefined, name: string): string {
    if (!value) throw new Error(`${name} is not set`)
    return value
}

// ── state ────────────────────────────────────────────────────────────────────

const StatePayloadSchema = z.object({
    uid: z.number(),
    nonce: z.string().min(16),
    returnTo: z.string(),
    exp: z.number(),
})
export type StatePayload = z.infer<typeof StatePayloadSchema>

/** Its own key, derived from the auth secret, so a `state` can never pass for anything NextAuth signs. */
let stateKey: Buffer | null = null
function getStateKey(): Buffer {
    stateKey ??= createHmac("sha256", required(AUTH_SECRET, "NEXTAUTH_SECRET")).update("google-oauth-state:v1").digest()
    return stateKey
}

function sign(data: string): string {
    return createHmac("sha256", getStateKey()).update(data).digest("base64url")
}

/** A fresh nonce for the cookie and a signed `state` that carries it. */
export function createState(uid: number, returnTo: string): { state: string; nonce: string } {
    const nonce = randomBytes(24).toString("base64url")
    const payload: StatePayload = { uid, nonce, returnTo, exp: Math.floor(Date.now() / 1000) + STATE_TTL_SECONDS }
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
    return { state: `${STATE_PREFIX}${body}.${sign(body)}`, nonce }
}

export function isOurState(state: string | null): state is string {
    return Boolean(state?.startsWith(STATE_PREFIX))
}

/** The payload if the signature, expiry and cookie nonce all check out, otherwise null. */
export function verifyState(state: string, cookieNonce: string | undefined): StatePayload | null {
    const [body, signature] = state.slice(STATE_PREFIX.length).split(".")
    if (!body || !signature || !cookieNonce) return null
    const expected = Buffer.from(sign(body))
    const given = Buffer.from(signature)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    try {
        const payload = StatePayloadSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")))
        if (payload.exp < Date.now() / 1000) return null
        const a = Buffer.from(payload.nonce)
        const b = Buffer.from(cookieNonce)
        return a.length === b.length && timingSafeEqual(a, b) ? payload : null
    } catch {
        return null
    }
}

/**
 * Where to send the browser after the connect flow: `returnTo` with `?calendar=<outcome>`.
 * Outside production, `&calendarDetail=` carries the exact reason (env key names, Google error
 * codes, Strapi messages; never a secret) so a failed connection can be diagnosed in one try.
 */
export function connectOutcomeUrl(base: string, returnTo: string, outcome: string, detail?: string): URL {
    const url = new URL(returnTo, base)
    url.searchParams.set("calendar", outcome)
    if (detail && process.env.NODE_ENV !== "production") url.searchParams.set("calendarDetail", detail.slice(0, 300))
    return url
}

/** True for the errors thrown when an env key this flow needs is missing or malformed. */
export function isConfigError(error: unknown): error is Error {
    return error instanceof Error && /(is not set|must be 32 bytes)/.test(error.message)
}

/** Only same-site paths, never "//host" or a full URL. */
export function safeReturnTo(value: string | null, fallback = "/platform/profile"): string {
    if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback
    return value
}

// ── consent and tokens ───────────────────────────────────────────────────────

export function buildConsentUrl(state: string, loginHint: string): string {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth")
    url.searchParams.set("client_id", required(CLIENT_ID, "AUTH_CLIENT_ID"))
    url.searchParams.set("redirect_uri", required(REDIRECT_URI, "CALENDAR_CALLBACK_URL"))
    url.searchParams.set("response_type", "code")
    url.searchParams.set("scope", SCOPES.join(" "))
    url.searchParams.set("access_type", "offline")
    // Always show consent, so Google always returns a refresh token.
    url.searchParams.set("prompt", "consent")
    url.searchParams.set("include_granted_scopes", "true")
    url.searchParams.set("login_hint", loginHint)
    url.searchParams.set("hd", HOSTED_DOMAIN)
    url.searchParams.set("state", state)
    return url.toString()
}

const TokenResponseSchema = z.object({
    access_token: z.string(),
    expires_in: z.number(),
    refresh_token: z.string().optional(),
    scope: z.string().default(""),
    id_token: z.string().optional(),
})
export type TokenResponse = z.infer<typeof TokenResponseSchema>

async function tokenRequest(params: Record<string, string>): Promise<{ ok: true; tokens: TokenResponse } | { ok: false; error: string }> {
    const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: required(CLIENT_ID, "AUTH_CLIENT_ID"),
            client_secret: required(CLIENT_SECRET, "AUTH_CLIENT_SECRET"),
            ...params,
        }),
        cache: "no-store",
    })
    const json: unknown = await response.json().catch(() => null)
    if (!response.ok) {
        const body = json as { error?: unknown; error_description?: unknown } | null
        const error = typeof body?.error === "string" ? body.error : `http_${response.status}`
        const description = typeof body?.error_description === "string" ? ` (${body.error_description})` : ""
        return { ok: false, error: `${error}${description}` }
    }
    const parsed = TokenResponseSchema.safeParse(json)
    return parsed.success ? { ok: true, tokens: parsed.data } : { ok: false, error: "malformed_response" }
}

/**
 * Which OAuth client this server uses, for error details: the project number that starts a client
 * ID, never the secret. Compare it with the client_id in the Google consent screen's URL.
 */
export function clientLabel(): string {
    return CLIENT_ID ? `client ${CLIENT_ID.split("-")[0]}…, secret ${CLIENT_SECRET ? `${CLIENT_SECRET.length} chars` : "missing"}` : "client missing"
}

export function exchangeCode(code: string) {
    return tokenRequest({ code, grant_type: "authorization_code", redirect_uri: required(REDIRECT_URI, "CALENDAR_CALLBACK_URL") })
}

export function refreshAccessToken(refreshToken: string) {
    return tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" })
}

/**
 * The email in an ID token. Not signature-checked: the token came straight from Google's token
 * endpoint over TLS in this request, which OpenID Connect allows in place of verification.
 */
export function emailFromIdToken(idToken: string | undefined): string | null {
    const payload = idToken?.split(".")[1]
    if (!payload) return null
    try {
        const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { email?: unknown; email_verified?: unknown }
        return typeof claims.email === "string" && claims.email_verified !== false ? claims.email.toLowerCase() : null
    } catch {
        return null
    }
}

/** Best effort: a token Google already dropped is fine to forget. */
export async function revokeToken(token: string): Promise<void> {
    await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }),
        cache: "no-store",
    }).catch(() => undefined)
}
