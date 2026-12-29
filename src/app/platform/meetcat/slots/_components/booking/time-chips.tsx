"use client"

import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import type { FreeSlot } from "../../../types"
import { PARTS_OF_DAY, formatIstTime, partOfDay } from "../../../utils"

/** Group slots show "few left" in golden yellow at this many places or fewer (PRD §4). */
const FEW_LEFT = 2

interface TimeChipsProps {
    /** One day's free slots. */
    slots: readonly FreeSlot[]
    /** The page's default capacity; above 1 shows places left. */
    capacity: number
    selected: string | null
    onSelect: (start: string) => void
    /** A chip fading out before it's removed, e.g. after a 409. */
    leaving?: string | null
}

/** Screen 8's times: chips grouped into Morning, Afternoon and Evening. */
export function TimeChips({ slots, capacity, selected, onSelect, leaving = null }: TimeChipsProps) {
    return (
        <div className="flex flex-col gap-4">
            {PARTS_OF_DAY.map((part) => {
                const inPart = slots.filter((slot) => partOfDay(slot.start) === part)
                if (inPart.length === 0) return null
                return (
                    <div key={part} role="group" aria-label={part} className="flex flex-col gap-2">
                        <p className="text-[0.7rem] font-medium tracking-wider text-muted-foreground uppercase">{part}</p>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
                            {inPart.map((slot) => {
                                const isSelected = slot.start === selected
                                const group = capacity > 1 || slot.spotsLeft > 1
                                const few = group && slot.spotsLeft <= FEW_LEFT
                                const fading = slot.start === leaving
                                return (
                                    <button
                                        key={slot.start}
                                        type="button"
                                        aria-pressed={isSelected}
                                        disabled={fading}
                                        onClick={() => {
                                            void haptic.select()
                                            onSelect(slot.start)
                                        }}
                                        className={cn(
                                            "flex min-h-11 flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-sm font-medium tabular-nums outline-none transition-[color,background-color,border-color,opacity] duration-200",
                                            "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                            isSelected ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary hover:text-primary",
                                            fading && "pointer-events-none opacity-0",
                                        )}
                                    >
                                        {formatIstTime(slot.start)}
                                        {group && (
                                            <span
                                                className={cn(
                                                    "text-[0.7rem] font-normal",
                                                    isSelected ? "text-primary-foreground/80" : few ? "rounded bg-secondary/40 px-1 text-foreground" : "text-muted-foreground",
                                                )}
                                            >
                                                {slot.spotsLeft} left
                                            </span>
                                        )}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}
