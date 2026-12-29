"use client"

import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Clock, MapPin, Users, Video } from "lucide-react"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import type { SlotsVenue } from "../../../types"
import { capacityLabel, durationLabel } from "../../../utils"

export function venueText(venue: SlotsVenue): string | null {
    if (!venue) return null
    return venue.kind === "meet" ? "Google Meet (link in the invite)" : venue.text
}

interface BookingHeaderProps {
    title: string
    host: string
    durationMin: number
    capacity: number
    venue: SlotsVenue
    description: string
}

function MetaRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
    return (
        <li className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0 text-muted-foreground [&_svg]:size-4">{icon}</span>
            <span className="min-w-0 break-words">{children}</span>
        </li>
    )
}

/**
 * Screen 8's info column: who, what, how long, where, and the description folded after 3 lines.
 * Also the top of the wizard's booking preview.
 */
export function BookingHeader({ title, host, durationMin, capacity, venue, description }: BookingHeaderProps) {
    const place = venueText(venue)
    const textRef = useRef<HTMLParagraphElement>(null)
    const [expanded, setExpanded] = useState(false)
    const [overflows, setOverflows] = useState(false)

    // Only offer "Show more" when the clamp actually hides something.
    useLayoutEffect(() => {
        const element = textRef.current
        if (!element || expanded) return
        setOverflows(element.scrollHeight > element.clientHeight + 1)
    }, [description, expanded])

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
                <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground">
                        {host.charAt(0).toUpperCase()}
                    </span>
                    {host}
                </span>
                <p className="text-2xl leading-tight font-semibold tracking-tight">{title || "Untitled Slots page"}</p>
            </div>

            <ul className="flex flex-col gap-2.5 text-sm">
                <MetaRow icon={<Clock aria-hidden />}>{durationLabel(durationMin)}</MetaRow>
                {place && <MetaRow icon={venue?.kind === "meet" ? <Video aria-hidden /> : <MapPin aria-hidden />}>{place}</MetaRow>}
                {capacity > 1 && <MetaRow icon={<Users aria-hidden />}>{capacityLabel(capacity)}</MetaRow>}
            </ul>

            {description && (
                <div className="flex flex-col items-start gap-1">
                    <p ref={textRef} className={cn("text-sm leading-relaxed whitespace-pre-line text-muted-foreground", !expanded && "line-clamp-3")}>
                        {description}
                    </p>
                    {(overflows || expanded) && (
                        <button
                            type="button"
                            aria-expanded={expanded}
                            className="text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                            onClick={() => {
                                void haptic.tap()
                                setExpanded((value) => !value)
                            }}
                        >
                            {expanded ? "Show less" : "Show more"}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}
