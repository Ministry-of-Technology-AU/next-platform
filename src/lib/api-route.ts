import "server-only"

import type { NextRequest, NextResponse } from "next/server"
import { withCacheControl, type CacheControlPreset } from "@/lib/cache/headers"
import { jsonError, jsonOk } from "@/lib/forms/api-helpers"

/** Response plumbing shared by route handlers: the `{ success, data | error }` envelope plus a cache header. */

export function ok<T>(data: T, cache: CacheControlPreset = "private", status = 200): NextResponse {
    return withCacheControl(jsonOk(data, status), cache)
}

/** Errors are never cached: the next try should reach the server. */
export function privateError(message: string, status: number): NextResponse {
    return withCacheControl(jsonError(message, status), "private")
}

/** The parsed JSON body, or null when it isn't JSON. */
export function readJson(request: NextRequest): Promise<unknown> {
    return request.json().catch(() => null)
}
