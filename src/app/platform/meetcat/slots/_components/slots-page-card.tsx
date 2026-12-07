"use client"

import { format, parseISO } from "date-fns"
import { Link2, MoreVertical, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import { HapticLink } from "../../_components/haptic-link"
import type { SlotsSummary } from "../../types"
import { capacityLabel, durationLabel, formatIstDay, formatIstTime } from "../../utils"
import { slotsPaths } from "./slots-title"
import { StatusBadge } from "./status-badge"

interface SlotsPageCardProps {
    item: SlotsSummary
    /** Closed, or its last date has passed: shown quieter. */
    ended: boolean
    onCopyLink: (item: SlotsSummary) => void
}

function dateRange(item: SlotsSummary): string {
    const start = parseISO(item.startDate)
    const end = parseISO(item.endDate)
    return item.startDate === item.endDate ? format(start, "d MMM") : `${format(start, "d MMM")} to ${format(end, "d MMM")}`
}

/** One of the owner's Slots pages. The card opens the manage page; ⋮ copies the link or edits. */
export function SlotsPageCard({ item, ended, onCopyLink }: SlotsPageCardProps) {
    const paths = slotsPaths(item)
    const start = parseISO(item.startDate)

    return (
        <div className="relative h-full">
            <HapticLink
                href={paths.manage}
                className={cn(
                    "flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-lg outline-none",
                    "transition-[border-color,transform] duration-200 hover:border-primary motion-safe:hover:-translate-y-0.5",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    ended && "opacity-75 shadow-none",
                )}
            >
                <div className="flex items-start gap-4 pr-8">
                    <div
                        aria-hidden
                        className={cn(
                            "flex size-14 shrink-0 flex-col items-center justify-center rounded-lg border",
                            ended ? "border-border bg-muted text-muted-foreground" : "border-primary/30 bg-primary/10 text-primary",
                        )}
                    >
                        <span className="text-[0.65rem] font-semibold tracking-wider uppercase">{format(start, "MMM")}</span>
                        <span className="text-xl leading-none font-bold">{format(start, "d")}</span>
                    </div>
                    <div className="min-w-0 pt-1 text-sm">
                        <p className="truncate font-medium">{dateRange(item)}</p>
                        <p className="text-muted-foreground">
                            {durationLabel(item.durationMin)} · {capacityLabel(item.capacity)}
                        </p>
                    </div>
                </div>

                <p className="line-clamp-2 min-h-12 text-lg leading-6 font-semibold">{item.title}</p>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">
                        {item.upcomingBookings === 0
                            ? "No upcoming bookings"
                            : `${item.upcomingBookings} upcoming${item.nextBookingAt ? ` · next ${formatIstDay(item.nextBookingAt, "d MMM")}, ${formatIstTime(item.nextBookingAt)}` : ""}`}
                    </span>
                    <StatusBadge status={item.status} />
                </div>
            </HapticLink>

            {/* Outside the link: a button inside a link is invalid and would open the page too. */}
            <DropdownMenu onOpenChange={(open) => open && void haptic.tap()}>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label={`More for ${item.title}`}>
                        <MoreVertical className="size-4" aria-hidden />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onCopyLink(item)}>
                        <Link2 className="size-4" aria-hidden />
                        Copy booking link
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <HapticLink href={paths.edit}>
                            <Pencil className="size-4" aria-hidden />
                            Edit
                        </HapticLink>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    )
}
