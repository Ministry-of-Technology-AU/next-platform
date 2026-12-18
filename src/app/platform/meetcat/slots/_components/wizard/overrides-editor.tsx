"use client"

import { useMemo, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { haptic } from "@/lib/haptics"
import { IconButton } from "../../../_components/icon-button"
import type { SlotTime } from "../../../types"
import { formatDayKey, formatIstDay, formatIstTime, slotsByDay } from "../../../utils"
import type { Draft, OverrideDraft } from "./draft"

interface OverridesEditorProps {
    /** Every slot the page offers. */
    slots: readonly SlotTime[]
    overrides: Draft["overrides"]
    onChange: (overrides: Draft["overrides"]) => void
    defaultCapacity: number
    /** The slot whose values stop the step. */
    invalidStart: string | null
}

const EMPTY: OverrideDraft = { leaderEmail: "", venue: "", capacity: "" }

/**
 * Per-slot changes (step 4): a leader who is invited to that slot's event, a different venue, or
 * a different number of places. Leaders are invited, never checked for clashes (PRD §12).
 */
export function OverridesEditor({ slots, overrides, onChange, defaultCapacity, invalidStart }: OverridesEditorProps) {
    const days = useMemo(() => slotsByDay(slots), [slots])
    const offered = useMemo(() => new Set(slots.map((s) => s.start)), [slots])
    const [day, setDay] = useState<string>("")
    const [start, setStart] = useState<string>("")

    const pickDay = days.find((d) => d.day === day) ?? days[0]
    const free = (pickDay?.slots ?? []).filter((s) => !(s.start in overrides))
    const pickStart = free.find((s) => s.start === start)?.start ?? free[0]?.start ?? ""
    const keys = Object.keys(overrides).sort()

    const patch = (key: string, change: Partial<OverrideDraft>) => onChange({ ...overrides, [key]: { ...(overrides[key] ?? EMPTY), ...change } })
    const remove = (key: string) => {
        const next = { ...overrides }
        delete next[key]
        onChange(next)
    }

    return (
        <div className="flex flex-col gap-3">
            {keys.map((key) => {
                const o = overrides[key] ?? EMPTY
                const gone = !offered.has(key)
                const invalid = key === invalidStart ? true : undefined
                const id = `ov-${key.replace(/[^0-9a-z]/gi, "")}`
                return (
                    <div key={key} className="flex flex-col gap-3 rounded-xl border border-border p-4">
                        <div className="flex items-center justify-between gap-2">
                            <p className="font-medium">
                                {formatIstDay(key)}, {formatIstTime(key)}
                                {gone && <span className="block text-sm font-normal text-muted-foreground">No longer offered, so this is dropped when you save.</span>}
                            </p>
                            <IconButton label="Remove the changes for this slot" onClick={() => remove(key)}>
                                <Trash2 className="size-4" aria-hidden />
                            </IconButton>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
                            <div className="flex flex-col gap-2">
                                <Label htmlFor={`${id}-leader`}>Leader&apos;s email</Label>
                                <Input
                                    id={`${id}-leader`}
                                    type="email"
                                    value={o.leaderEmail}
                                    placeholder="Invited to this slot"
                                    aria-invalid={invalid}
                                    onChange={(e) => patch(key, { leaderEmail: e.target.value })}
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor={`${id}-venue`}>Venue</Label>
                                <Input id={`${id}-venue`} value={o.venue} maxLength={300} placeholder="Same as the page" onChange={(e) => patch(key, { venue: e.target.value })} />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor={`${id}-capacity`}>Places</Label>
                                <Input
                                    id={`${id}-capacity`}
                                    inputMode="numeric"
                                    value={o.capacity}
                                    placeholder={String(defaultCapacity)}
                                    aria-invalid={invalid}
                                    onChange={(e) => patch(key, { capacity: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>
                )
            })}

            {days.length === 0 ? (
                <p className="text-sm text-muted-foreground">Paint some times on step 2 first, then you can change single slots here.</p>
            ) : (
                <div className="flex flex-wrap items-end gap-2">
                    <div className="flex flex-col gap-2">
                        <Label id="ov-day-label">Day</Label>
                        <Select
                            value={pickDay?.day ?? ""}
                            onValueChange={(value) => {
                                void haptic.select()
                                setDay(value)
                                setStart("")
                            }}
                            onOpenChange={(open) => open && void haptic.tap()}
                        >
                            <SelectTrigger className="w-40" aria-labelledby="ov-day-label">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {days.map((d) => (
                                    <SelectItem key={d.day} value={d.day}>
                                        {formatDayKey(d.day)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label id="ov-time-label">Time</Label>
                        <Select
                            value={pickStart}
                            disabled={free.length === 0}
                            onValueChange={(value) => {
                                void haptic.select()
                                setStart(value)
                            }}
                            onOpenChange={(open) => open && void haptic.tap()}
                        >
                            <SelectTrigger className="w-32" aria-labelledby="ov-time-label">
                                <SelectValue placeholder="All changed" />
                            </SelectTrigger>
                            <SelectContent>
                                {free.map((s) => (
                                    <SelectItem key={s.start} value={s.start}>
                                        {formatIstTime(s.start)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={!pickStart}
                        onClick={() => {
                            void haptic.press()
                            onChange({ ...overrides, [pickStart]: EMPTY })
                            setStart("")
                        }}
                    >
                        <Plus className="size-4" aria-hidden />
                        Change this slot
                    </Button>
                </div>
            )}
        </div>
    )
}
