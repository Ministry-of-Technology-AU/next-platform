"use client"

import { useEffect } from "react"
import { toast } from "sonner"
import { haptic } from "@/lib/haptics"

/**
 * The Google Calendar connect flow, as the browser sees it. Owned by the profile page's
 * Connected accounts card; other tools that send people to connect (MeetCat Slots) import it.
 */

/** Starts the connect flow. A full navigation (a plain `<a>`), since it redirects to Google. */
export function calendarConnectUrl(returnTo: string): string {
    return `/api/platform/integrations/google-calendar/connect?${new URLSearchParams({ returnTo }).toString()}`
}

/** What `?calendar=` on the way back from Google means, in words. */
const OUTCOMES: Record<string, { kind: "success" | "info" | "error"; message: string }> = {
    connected: { kind: "success", message: "Google Calendar connected." },
    denied: { kind: "info", message: "Calendar not connected. The Google screen was closed or declined." },
    wrong_account: { kind: "error", message: "Pick your own Ashoka Google account on Google's screen. A different account was chosen." },
    missing_scope: { kind: "error", message: "Tick the calendar permission on Google's screen to connect." },
    busy: { kind: "error", message: "Too many tries in a row. Wait a minute and try again." },
    expired: { kind: "error", message: "The connection timed out or was started in another tab. Press Connect again." },
    not_configured: { kind: "error", message: "Calendar connections aren't set up on this server yet. Tell the Tech Ministry." },
    failed: { kind: "error", message: "Couldn't connect your calendar. Try again in a minute." },
}

/** On the page Google sends people back to: says what happened once, then tidies the URL. */
export function useCalendarOutcomeToast(): void {
    useEffect(() => {
        const url = new URL(window.location.href)
        const outcome = OUTCOMES[url.searchParams.get("calendar") ?? ""]
        if (!outcome) return
        // Only sent outside production: the exact reason, for whoever is debugging.
        const detail = url.searchParams.get("calendarDetail") ?? undefined
        if (outcome.kind === "success") {
            void haptic.confirm()
            toast.success(outcome.message)
        } else if (outcome.kind === "info") {
            toast.info(outcome.message, { description: detail })
        } else {
            void haptic.error()
            toast.error(outcome.message, { description: detail, duration: detail ? 15_000 : undefined })
        }
        url.searchParams.delete("calendar")
        url.searchParams.delete("calendarDetail")
        window.history.replaceState(null, "", url.toString())
    }, [])
}
