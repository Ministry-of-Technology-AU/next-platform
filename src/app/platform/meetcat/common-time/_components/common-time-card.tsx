"use client"

import { format, formatDistanceToNow, parseISO } from "date-fns"
import { Link2, MoreVertical, Repeat, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import { HapticLink } from "../../_components/haptic-link"
import type { CommonTimeSummary } from "../../types"
import { SLOT_LENGTH_LABELS, dayColumns, displayName, slotLengthOf } from "../../utils"

interface CommonTimeCardProps {
    item: CommonTimeSummary
    /** Its dates are over: shown quieter, in the Past section. */
    past: boolean
    onCopyLink: (item: CommonTimeSummary) => void
    onDelete: (item: CommonTimeSummary) => void
}

/** Calendar-style tile: month and day of the first date, or "Weekly" for days-of-the-week polls. */
function DateTile({ item, past }: { item: CommonTimeSummary; past: boolean }) {
    const start = item.dateMode === "dates" && item.startDate ? parseISO(item.startDate.slice(0, 10)) : null
    return (
        <div
            aria-hidden
            className={cn(
                "flex size-14 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border",
                past ? "border-border bg-muted text-muted-foreground" : "border-primary/30 bg-primary/10 text-primary",
            )}
        >
            {start ? (
                <>
                    <span className="text-[0.65rem] font-semibold tracking-wider uppercase">{format(start, "MMM")}</span>
                    <span className="text-xl leading-none font-bold">{format(start, "d")}</span>
                </>
            ) : (
                <>
                    <Repeat className="size-4" />
                    <span className="mt-1 text-[0.6rem] font-semibold tracking-wider uppercase">Weekly</span>
                </>
            )}
        </div>
    )
}

function whenOf(item: CommonTimeSummary): string {
    if (item.dateMode === "days") {
        const days = dayColumns(item.selectedDays)
        return days.length ? days.join(", ") : "No days picked"
    }
    if (!item.startDate || !item.endDate) return "No dates"
    const start = parseISO(item.startDate.slice(0, 10))
    const end = parseISO(item.endDate.slice(0, 10))
    return item.startDate.slice(0, 10) === item.endDate.slice(0, 10) ? format(start, "d MMM") : `${format(start, "d MMM")} to ${format(end, "d MMM")}`
}

/** One CommonTime in the grid. The card opens it; the ⋮ menu copies the link or deletes it. */
export function CommonTimeCard({ item, past, onCopyLink, onDelete }: CommonTimeCardProps) {
    const href = `/platform/meetcat/common-time/${item.slug ?? item.uid}`
    const extra = item.responses - item.respondents.length

    return (
        <div className="relative h-full">
            <HapticLink
                href={href}
                className={cn(
                    "flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-lg outline-none",
                    "transition-[border-color,transform] duration-200 hover:border-primary motion-safe:hover:-translate-y-0.5",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    past && "opacity-75 shadow-none",
                )}
            >
                <div className="flex items-start gap-4 pr-8">
                    <DateTile item={item} past={past} />
                    <div className="min-w-0 pt-1 text-sm">
                        <p className="truncate font-medium">{whenOf(item)}</p>
                        <p className="text-muted-foreground">{SLOT_LENGTH_LABELS[slotLengthOf(item)]}</p>
                    </div>
                </div>

                <p className="line-clamp-2 min-h-12 text-lg leading-6 font-semibold">{item.title}</p>

                <div className="mt-auto flex items-center justify-between gap-3 text-sm text-muted-foreground">
                    <div className="flex min-w-0 items-center gap-2">
                        {item.respondents.length > 0 && (
                            <div aria-hidden className="flex -space-x-2">
                                {item.respondents.map((email) => (
                                    <span
                                        key={email}
                                        title={displayName(email)}
                                        className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary ring-2 ring-card"
                                    >
                                        {displayName(email).charAt(0)}
                                    </span>
                                ))}
                                {extra > 0 && (
                                    <span className="flex size-7 items-center justify-center rounded-full bg-muted text-[0.65rem] font-semibold ring-2 ring-card">
                                        +{extra}
                                    </span>
                                )}
                            </div>
                        )}
                        <span className="truncate">
                            {item.responses === 0 ? "Nobody yet" : `${item.responses} answered`}
                        </span>
                    </div>
                    {item.createdAt && (
                        <span suppressHydrationWarning className="shrink-0 text-xs">Made {formatDistanceToNow(parseISO(item.createdAt), { addSuffix: true })}</span>
                    )}
                </div>
            </HapticLink>

            {/* Outside the link: a button inside a link is invalid and would open the poll too. */}
            <DropdownMenu onOpenChange={(open) => open && void haptic.tap()}>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label={`More for ${item.title}`}>
                        <MoreVertical className="size-4" aria-hidden />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onCopyLink(item)}>
                        <Link2 className="size-4" aria-hidden />
                        Copy link
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => {
                            void haptic.warn()
                            onDelete(item)
                        }}
                    >
                        <Trash2 className="size-4" aria-hidden />
                        Delete
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    )
}
