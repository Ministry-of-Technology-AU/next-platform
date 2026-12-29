"use client"

import { useEffect, useRef } from "react"

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
}

/**
 * A single-key shortcut ("n" for new), the kind that collides with nothing in the browser
 * (`frontend.md` §8). Ignored while typing, with a modifier held, or while a dialog is open.
 */
export function useBareKey(key: string, handler: () => void, enabled = true): void {
    const handlerRef = useRef(handler)
    handlerRef.current = handler

    useEffect(() => {
        if (!enabled) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key.toLowerCase() !== key || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
            if (isTyping(event.target) || document.querySelector("[role='dialog'], [role='alertdialog'], [role='menu']")) return
            event.preventDefault()
            handlerRef.current()
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [enabled, key])
}
