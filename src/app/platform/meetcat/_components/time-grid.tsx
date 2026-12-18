"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type KeyboardEvent, type PointerEvent, type SetStateAction } from "react"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import { cellKey, columnHeading, displayName, type DateMode } from "../utils"

interface TimeGridProps {
    columns: readonly string[]
    labels: readonly string[]
    dateMode: DateMode
    /** The viewer's own marked cells. */
    selected: ReadonlySet<string>
    /** A state setter (it is called with an updater). Leave out for a read-only grid. */
    onSelectedChange?: Dispatch<SetStateAction<Set<string>>>
    /** Everyone else's marked cells, for the heatmap. */
    others?: ReadonlyMap<string, readonly string[]>
    /** Accessible name for the grid. */
    label: string
    className?: string
}

/** People at which the heatmap reaches full colour. */
const HEAT_FULL_AT = 5

/**
 * The CommonTime grid. Drag (or tap) to mark cells; the heatmap stacks everyone's answers so the
 * most popular cell is darkest. Hover, tap or keyboard focus shows who is free in the line below.
 * Keyboard: arrow keys move, Space or Enter marks.
 */
export function TimeGrid({ columns, labels, dateMode, selected, onSelectedChange, others, label, className }: TimeGridProps) {
    const editable = Boolean(onSelectedChange)
    const [active, setActive] = useState<string | null>(null)
    const [focusKey, setFocusKey] = useState<string | null>(null)
    const paintRef = useRef<{ mode: "add" | "remove"; last: string | null } | null>(null)
    const tableRef = useRef<HTMLTableElement>(null)

    // Keep the roving tab stop on a cell that exists after columns or labels change.
    const firstKey = columns[0] && labels[0] ? cellKey(columns[0], labels[0]) : null
    const tabKey = focusKey && columns.some((c) => focusKey.startsWith(`${c}-`)) ? focusKey : firstKey

    const paint = useCallback(
        (key: string) => {
            const stroke = paintRef.current
            if (!stroke || !onSelectedChange || stroke.last === key) return
            stroke.last = key
            const mode = stroke.mode
            void haptic.select()
            // Updater form: several moves can land before the next render.
            onSelectedChange((prev) => {
                const next = new Set(prev)
                if (mode === "add") next.add(key)
                else next.delete(key)
                return next
            })
        },
        [onSelectedChange],
    )

    useEffect(() => {
        const stop = () => {
            paintRef.current = null
        }
        window.addEventListener("pointerup", stop)
        window.addEventListener("pointercancel", stop)
        return () => {
            window.removeEventListener("pointerup", stop)
            window.removeEventListener("pointercancel", stop)
        }
    }, [])

    const keyFromPoint = (x: number, y: number): string | null => {
        const el = document.elementFromPoint(x, y)
        const cell = el instanceof HTMLElement ? el.closest<HTMLElement>("[data-cell]") : null
        return cell && tableRef.current?.contains(cell) ? (cell.dataset.cell ?? null) : null
    }

    const onPointerDown = (event: PointerEvent<HTMLTableCellElement>, key: string) => {
        setActive(key)
        if (!editable) return
        event.preventDefault()
        paintRef.current = { mode: selected.has(key) ? "remove" : "add", last: null }
        paint(key)
    }

    const onPointerMove = (event: PointerEvent<HTMLTableElement>) => {
        const key = keyFromPoint(event.clientX, event.clientY)
        if (!key) return
        if (event.pointerType === "mouse") setActive(key)
        if (paintRef.current) paint(key)
    }

    const toggle = (key: string) => {
        if (!onSelectedChange) return
        void haptic.select()
        onSelectedChange((prev) => {
            const next = new Set(prev)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
        })
    }

    const onKeyDown = (event: KeyboardEvent<HTMLTableCellElement>, col: number, row: number) => {
        const moves: Record<string, [number, number]> = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
        }
        const move = moves[event.key]
        if (move) {
            event.preventDefault()
            const c = Math.min(Math.max(col + move[0], 0), columns.length - 1)
            const r = Math.min(Math.max(row + move[1], 0), labels.length - 1)
            const key = cellKey(columns[c] ?? "", labels[r] ?? "")
            setFocusKey(key)
            setActive(key)
            tableRef.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(key)}"]`)?.focus()
            return
        }
        if ((event.key === " " || event.key === "Enter") && editable) {
            event.preventDefault()
            toggle(cellKey(columns[col] ?? "", labels[row] ?? ""))
        }
    }

    const activeInfo = useMemo(() => {
        if (!active) return null
        const people = [...(selected.has(active) ? ["You"] : []), ...(others?.get(active) ?? []).map(displayName)]
        const dash = dateMode === "dates" ? 10 : active.indexOf("-")
        const column = active.slice(0, dash)
        const heading = columnHeading(column, dateMode)
        return {
            when: `${heading.top}${heading.bottom ? ` ${heading.bottom}` : ""}, ${active.slice(dash + 1)}`,
            people,
        }
    }, [active, dateMode, others, selected])

    return (
        <div className={cn("flex min-w-0 flex-col gap-2", className)}>
            <div className="max-h-[520px] overflow-auto force-scrollbar rounded-xl border border-border">
                <table
                    ref={tableRef}
                    role="grid"
                    aria-label={label}
                    aria-readonly={!editable}
                    className="min-w-full border-separate [border-spacing:3px]"
                    onPointerMove={onPointerMove}
                    onPointerLeave={(e) => {
                        // Touch fires pointerleave on lift; keep the tapped cell's info showing.
                        if (e.pointerType === "mouse") setActive(null)
                    }}
                >
                    <thead className="sticky top-0 z-10 bg-card">
                        <tr>
                            <th scope="col" className="sticky left-0 z-20 min-w-[7.5rem] rounded-md bg-muted p-2 text-left text-xs font-semibold">
                                Time (IST)
                            </th>
                            {columns.map((column) => {
                                const heading = columnHeading(column, dateMode)
                                return (
                                    <th key={column} scope="col" className="min-w-[3.5rem] rounded-md bg-primary p-2 text-primary-foreground">
                                        <div className="text-sm">{heading.top}</div>
                                        {heading.bottom && <div className="text-xs font-normal opacity-80">{heading.bottom}</div>}
                                    </th>
                                )
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {labels.map((timeLabel, row) => (
                            <tr key={timeLabel}>
                                <th scope="row" className="sticky left-0 z-[5] rounded-md bg-muted p-2 text-left text-xs font-medium whitespace-nowrap">
                                    {timeLabel}
                                </th>
                                {columns.map((column, col) => {
                                    const key = cellKey(column, timeLabel)
                                    const mine = selected.has(key)
                                    const count = (others?.get(key)?.length ?? 0) + (mine ? 1 : 0)
                                    const heat = Math.round(Math.min(count / HEAT_FULL_AT, 1) * 80)
                                    return (
                                        <td
                                            key={key}
                                            data-cell={key}
                                            role="gridcell"
                                            aria-selected={mine}
                                            aria-label={`${columnHeading(column, dateMode).top} ${columnHeading(column, dateMode).bottom ?? ""} ${timeLabel}, ${count} free`}
                                            tabIndex={key === tabKey ? 0 : -1}
                                            onPointerDown={(e) => onPointerDown(e, key)}
                                            onFocus={() => {
                                                setFocusKey(key)
                                                setActive(key)
                                            }}
                                            onKeyDown={(e) => onKeyDown(e, col, row)}
                                            className={cn(
                                                "h-9 rounded-md border select-none transition-colors outline-none",
                                                "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                                editable ? "cursor-pointer touch-none" : "cursor-default",
                                                mine ? "border-2 border-primary" : "border-border",
                                            )}
                                            style={{
                                                backgroundColor: count > 0 ? `color-mix(in srgb, var(--color-primary) ${heat}%, transparent)` : undefined,
                                            }}
                                        />
                                    )
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
                {activeInfo
                    ? activeInfo.people.length
                        ? `${activeInfo.when}: ${activeInfo.people.join(", ")}`
                        : `${activeInfo.when}: nobody yet`
                    : editable
                        ? "Drag across the grid to mark when you're free."
                        : "Hover or tap a cell to see who's free."}
            </p>
        </div>
    )
}
