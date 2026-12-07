"use client"

import { useEffect, useRef, type KeyboardEvent } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import { IconButton } from "../../../_components/icon-button"
import { formatDayKey } from "../../../utils"

export interface StripDay {
    /** "YYYY-MM-DD", IST. */
    key: string
    /** Free slots that day. */
    count: number
}

interface DayStripProps {
    days: readonly StripDay[]
    value: string | null
    onChange: (key: string) => void
    label?: string
}

/**
 * Screen 8's day strip: only days with free slots, scrolling sideways. Swipe on phones; arrow
 * buttons and the left and right arrow keys on desktop. The chosen day is underlined in crimson.
 */
export function DayStrip({ days, value, onChange, label = "Pick a day" }: DayStripProps) {
    const scrollRef = useRef<HTMLDivElement>(null)

    // Keep the chosen day in view. Scrolls only the strip: scrollIntoView would move the page too.
    useEffect(() => {
        const strip = scrollRef.current
        const day = value ? strip?.querySelector<HTMLElement>(`[data-day="${value}"]`) : null
        if (!strip || !day) return
        // The strip is `relative`, so it is the day's offsetParent.
        const left = day.offsetLeft
        if (left < strip.scrollLeft) strip.scrollLeft = left
        else if (left + day.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left + day.offsetWidth - strip.clientWidth
    }, [value])

    const pick = (key: string) => {
        if (key === value) return
        void haptic.select()
        onChange(key)
    }

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
        event.preventDefault()
        const index = Math.max(0, days.findIndex((d) => d.key === value))
        const next = days[Math.min(Math.max(index + (event.key === "ArrowRight" ? 1 : -1), 0), days.length - 1)]
        if (!next) return
        pick(next.key)
        scrollRef.current?.querySelector<HTMLElement>(`[data-day="${next.key}"]`)?.focus()
    }

    const scrollBy = (direction: 1 | -1) => {
        const el = scrollRef.current
        el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" })
    }

    // The month of the chosen day, or the first one shown.
    const monthKey = value ?? days[0]?.key ?? null

    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{monthKey ? formatDayKey(monthKey, "MMMM yyyy") : label}</p>
                <div className="hidden items-center gap-1 sm:flex">
                    <IconButton label="Earlier days" onClick={() => scrollBy(-1)}>
                        <ChevronLeft className="size-4" aria-hidden />
                    </IconButton>
                    <IconButton label="Later days" onClick={() => scrollBy(1)}>
                        <ChevronRight className="size-4" aria-hidden />
                    </IconButton>
                </div>
            </div>
            <div
                ref={scrollRef}
                role="radiogroup"
                aria-label={label}
                onKeyDown={onKeyDown}
                className="relative -mx-1 flex snap-x gap-2 overflow-x-auto scroll-smooth px-1 py-1 [scrollbar-width:none]"
            >
                {days.map((day) => {
                    const selected = day.key === value
                    return (
                        <button
                            key={day.key}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            data-day={day.key}
                            tabIndex={selected || (!value && day === days[0]) ? 0 : -1}
                            onClick={() => pick(day.key)}
                            className={cn(
                                "relative flex h-[4.5rem] w-16 shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-xl border outline-none transition-colors",
                                "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                selected ? "border-primary bg-primary/5 text-foreground" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                            )}
                        >
                            <span className="text-[0.7rem] font-medium tracking-wider uppercase">{formatDayKey(day.key, "eee")}</span>
                            <span className={cn("text-xl leading-none", selected ? "font-semibold" : "font-medium")}>{formatDayKey(day.key, "d")}</span>
                            {/* The crimson underline marks the chosen day (PRD §4). */}
                            <span aria-hidden className={cn("absolute bottom-1.5 h-0.5 w-5 rounded-full", selected ? "bg-primary" : "bg-transparent")} />
                            <span className="sr-only">{formatDayKey(day.key, " MMMM")}, {day.count} free</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}
