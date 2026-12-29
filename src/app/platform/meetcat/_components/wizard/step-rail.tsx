"use client"

import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

interface StepRailProps {
    titles: readonly string[]
    current: number
    /** Highest step the user may jump to (every step before it is valid). */
    reachable: number
    onSelect: (index: number) => void
}

/** Where you are in a wizard. Full rail from `sm` up, "Step 2 of 4" below it. */
export function StepRail({ titles, current, reachable, onSelect }: StepRailProps) {
    return (
        <nav aria-label="Steps">
            <p className="text-sm font-medium text-muted-foreground sm:hidden">
                Step {current + 1} of {titles.length} · <span className="text-foreground">{titles[current]}</span>
            </p>
            <ol className="hidden items-center gap-2 sm:flex">
                {titles.map((title, index) => {
                    const done = index < current
                    const isCurrent = index === current
                    const canGo = index <= reachable && !isCurrent
                    return (
                        <li key={title} className="flex min-w-0 flex-1 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => onSelect(index)}
                                disabled={!canGo}
                                aria-current={isCurrent ? "step" : undefined}
                                className={cn(
                                    "flex min-w-0 items-center gap-2 rounded-md p-1 text-left text-sm outline-none",
                                    "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                    canGo ? "cursor-pointer hover:text-foreground" : "cursor-default",
                                    isCurrent ? "font-semibold text-foreground" : "text-muted-foreground",
                                )}
                            >
                                <span
                                    className={cn(
                                        "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs transition-colors",
                                        done && "border-primary bg-primary text-primary-foreground",
                                        isCurrent && "border-primary text-primary",
                                        !done && !isCurrent && "border-border",
                                    )}
                                >
                                    {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
                                </span>
                                <span className="truncate">{title}</span>
                            </button>
                            {index < titles.length - 1 && <span aria-hidden className="h-px flex-1 bg-border" />}
                        </li>
                    )
                })}
            </ol>
        </nav>
    )
}
