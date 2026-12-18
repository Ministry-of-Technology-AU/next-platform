"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import type { Answers, CustomField, FreeSlot, SlotsVenue } from "../../../types"
import { formatIstDay, formatIstTime, slotsByDay } from "../../../utils"
import { BookingFields } from "./booking-fields"
import { BookingHeader, venueText } from "./booking-header"
import { DayStrip } from "./day-strip"
import { TimeChips } from "./time-chips"

interface BookingPreviewProps {
    title: string
    description: string
    host: string
    durationMin: number
    capacity: number
    venue: SlotsVenue
    /** Visible questions only. */
    fields: readonly CustomField[]
    slots: readonly FreeSlot[]
    /** Shown when there are no slots, saying why. */
    emptyHint: string
}

/**
 * The booking page as a booker will see it, with the wizard's sample slots (PRD §4, screen 6).
 * Clickable, so the creator can try the questions, but nothing is booked.
 */
export function BookingPreview({ title, description, host, durationMin, capacity, venue, fields, slots, emptyHint }: BookingPreviewProps) {
    const days = useMemo(() => slotsByDay(slots), [slots])
    const [day, setDay] = useState<string | null>(null)
    const [slot, setSlot] = useState<string | null>(null)
    const [answers, setAnswers] = useState<Answers>({})

    // Fall back to the first day when the chosen one is gone (dates or times changed).
    const activeDay = days.find((d) => d.day === day) ?? days[0] ?? null
    const activeSlot = activeDay?.slots.find((s) => s.start === slot) ?? null
    const place = venueText(venue)

    return (
        <div className="flex flex-col gap-5">
            <BookingHeader title={title} host={host} durationMin={durationMin} capacity={capacity} venue={venue} description={description} />

            {activeDay === null ? (
                <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{emptyHint}</p>
            ) : (
                <>
                    <DayStrip
                        days={days.map((d) => ({ key: d.day, count: d.slots.length }))}
                        value={activeDay.day}
                        onChange={(key) => {
                            setDay(key)
                            setSlot(null)
                        }}
                    />
                    <TimeChips slots={activeDay.slots} capacity={capacity} selected={activeSlot?.start ?? null} onSelect={setSlot} />
                    {activeSlot && (
                        <div className="flex flex-col gap-4 rounded-xl border border-border p-4">
                            <p className="font-semibold">
                                {formatIstDay(activeSlot.start)}, {formatIstTime(activeSlot.start)} to {formatIstTime(activeSlot.end)}
                                {activeSlot.venue && activeSlot.venue !== place && <span className="block text-sm font-normal text-muted-foreground">{activeSlot.venue}</span>}
                            </p>
                            {fields.length > 0 && (
                                <BookingFields
                                    idPrefix="preview"
                                    fields={fields}
                                    values={answers}
                                    onChange={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
                                />
                            )}
                            <Button type="button" disabled>
                                Book {formatIstTime(activeSlot.start)}
                            </Button>
                            <p className="-mt-2 text-center text-xs text-muted-foreground">Preview only. Nothing is booked.</p>
                        </div>
                    )}
                </>
            )}
        </div>
    )
}
