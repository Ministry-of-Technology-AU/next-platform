"use client"

import { useCallback, useEffect, useState } from "react"
import { CalendarDays, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { haptic } from "@/lib/haptics"
import type { CalendarConnectionStatus } from "@/lib/google/user-calendar"
import { calendarConnectUrl, useCalendarOutcomeToast } from "./calendar-connect"

const CONNECT_URL = calendarConnectUrl("/platform/profile")

type Load = { phase: "loading" } | { phase: "ready"; status: CalendarConnectionStatus } | { phase: "error" }

/**
 * Connected accounts on the profile page. Today: Google Calendar, connected once and used by
 * any tool that needs it (MeetCat Slots first). The token never reaches the browser.
 */
export function ConnectedAccounts() {
    const [load, setLoad] = useState<Load>({ phase: "loading" })
    const [confirming, setConfirming] = useState(false)
    const [busy, setBusy] = useState(false)

    const refresh = useCallback(async () => {
        try {
            const response = await fetch("/api/platform/integrations/google-calendar", { cache: "no-store" })
            const result = (await response.json().catch(() => null)) as { data?: CalendarConnectionStatus } | null
            setLoad(response.ok && result?.data ? { phase: "ready", status: result.data } : { phase: "error" })
        } catch {
            setLoad({ phase: "error" })
        }
    }, [])

    useCalendarOutcomeToast()
    useEffect(() => {
        void refresh()
    }, [refresh])

    const disconnect = async () => {
        void haptic.press()
        setBusy(true)
        try {
            const response = await fetch("/api/platform/integrations/google-calendar", { method: "DELETE" })
            if (!response.ok) {
                void haptic.error()
                toast.error("Couldn't disconnect your calendar. Try again in a minute.")
                return
            }
            void haptic.confirm()
            toast.success("Google Calendar disconnected.")
            setConfirming(false)
            await refresh()
        } finally {
            setBusy(false)
        }
    }

    const status = load.phase === "ready" ? load.status : null

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <CalendarDays className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                        {/* A div, not a p: Badge renders a div. */}
                        <div className="flex flex-wrap items-center gap-2 font-semibold">
                            Google Calendar
                            {status?.state === "connected" && <Badge variant="outline">Connected</Badge>}
                            {status?.state === "revoked" && <Badge className="bg-secondary text-secondary-foreground">Reconnect needed</Badge>}
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {load.phase === "loading"
                                ? "Checking…"
                                : load.phase === "error"
                                    ? "Couldn't check right now. Reload the page in a minute."
                                    : status?.state === "connected"
                                        ? `${status.email ?? ""} · Used by MeetCat Slots`
                                        : status?.state === "revoked"
                                            ? "Google stopped accepting the connection, often after a password change. Connect again to keep bookings working."
                                            : "Lets MeetCat Slots read when you're busy and add bookings to your calendar."}
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 gap-2">
                    {load.phase === "loading" && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Loading" />}
                    {status && status.state !== "connected" && (
                        <Button asChild>
                            {/* A full navigation, not a client link: it redirects to Google. */}
                            <a href={CONNECT_URL} onClick={() => void haptic.press()}>
                                {status.state === "revoked" ? "Reconnect" : "Connect"}
                            </a>
                        </Button>
                    )}
                    {status && status.state !== "none" && (
                        <Button
                            variant="outline"
                            onClick={() => {
                                void haptic.warn()
                                setConfirming(true)
                            }}
                        >
                            Disconnect
                        </Button>
                    )}
                </div>
            </div>

            <Dialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Disconnect Google Calendar?</DialogTitle>
                        <DialogDescription>
                            Your Slots pages stop taking bookings until you connect again. Events already in your calendar stay where they are.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline" disabled={busy} onClick={() => void haptic.tap()}>
                                Keep it connected
                            </Button>
                        </DialogClose>
                        <Button variant="destructive" disabled={busy} onClick={() => void disconnect()}>
                            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                            Disconnect
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
