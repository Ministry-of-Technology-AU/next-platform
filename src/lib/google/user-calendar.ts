import "server-only"

import { z } from "zod"
import { strapiGet, strapiPut } from "@/lib/apis/strapi"
import { CALENDAR_SCOPE, refreshAccessToken, revokeToken } from "./oauth"
import { decryptToken, encryptToken } from "./token-crypto"

/**
 * A user's own Google Calendar connection, made once (profile page) and used by any tool.
 * Stored on the Strapi user as `integrations.googleCalendar`, with the refresh token encrypted.
 * Nothing here ever returns the token to a caller outside this file except as a short-lived
 * access token for a server-side Google call. Per-user data: never cached.
 */

const ConnectionSchema = z.object({
    email: z.string(),
    scopes: z.array(z.string()),
    refreshToken: z.string(),
    status: z.enum(["connected", "revoked"]),
    connectedAt: z.string(),
})
type Connection = z.infer<typeof ConnectionSchema>

export type CalendarConnectionState = "none" | "connected" | "revoked"

/** What the browser may see: never the token. */
export interface CalendarConnectionStatus {
    state: CalendarConnectionState
    email: string | null
    connectedAt: string | null
}

async function readIntegrations(uid: number): Promise<Record<string, unknown>> {
    const user = (await strapiGet(`/users/${uid}`, { fields: ["integrations"] })) as { integrations?: unknown } | null
    const raw = user?.integrations
    return raw && typeof raw === "object" && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {}
}

/** Writes `googleCalendar` (or removes it with null) and keeps any other integration as it is. */
async function writeConnection(uid: number, connection: Connection | null): Promise<void> {
    const integrations = await readIntegrations(uid)
    if (connection) integrations.googleCalendar = connection
    else delete integrations.googleCalendar
    await strapiPut(`/users/${uid}`, { integrations })
}

async function getConnection(uid: number): Promise<Connection | null> {
    const parsed = ConnectionSchema.safeParse((await readIntegrations(uid)).googleCalendar)
    return parsed.success ? parsed.data : null
}

export async function getCalendarStatus(uid: number): Promise<CalendarConnectionStatus> {
    const connection = await getConnection(uid)
    if (!connection) return { state: "none", email: null, connectedAt: null }
    return { state: connection.status, email: connection.email, connectedAt: connection.connectedAt }
}

export async function saveCalendarConnection(uid: number, input: { email: string; scopes: string[]; refreshToken: string }): Promise<void> {
    await writeConnection(uid, {
        email: input.email,
        scopes: input.scopes,
        refreshToken: encryptToken(input.refreshToken),
        status: "connected",
        connectedAt: new Date().toISOString(),
    })
}

/** Revokes the token at Google (best effort) and forgets it. */
export async function disconnectCalendar(uid: number): Promise<void> {
    const connection = await getConnection(uid)
    const token = connection ? decryptToken(connection.refreshToken) : null
    if (token) await revokeToken(token)
    await writeConnection(uid, null)
}

export function hasCalendarScope(scope: string): boolean {
    return scope.split(" ").includes(CALENDAR_SCOPE)
}

/** Why no Calendar call could be made for this user. */
export type CalendarUnavailable = "not_connected" | "revoked" | "failed"

export type AccessTokenResult = { ok: true; accessToken: string } | { ok: false; reason: CalendarUnavailable }

/**
 * A fresh access token for a server-side Calendar call. Marks the connection `revoked` when
 * Google says the refresh token is no longer valid (password change, admin action, user revoked).
 */
export async function getUserAccessToken(uid: number): Promise<AccessTokenResult> {
    const connection = await getConnection(uid)
    if (!connection) return { ok: false, reason: "not_connected" }
    if (connection.status === "revoked") return { ok: false, reason: "revoked" }

    const refreshToken = decryptToken(connection.refreshToken)
    if (!refreshToken) {
        platform.error("Google Calendar: stored token didn't decrypt for user", uid)
        return { ok: false, reason: "failed" }
    }

    const result = await refreshAccessToken(refreshToken)
    if (result.ok) return { ok: true, accessToken: result.tokens.access_token }
    if (result.error === "invalid_grant") {
        await writeConnection(uid, { ...connection, status: "revoked" })
        return { ok: false, reason: "revoked" }
    }
    platform.error("Google Calendar: token refresh failed", uid, result.error)
    return { ok: false, reason: "failed" }
}

const CALENDAR_API = "https://www.googleapis.com/calendar/v3"

/**
 * An authorised request to the Calendar API on the user's behalf. `path` starts at the API
 * root, e.g. "/calendars/primary/events". Returns the Google response, or why no request was made.
 */
export async function calendarFetch(
    uid: number,
    path: string,
    init: RequestInit = {},
): Promise<{ ok: true; response: Response } | { ok: false; reason: CalendarUnavailable }> {
    const token = await getUserAccessToken(uid)
    if (!token.ok) return { ok: false, reason: token.reason }
    const headers = new Headers(init.headers)
    headers.set("Authorization", `Bearer ${token.accessToken}`)
    if (init.body) headers.set("Content-Type", "application/json")
    const response = await fetch(`${CALENDAR_API}${path}`, { ...init, headers, cache: "no-store" })
    return { ok: true, response }
}

// ── Events on the user's primary calendar ────────────────────────────────────
// Thin, typed wrappers over calendarFetch. Tool-specific rules (which events block, what an
// event says) live with the tool, e.g. meetcat/_server/calendar-events.ts.

const EventTimeSchema = z.object({ dateTime: z.string().optional(), date: z.string().optional(), timeZone: z.string().optional() })

export const CalendarEventSchema = z.looseObject({
    id: z.string(),
    status: z.string().optional(),
    summary: z.string().optional(),
    start: EventTimeSchema.optional(),
    end: EventTimeSchema.optional(),
    transparency: z.string().optional(),
    attendees: z
        .array(
            z.looseObject({
                email: z.string().optional(),
                self: z.boolean().optional(),
                organizer: z.boolean().optional(),
                responseStatus: z.string().optional(),
            }),
        )
        .optional(),
    extendedProperties: z.object({ private: z.record(z.string(), z.string()).optional() }).optional(),
    hangoutLink: z.string().optional(),
})
export type CalendarEvent = z.infer<typeof CalendarEventSchema>

/** A Google answer we don't handle: not a missing event, not a clash of ids. */
export class CalendarApiError extends Error {
    constructor(
        readonly status: number,
        detail: string,
    ) {
        super(`Google Calendar ${status}: ${detail}`)
    }
}

export type CalendarResult<T> =
    | { ok: true; value: T }
    | { ok: false; reason: CalendarUnavailable | "not_found" | "conflict" }

const EVENTS = "/calendars/primary/events"

async function errorDetail(response: Response): Promise<string> {
    const body = (await response.json().catch(() => null)) as { error?: { message?: unknown } } | null
    return typeof body?.error?.message === "string" ? body.error.message : response.statusText
}

async function eventCall(uid: number, path: string, init: RequestInit = {}): Promise<CalendarResult<CalendarEvent | null>> {
    const call = await calendarFetch(uid, path, init)
    if (!call.ok) return call
    const { response } = call
    if (response.status === 404 || response.status === 410) return { ok: false, reason: "not_found" }
    if (response.status === 409) return { ok: false, reason: "conflict" }
    if (!response.ok) throw new CalendarApiError(response.status, await errorDetail(response))
    if (response.status === 204) return { ok: true, value: null }
    const parsed = CalendarEventSchema.safeParse(await response.json().catch(() => null))
    if (!parsed.success) throw new CalendarApiError(response.status, "unexpected event shape")
    return { ok: true, value: parsed.data }
}

function asEvent(result: CalendarResult<CalendarEvent | null>): CalendarResult<CalendarEvent> {
    if (!result.ok) return result
    return result.value ? { ok: true, value: result.value } : { ok: false, reason: "not_found" }
}

export interface EventWriteOptions {
    /** "all" emails every guest (invites, updates, cancellations). */
    sendUpdates?: "all" | "externalOnly" | "none"
    /** Needed to create a Google Meet link with `conferenceData`. */
    withConference?: boolean
}

function writeQuery(options: EventWriteOptions): string {
    const query = new URLSearchParams({ sendUpdates: options.sendUpdates ?? "none" })
    if (options.withConference) query.set("conferenceDataVersion", "1")
    return query.toString()
}

const LIST_PAGE_LIMIT = 10

/**
 * Events overlapping [timeMin, timeMax), recurring ones expanded. `fields` trims the response
 * (PRD §8), e.g. "id,status,start,end,transparency".
 */
export async function listEvents(
    uid: number,
    options: { timeMin: string; timeMax: string; fields?: string },
): Promise<CalendarResult<CalendarEvent[]>> {
    const events: CalendarEvent[] = []
    let pageToken: string | undefined
    for (let page = 0; page < LIST_PAGE_LIMIT; page++) {
        const query = new URLSearchParams({
            timeMin: options.timeMin,
            timeMax: options.timeMax,
            singleEvents: "true",
            maxResults: "2500",
        })
        if (options.fields) query.set("fields", `items(${options.fields}),nextPageToken`)
        if (pageToken) query.set("pageToken", pageToken)

        const call = await calendarFetch(uid, `${EVENTS}?${query.toString()}`)
        if (!call.ok) return call
        if (!call.response.ok) throw new CalendarApiError(call.response.status, await errorDetail(call.response))
        const body = z
            .object({ items: z.array(z.unknown()).optional(), nextPageToken: z.string().optional() })
            .parse(await call.response.json())
        for (const item of body.items ?? []) {
            const event = CalendarEventSchema.safeParse(item)
            if (event.success) events.push(event.data)
        }
        pageToken = body.nextPageToken
        if (!pageToken) break
    }
    return { ok: true, value: events }
}

/** An event by id, including cancelled (deleted) ones, which Google keeps for a while. */
export async function getEvent(uid: number, eventId: string): Promise<CalendarResult<CalendarEvent>> {
    return asEvent(await eventCall(uid, `${EVENTS}/${encodeURIComponent(eventId)}`))
}

/** Creates an event. With a client-chosen `id`, an id already used (even by a deleted event) gives `conflict`. */
export async function insertEvent(uid: number, body: Record<string, unknown>, options: EventWriteOptions = {}): Promise<CalendarResult<CalendarEvent>> {
    return asEvent(await eventCall(uid, `${EVENTS}?${writeQuery(options)}`, { method: "POST", body: JSON.stringify(body) }))
}

/** Changes only the fields given. Arrays such as `attendees` are replaced whole. */
export async function patchEvent(
    uid: number,
    eventId: string,
    body: Record<string, unknown>,
    options: EventWriteOptions = {},
): Promise<CalendarResult<CalendarEvent>> {
    return asEvent(
        await eventCall(uid, `${EVENTS}/${encodeURIComponent(eventId)}?${writeQuery(options)}`, { method: "PATCH", body: JSON.stringify(body) }),
    )
}

/** Deletes an event. Already gone counts as done. */
export async function deleteEvent(uid: number, eventId: string, options: EventWriteOptions = {}): Promise<CalendarResult<null>> {
    const result = await eventCall(uid, `${EVENTS}/${encodeURIComponent(eventId)}?${writeQuery(options)}`, { method: "DELETE" })
    if (!result.ok) return result.reason === "not_found" ? { ok: true, value: null } : result
    return { ok: true, value: null }
}
