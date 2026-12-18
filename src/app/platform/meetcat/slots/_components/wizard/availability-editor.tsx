"use client"

import type { Dispatch, SetStateAction } from "react"
import { CopyCheck, Eraser } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { haptic } from "@/lib/haptics"
import { TimeGrid } from "../../../_components/time-grid"
import { THIRTY_MIN_SLOTS } from "../../../data"
import { cellKey, durationLabel, formatDayKey, splitCellKey } from "../../../utils"

interface AvailabilityEditorProps {
    /** "YYYY-MM-DD" columns on the grid. */
    columns: readonly string[]
    painted: ReadonlySet<string>
    setPainted: Dispatch<SetStateAction<Set<string>>>
    /** Slots the painted windows make, with the current duration and buffer. */
    slotCount: number
    durationMin: number
}

/**
 * Step 2's grid: paint 30-minute cells when you're free. On desktop it fills the preview pane,
 * so painting happens at full size; on phones it sits under the date fields.
 */
export function AvailabilityEditor({ columns, painted, setPainted, slotCount, durationMin }: AvailabilityEditorProps) {
    const visible = new Set(columns)
    const firstPainted = columns.find((column) => [...painted].some((key) => key.startsWith(`${column}-`)))

    const repeatFirstDay = () => {
        if (!firstPainted) return
        void haptic.press()
        const labels = THIRTY_MIN_SLOTS.filter((label) => painted.has(cellKey(firstPainted, label)))
        setPainted((prev) => {
            const next = new Set([...prev].filter((key) => !visible.has(splitCellKey(key, "dates").column)))
            for (const column of columns) for (const label of labels) next.add(cellKey(column, label))
            return next
        })
    }

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <p aria-live="polite" className="mr-auto text-sm">
                    {slotCount === 0 ? (
                        <span className="text-muted-foreground">No slots yet. Paint a stretch of at least {durationLabel(durationMin)}.</span>
                    ) : (
                        <>
                            <span className="font-semibold">{slotCount}</span> slot{slotCount === 1 ? "" : "s"} of {durationLabel(durationMin)}
                        </>
                    )}
                </p>
                <Button type="button" variant="outline" size="sm" disabled={!firstPainted || columns.length < 2} onClick={repeatFirstDay}>
                    <CopyCheck className="size-4" aria-hidden />
                    {firstPainted ? `Copy ${formatDayKey(firstPainted, "eee d MMM")} to every day` : "Copy a day to every day"}
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={painted.size === 0}
                    onClick={() => {
                        void haptic.warn()
                        const before = new Set(painted)
                        setPainted(new Set())
                        toast("Grid cleared", { action: { label: "Undo", onClick: () => setPainted(before) } })
                    }}
                >
                    <Eraser className="size-4" aria-hidden />
                    Clear
                </Button>
            </div>
            <TimeGrid columns={columns} labels={THIRTY_MIN_SLOTS} dateMode="dates" selected={painted} onSelectedChange={setPainted} label="Paint when you're free" />
        </div>
    )
}
