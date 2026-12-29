"use client"

import { AlertTriangle, CalendarDays } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { haptic } from "@/lib/haptics"
import { calendarConnectUrl, useCalendarOutcomeToast } from "@/app/platform/profile/_components/calendar-connect"

interface ConnectCalendarProps {
    /** The page Google sends people back to. */
    returnTo: string
    state: "none" | "revoked"
}

function ConnectButton({ returnTo, state }: ConnectCalendarProps) {
    return (
        <Button asChild>
            {/* A full navigation, not a client link: it redirects to Google. */}
            <a href={calendarConnectUrl(returnTo)} onClick={() => void haptic.press()}>
                {state === "revoked" ? "Reconnect Google Calendar" : "Connect Google Calendar"}
            </a>
        </Button>
    )
}

/** Says what happened on the way back from Google. Render once on pages that send people there. */
export function CalendarOutcome() {
    useCalendarOutcomeToast()
    return null
}

/**
 * Screen 5's "not connected" state: one card, one action, nothing competing with it.
 */
export function ConnectCalendarCard(props: ConnectCalendarProps) {
    return (
        <Card>
            <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
                <span className="flex size-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <CalendarDays className="size-7" aria-hidden />
                </span>
                <div className="flex max-w-md flex-col gap-1">
                    <p className="text-lg font-semibold">{props.state === "revoked" ? "Reconnect your Google Calendar" : "Connect your Google Calendar first"}</p>
                    <p className="text-muted-foreground">
                        Slots hides times you&apos;re already busy and puts every booking in your calendar, so it needs to see your calendar.
                        You connect once, and your profile page can disconnect it any time.
                    </p>
                </div>
                <ConnectButton {...props} />
            </CardContent>
        </Card>
    )
}

/** Pages exist but the calendar is revoked or disconnected: booking is paused until the owner connects. */
export function ReconnectBanner({ returnTo, state }: ConnectCalendarProps) {
    return (
        <Alert className="border-secondary-dark bg-secondary/15">
            <AlertTriangle aria-hidden />
            <AlertTitle>Booking is paused on all your pages</AlertTitle>
            <AlertDescription className="flex flex-col gap-3">
                <span>
                    {state === "revoked"
                        ? "Google stopped accepting the calendar connection, often after a password change. Reconnect to take bookings again."
                        : "Your Google Calendar isn't connected, so Slots can't check when you're busy. Connect it to take bookings again."}
                </span>
                <span>
                    <ConnectButton returnTo={returnTo} state={state} />
                </span>
            </AlertDescription>
        </Alert>
    )
}
