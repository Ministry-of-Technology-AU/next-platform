"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Download, ExternalLink, Link2, Loader2, MoreVertical, Pause, Pencil, Play, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { haptic } from "@/lib/haptics"
import { copyLink } from "../../../../_components/copy-link"
import { HapticLink } from "../../../../_components/haptic-link"
import { MeetCatMessage } from "../../../../_components/meetcat-message"
import { useBareKey } from "../../../../_components/use-bare-key"
import type { Booking, CustomField, MeetCatStatus, SlotOverride } from "../../../../types"
import { capacityLabel, durationLabel, formatDayKey, slotsByDay } from "../../../../utils"
import { slotsPaths } from "../../../_components/slots-title"
import { StatusBadge } from "../../../_components/status-badge"
import { SlotGroup } from "./slot-group"

export interface ManagePageData {
    uid: string
    slug: string | null
    title: string
    status: MeetCatStatus
    startDate: string
    endDate: string
    durationMin: number
    capacity: number
    slotOverrides: Record<string, SlotOverride>
    /** Every question, hidden ones included: the owner sees all answers. */
    fields: CustomField[]
}

type View = "upcoming" | "past" | "cancelled"

type Pending = { kind: "cancel"; booking: Booking } | { kind: "close" }

interface Slot {
    start: string
    end: string
    bookings: Booking[]
}

function toSlots(bookings: readonly Booking[]): Slot[] {
    const byStart = new Map<string, Slot>()
    for (const booking of bookings) {
        const slot = byStart.get(booking.start)
        if (slot) slot.bookings.push(booking)
        else byStart.set(booking.start, { start: booking.start, end: booking.end, bookings: [booking] })
    }
    return [...byStart.values()]
}

/** Screen 7: who booked what, grouped by day and slot, with the page's controls. */
export function ManageView({ page: initialPage, bookings: initialBookings, now }: { page: ManagePageData; bookings: Booking[]; now: number }) {
    const router = useRouter()
    const [page, setPage] = useState(initialPage)
    const [bookings, setBookings] = useState(initialBookings)
    const [view, setView] = useState<View>("upcoming")
    const [pending, setPending] = useState<Pending | null>(null)
    const [busy, setBusy] = useState(false)

    const paths = slotsPaths(page)
    const doCopy = () => void copyLink(paths.book)
    useBareKey("c", doCopy)
    useBareKey("e", () => router.push(paths.edit))

    const groups = useMemo(() => {
        const upcoming = bookings.filter((b) => b.status === "confirmed" && Date.parse(b.end) > now)
        const past = bookings.filter((b) => b.status === "confirmed" && Date.parse(b.end) <= now)
        const cancelled = bookings.filter((b) => b.status === "cancelled")
        return { upcoming, past, cancelled }
    }, [bookings, now])

    // ── Actions ─────────────────────────────────────────────────────────────
    const setStatus = async (status: MeetCatStatus) => {
        const before = page.status
        void haptic.press()
        setPage((p) => ({ ...p, status }))
        try {
            const response = await fetch(`/api/platform/meetcat/slots/${page.uid}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            void haptic.confirm()
            toast.success(status === "paused" ? "Paused. Nobody can book until you resume." : "Taking bookings again")
            router.refresh()
        } catch (error) {
            platform.error("Slots manage: status change failed", error)
            setPage((p) => ({ ...p, status: before }))
            void haptic.error()
            toast.error("Couldn't change that. Try again in a minute.")
        }
    }

    const cancelBooking = async (booking: Booking) => {
        const before = bookings
        setBookings((list) => list.map((b) => (b.uid === booking.uid ? { ...b, status: "cancelled", cancelledBy: "owner" } : b)))
        const response = await fetch(`/api/platform/meetcat/slots/${page.uid}/bookings/${booking.uid}`, { method: "DELETE" }).catch(() => null)
        if (!response?.ok) {
            setBookings(before)
            const result = (await response?.json().catch(() => null)) as { error?: string } | null
            throw new Error(result?.error ?? "Couldn't cancel the booking. Try again in a minute.")
        }
        toast.success("Booking cancelled", { description: `${booking.bookerName || booking.bookerEmail} gets Google's cancellation email.` })
    }

    const closePage = async () => {
        const response = await fetch(`/api/platform/meetcat/slots/${page.uid}`, { method: "DELETE" }).catch(() => null)
        const result = (await response?.json().catch(() => null)) as { data?: { cancelled?: number }; error?: string } | null
        if (!response?.ok) throw new Error(result?.error ?? "Couldn't close the page. Try again in a minute.")
        const cancelled = result?.data?.cancelled ?? 0
        setPage((p) => ({ ...p, status: "closed" }))
        setBookings((list) => list.map((b) => (b.status === "confirmed" && Date.parse(b.start) > Date.now() ? { ...b, status: "cancelled", cancelledBy: "owner" } : b)))
        toast.success("Page closed", { description: cancelled ? `${cancelled} upcoming booking${cancelled === 1 ? " was" : "s were"} cancelled.` : undefined })
    }

    const confirmPending = async () => {
        if (!pending) return
        void haptic.press()
        setBusy(true)
        try {
            if (pending.kind === "cancel") await cancelBooking(pending.booking)
            else await closePage()
            void haptic.confirm()
            setPending(null)
            router.refresh()
        } catch (error) {
            void haptic.error()
            toast.error(error instanceof Error ? error.message : "Something went wrong. Try again in a minute.")
        } finally {
            setBusy(false)
        }
    }

    // ── Render ──────────────────────────────────────────────────────────────
    const list = (items: Booking[], kind: View) => {
        if (items.length === 0) {
            if (kind === "upcoming") {
                return (
                    <MeetCatMessage
                        title="No upcoming bookings"
                        body={page.status === "active" ? "Share the link and bookings show up here as people make them." : "Nobody can book while the page is paused or closed."}
                        action={
                            page.status === "active" ? (
                                <Button onClick={doCopy}>
                                    <Link2 className="size-4" aria-hidden />
                                    Copy link
                                </Button>
                            ) : undefined
                        }
                    />
                )
            }
            return <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">{kind === "past" ? "Bookings move here once their time is over." : "Nobody has cancelled."}</p>
        }

        const days = slotsByDay(toSlots(items))
        // The most recent first for history, the soonest first for what's coming.
        if (kind !== "upcoming") days.reverse()
        return (
            <div className="flex flex-col gap-6">
                {days.map(({ day, slots }) => (
                    <section key={day} aria-label={formatDayKey(day, "EEEE d MMMM")} className="flex flex-col gap-3">
                        <h3 className="!text-left !text-base font-semibold">{formatDayKey(day, "EEEE d MMMM")}</h3>
                        {(kind === "upcoming" ? slots : [...slots].reverse()).map((slot) => (
                            <SlotGroup
                                key={slot.start}
                                start={slot.start}
                                end={slot.end}
                                bookings={slot.bookings}
                                capacity={page.slotOverrides[slot.start]?.capacity ?? page.capacity}
                                override={page.slotOverrides[slot.start]}
                                fields={page.fields}
                                canCancel={kind === "upcoming"}
                                onCancel={(booking) => setPending({ kind: "cancel", booking })}
                            />
                        ))}
                    </section>
                ))}
            </div>
        )
    }

    const exportHref = (all: boolean) => `/api/platform/meetcat/slots/${page.uid}/export${all ? "?status=all" : ""}`

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                    {/* A div, not a p: Badge renders a div. */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <h2 className="!text-left !text-2xl font-bold break-words">{page.title}</h2>
                        <StatusBadge status={page.status} />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {formatDayKey(page.startDate, "d MMM")} to {formatDayKey(page.endDate, "d MMM")} · {durationLabel(page.durationMin)} · {capacityLabel(page.capacity)}
                    </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button className="flex-1 sm:flex-none" onClick={doCopy} aria-keyshortcuts="c">
                                <Link2 className="size-4" aria-hidden />
                                Copy link
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            Copy the booking link <kbd className="ml-2 rounded border px-1 text-[0.7rem]">C</kbd>
                        </TooltipContent>
                    </Tooltip>
                    <DropdownMenu onOpenChange={(open) => open && void haptic.tap()}>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="icon" aria-label="More actions">
                                        <MoreVertical className="size-4" aria-hidden />
                                    </Button>
                                </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>Edit, export, pause or close</TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem asChild>
                                <HapticLink href={paths.edit}>
                                    <Pencil className="size-4" aria-hidden />
                                    Edit
                                    <kbd className="ml-auto text-xs text-muted-foreground">E</kbd>
                                </HapticLink>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                                <HapticLink href={paths.book}>
                                    <ExternalLink className="size-4" aria-hidden />
                                    Open the booking page
                                </HapticLink>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                                {/* A download, not a page: a plain link. */}
                                <a href={exportHref(false)} download onClick={() => void haptic.tap()}>
                                    <Download className="size-4" aria-hidden />
                                    Export bookings (CSV)
                                </a>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                                <a href={exportHref(true)} download onClick={() => void haptic.tap()}>
                                    <Download className="size-4" aria-hidden />
                                    Export with cancelled
                                </a>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {page.status === "active" && (
                                <DropdownMenuItem onSelect={() => void setStatus("paused")}>
                                    <Pause className="size-4" aria-hidden />
                                    Pause bookings
                                </DropdownMenuItem>
                            )}
                            {page.status !== "active" && (
                                <DropdownMenuItem onSelect={() => void setStatus("active")}>
                                    <Play className="size-4" aria-hidden />
                                    {page.status === "paused" ? "Resume bookings" : "Reopen the page"}
                                </DropdownMenuItem>
                            )}
                            {page.status !== "closed" && (
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => {
                                        void haptic.warn()
                                        setPending({ kind: "close" })
                                    }}
                                >
                                    <XCircle className="size-4" aria-hidden />
                                    Close the page
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {page.status === "paused" && (
                <p className="rounded-xl border border-border bg-muted/50 p-4 text-sm">
                    Paused. The link still opens, but nobody can book until you resume. Bookings already made stay.
                </p>
            )}
            {page.status === "closed" && (
                <p className="rounded-xl border border-border bg-muted/50 p-4 text-sm">Closed. Nobody can book, and the upcoming bookings were cancelled.</p>
            )}

            <Tabs
                value={view}
                onValueChange={(value) => {
                    if (value !== "upcoming" && value !== "past" && value !== "cancelled") return
                    void haptic.select()
                    setView(value)
                }}
                className="gap-4"
            >
                <TabsList className="h-11 w-full sm:w-fit">
                    <TabsTrigger value="upcoming" className="sm:px-4">
                        Upcoming {groups.upcoming.length > 0 && <span className="text-muted-foreground">{groups.upcoming.length}</span>}
                    </TabsTrigger>
                    <TabsTrigger value="past" className="sm:px-4">
                        Past {groups.past.length > 0 && <span className="text-muted-foreground">{groups.past.length}</span>}
                    </TabsTrigger>
                    <TabsTrigger value="cancelled" className="sm:px-4">
                        Cancelled {groups.cancelled.length > 0 && <span className="text-muted-foreground">{groups.cancelled.length}</span>}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="upcoming">{list(groups.upcoming, "upcoming")}</TabsContent>
                <TabsContent value="past">{list(groups.past, "past")}</TabsContent>
                <TabsContent value="cancelled">{list(groups.cancelled, "cancelled")}</TabsContent>
            </Tabs>

            <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{pending?.kind === "close" ? `Close “${page.title}”?` : "Cancel this booking?"}</DialogTitle>
                        <DialogDescription>
                            {pending?.kind === "close"
                                ? groups.upcoming.length > 0
                                    ? `Nobody can book any more, and ${groups.upcoming.length} upcoming booking${groups.upcoming.length === 1 ? " is" : "s are"} cancelled. Google emails each of them. You can reopen the page, but cancelled bookings stay cancelled.`
                                    : "Nobody can book any more. You can reopen it later."
                                : pending?.kind === "cancel"
                                    ? `${pending.booking.bookerName || pending.booking.bookerEmail} comes off the calendar invite and gets Google's cancellation email. The slot frees up. This can't be undone.`
                                    : ""}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline" disabled={busy} onClick={() => void haptic.tap()}>
                                {pending?.kind === "close" ? "Keep it open" : "Keep it"}
                            </Button>
                        </DialogClose>
                        <Button variant="destructive" disabled={busy} onClick={() => void confirmPending()}>
                            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                            {pending?.kind === "close" ? "Close the page" : "Cancel booking"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
