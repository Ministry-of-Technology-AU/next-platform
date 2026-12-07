"use client"

import Image from "next/image"
import { motion, useReducedMotion } from "motion/react"
import { CheckCircle2, MapPin, Video } from "lucide-react"
import { Button } from "@/components/ui/button"
import { haptic } from "@/lib/haptics"
import { HapticLink } from "../../../_components/haptic-link"
import type { Booking } from "../../../types"
import { formatIstDay, formatIstTime } from "../../../utils"
import { SLOTS_HOME } from "../../_components/slots-title"

/** The label `availableSlots` gives a Meet venue. */
const MEET_LABEL = "Google Meet"

interface BookingConfirmationProps {
    booking: Booking
    venue: string | null
    email: string
    /** False once the booker holds as many bookings as the page allows. */
    canBookMore: boolean
    onBookAnother: () => void
    onCancel: () => void
}

/**
 * Screen 8's confirmation, in the card's right column. It replaces the picker: the cat, the
 * time, the venue and where the invite went. Green is kept for this moment only (PRD §4).
 */
export function BookingConfirmation({ booking, venue, email, canBookMore, onBookAnother, onCancel }: BookingConfirmationProps) {
    const reduceMotion = useReducedMotion()
    return (
        <motion.div
            role="status"
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-full flex-col items-center justify-center gap-4 py-4 text-center"
        >
            <Image src="/mascot.png" alt="" width={160} height={160} className="h-auto w-28" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-600/10 px-3 py-1 text-sm font-medium text-green-700 dark:text-green-400">
                <CheckCircle2 className="size-4" aria-hidden />
                You&apos;re booked
            </span>
            <p className="text-xl font-semibold">
                {formatIstDay(booking.start, "EEEE d MMMM")}
                <span className="block text-base font-normal text-muted-foreground">
                    {formatIstTime(booking.start)} to {formatIstTime(booking.end)}
                </span>
            </p>
            {venue && (
                <p className="inline-flex items-center gap-1.5 text-sm">
                    {venue === MEET_LABEL ? <Video className="size-4" aria-hidden /> : <MapPin className="size-4" aria-hidden />}
                    {venue === MEET_LABEL ? "Google Meet. The link is in the invite." : venue}
                </p>
            )}
            <p className="text-sm text-muted-foreground">
                Invite sent to <span className="font-medium break-all text-foreground">{email}</span>
            </p>
            <div className="flex flex-wrap justify-center gap-2">
                {canBookMore && (
                    <Button
                        variant="outline"
                        onClick={() => {
                            void haptic.tap()
                            onBookAnother()
                        }}
                    >
                        Book another time
                    </Button>
                )}
                <Button asChild variant="ghost">
                    <HapticLink href={SLOTS_HOME}>See all my bookings</HapticLink>
                </Button>
            </div>
            <button
                type="button"
                className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
                onClick={() => {
                    void haptic.warn()
                    onCancel()
                }}
            >
                Cancel booking
            </button>
        </motion.div>
    )
}
