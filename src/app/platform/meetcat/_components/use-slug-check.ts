"use client"

import { useEffect, useState } from "react"

const DEBOUNCE_MS = 400

export type SlugCheck =
    | { state: "idle" }
    | { state: "checking" }
    | { state: "available" }
    /** `suggestion` is what will be saved instead. */
    | { state: "taken"; suggestion: string }
    | { state: "error" }

/**
 * Asks the server whether a custom link is free, 400 ms after typing stops. Pass `slug: null`
 * (empty or invalid input) to skip. `currentUid` is the record being edited, so its own link
 * counts as free. The answer is a preview: saving claims the link under a lock.
 */
export function useSlugCheck(slug: string | null, currentUid?: string): SlugCheck {
    const [check, setCheck] = useState<SlugCheck>({ state: "idle" })

    useEffect(() => {
        if (!slug) {
            setCheck({ state: "idle" })
            return
        }
        setCheck({ state: "checking" })
        const controller = new AbortController()
        const timer = window.setTimeout(async () => {
            try {
                const params = new URLSearchParams({ value: slug })
                if (currentUid) params.set("exclude", currentUid)
                const response = await fetch(`/api/platform/meetcat/slug?${params.toString()}`, { signal: controller.signal })
                const result = (await response.json().catch(() => null)) as { data?: { available?: boolean; slug?: string } } | null
                if (!response.ok || !result?.data) {
                    setCheck({ state: "error" })
                    return
                }
                setCheck(result.data.available ? { state: "available" } : { state: "taken", suggestion: result.data.slug ?? slug })
            } catch {
                // Aborted by newer typing, or offline: only the latter is worth showing.
                if (!controller.signal.aborted) setCheck({ state: "error" })
            }
        }, DEBOUNCE_MS)
        return () => {
            controller.abort()
            window.clearTimeout(timer)
        }
    }, [slug, currentUid])

    return check
}
