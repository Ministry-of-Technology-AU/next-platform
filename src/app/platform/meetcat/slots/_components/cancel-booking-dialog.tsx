"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { haptic } from "@/lib/haptics"
import { formatIstDay, formatIstTime } from "../../utils"

export interface CancelTarget {
    uid: string
    pageUid: string
    start: string
    /** Named in the question when set, e.g. on Slots home where bookings span pages. */
    pageTitle?: string
}

interface CancelBookingDialogProps {
    target: CancelTarget | null
    onClose: () => void
    onCancelled: (target: CancelTarget) => void
}

/** A booker cancelling their own booking (U15). Used on Slots home and on the booking page. */
export function CancelBookingDialog({ target, onClose, onCancelled }: CancelBookingDialogProps) {
    const [busy, setBusy] = useState(false)

    const confirmCancel = async () => {
        if (!target) return
        void haptic.press()
        setBusy(true)
        try {
            const response = await fetch(`/api/platform/meetcat/slots/${target.pageUid}/bookings/${target.uid}`, { method: "DELETE" })
            if (!response.ok) {
                const result = (await response.json().catch(() => null)) as { error?: string } | null
                void haptic.error()
                toast.error(result?.error ?? "Couldn't cancel the booking. Try again in a minute.")
                return
            }
            void haptic.confirm()
            toast.success("Booking cancelled", { description: "The host gets Google's cancellation email." })
            onCancelled(target)
        } catch (error) {
            platform.error("MeetCat Slots: cancel failed", error)
            void haptic.error()
            toast.error("Couldn't cancel the booking. Check your connection and try again.")
        } finally {
            setBusy(false)
        }
    }

    const when = target ? `${formatIstDay(target.start)} at ${formatIstTime(target.start)}` : ""
    return (
        <Dialog open={target !== null} onOpenChange={(isOpen) => !isOpen && !busy && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Cancel this booking?</DialogTitle>
                    <DialogDescription>
                        {target ? `${target.pageTitle ? `${target.pageTitle}, ` : ""}${when}. You come off the calendar invite and the slot frees up for someone else.` : ""}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline" disabled={busy} onClick={() => void haptic.tap()}>
                            Keep it
                        </Button>
                    </DialogClose>
                    <Button variant="destructive" disabled={busy} onClick={() => void confirmCancel()}>
                        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                        Cancel booking
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
