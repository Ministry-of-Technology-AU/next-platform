"use client"

import { useCallback, useEffect, useRef } from "react"

const SAVE_DELAY_MS = 400

/**
 * Keeps a wizard's unfinished input in localStorage so a refresh doesn't wipe it.
 * Pass `key: null` to turn it off (for example when editing an existing record).
 * `parse` validates what was stored; anything it rejects is ignored.
 */
export function useLocalDraft<T>(
    key: string | null,
    value: T,
    parse: (raw: unknown) => T | null,
    restore: (draft: T) => void,
): { clear: () => void } {
    const restoredRef = useRef(false)
    const parseRef = useRef(parse)
    const restoreRef = useRef(restore)
    parseRef.current = parse
    restoreRef.current = restore

    // Restore once, after mount (localStorage is browser-only).
    useEffect(() => {
        if (!key || restoredRef.current) return
        restoredRef.current = true
        try {
            const raw = window.localStorage.getItem(key)
            if (!raw) return
            const draft = parseRef.current(JSON.parse(raw))
            if (draft) restoreRef.current(draft)
        } catch {
            // Private mode or corrupt JSON: start empty.
        }
    }, [key])

    useEffect(() => {
        if (!key || !restoredRef.current) return
        const timer = window.setTimeout(() => {
            try {
                window.localStorage.setItem(key, JSON.stringify(value))
            } catch {
                // Storage full or blocked: the draft just isn't kept.
            }
        }, SAVE_DELAY_MS)
        return () => window.clearTimeout(timer)
    }, [key, value])

    const clear = useCallback(() => {
        if (!key) return
        try {
            window.localStorage.removeItem(key)
        } catch {
            // Nothing to clear.
        }
    }, [key])

    return { clear }
}
