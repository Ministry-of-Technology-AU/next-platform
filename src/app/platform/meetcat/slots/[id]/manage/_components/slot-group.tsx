"use client"

import { formatDistanceToNow, parseISO } from "date-fns"
import { ChevronDown, Crown, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import type { AnswerValue, Booking, CustomField, SlotOverride } from "../../../../types"
import { displayName, formatIstTime } from "../../../../utils"

function answerText(value: AnswerValue | undefined): string {
    if (value === undefined || value === "") return "No answer"
    if (typeof value === "boolean") return value ? "Yes" : "No"
    if (Array.isArray(value)) return value.length ? value.join(", ") : "No answer"
    return value
}

function BookingRow({ booking, fields, canCancel, onCancel }: { booking: Booking; fields: readonly CustomField[]; canCancel: boolean; onCancel: (b: Booking) => void }) {
    const name = booking.bookerName || displayName(booking.bookerEmail)
    const cancelled = booking.status === "cancelled"
    const bookedAt = booking.createdAt ? formatDistanceToNow(parseISO(booking.createdAt), { addSuffix: true }) : null
    // Answers to questions that were removed later still show, under their id.
    const known = new Set(fields.map((f) => f.id))
    const extra = Object.keys(booking.answers).filter((id) => !known.has(id))

    return (
        <Collapsible onOpenChange={() => void haptic.tap()} className="rounded-lg border border-border">
            <CollapsibleTrigger className="group flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                <span className="min-w-0 flex-1">
                    <span className={cn("block truncate font-medium", cancelled && "text-muted-foreground line-through")}>{name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{booking.bookerEmail}</span>
                </span>
                {/* Wide screens only: on phones these move into the expanded view. */}
                {bookedAt && (
                    <span suppressHydrationWarning className="hidden shrink-0 text-xs text-muted-foreground md:inline">
                        Booked {bookedAt}
                    </span>
                )}
                {cancelled && (
                    <span className="hidden shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground md:inline">
                        Cancelled{booking.cancelledBy ? ` by ${booking.cancelledBy === "owner" ? "you" : "them"}` : ""}
                    </span>
                )}
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                <span className="sr-only">Show answers</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-3 border-t border-border px-3 py-3 text-sm">
                <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(8rem,auto)_1fr]">
                    {fields.map((field) => (
                        <div key={field.id} className="contents">
                            <dt className="text-muted-foreground">
                                {field.label}
                                {field.hidden && " (hidden)"}
                            </dt>
                            <dd className="break-words whitespace-pre-line">{answerText(booking.answers[field.id])}</dd>
                        </div>
                    ))}
                    {extra.map((id) => (
                        <div key={id} className="contents">
                            <dt className="text-muted-foreground">Removed question</dt>
                            <dd className="break-words">{answerText(booking.answers[id])}</dd>
                        </div>
                    ))}
                    {bookedAt && (
                        <div className="contents md:hidden">
                            <dt className="text-muted-foreground">Booked</dt>
                            <dd suppressHydrationWarning>{bookedAt}</dd>
                        </div>
                    )}
                    {cancelled && (
                        <div className="contents md:hidden">
                            <dt className="text-muted-foreground">Status</dt>
                            <dd>Cancelled{booking.cancelledBy ? ` by ${booking.cancelledBy === "owner" ? "you" : "them"}` : ""}</dd>
                        </div>
                    )}
                </dl>
                {fields.length === 0 && extra.length === 0 && <p className="text-muted-foreground">This page asks no questions.</p>}
                {canCancel && !cancelled && (
                    <Button
                        variant="outline"
                        size="sm"
                        className="self-start"
                        onClick={() => {
                            void haptic.warn()
                            onCancel(booking)
                        }}
                    >
                        Cancel this booking
                    </Button>
                )}
            </CollapsibleContent>
        </Collapsible>
    )
}

interface SlotGroupProps {
    start: string
    end: string
    bookings: readonly Booking[]
    capacity: number
    override: SlotOverride | undefined
    fields: readonly CustomField[]
    /** Upcoming slots only: past bookings can't be cancelled. */
    canCancel: boolean
    onCancel: (booking: Booking) => void
}

/** One slot on the manage page: its time, how full it is, and who booked. Group slots fold their attendees away. */
export function SlotGroup({ start, end, bookings, capacity, override, fields, canCancel, onCancel }: SlotGroupProps) {
    const confirmed = bookings.filter((b) => b.status === "confirmed").length
    const group = capacity > 1
    const rows = (
        <ul className="flex flex-col gap-2">
            {bookings.map((booking) => (
                <li key={booking.uid}>
                    <BookingRow booking={booking} fields={fields} canCancel={canCancel} onCancel={onCancel} />
                </li>
            ))}
        </ul>
    )

    const header = (
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-semibold">
                {formatIstTime(start)} to {formatIstTime(end)}
            </span>
            {group && (
                <span className="text-sm text-muted-foreground">
                    {confirmed} of {capacity} booked
                </span>
            )}
            {override?.leaderEmail && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Crown className="size-3" aria-hidden />
                    Led by {displayName(override.leaderEmail)}
                </span>
            )}
            {override?.venue && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="size-3" aria-hidden />
                    {override.venue}
                </span>
            )}
        </span>
    )

    if (!group) {
        return (
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:p-4">
                {header}
                {rows}
            </div>
        )
    }

    return (
        <Collapsible onOpenChange={() => void haptic.tap()} className="rounded-xl border border-border bg-card">
            <CollapsibleTrigger className="group flex min-h-12 w-full items-center gap-3 p-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4">
                {header}
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                <span className="sr-only">Show who booked</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="px-3 pb-3 sm:px-4 sm:pb-4">{rows}</CollapsibleContent>
        </Collapsible>
    )
}
