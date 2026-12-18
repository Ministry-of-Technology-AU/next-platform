"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

/** Older than this, the page is a cached copy rather than a fresh server render. */
const STALE_AFTER_MS = 3000

/**
 * Back and forward navigation replays Next's cached copy of a page, so a list rendered before
 * you created something won't show it. This refetches once when the page mounts from a copy
 * older than 3 seconds. A normal visit is fresh and costs nothing extra.
 */
export function FreshOnReturn({ renderedAt }: { renderedAt: number }) {
    const router = useRouter()
    useEffect(() => {
        if (Date.now() - renderedAt > STALE_AFTER_MS) router.refresh()
    }, [renderedAt, router])
    return null
}
