"use client"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"

export interface Choice<T extends string> {
    value: T
    label: string
    /** One short line under the label. */
    description?: string
}

interface ChoiceGroupProps<T extends string> {
    value: T
    onChange: (value: T) => void
    choices: readonly Choice<T>[]
    labelledBy: string
    /** Grid columns from `sm` up. Phones always stack. */
    columns?: 2 | 3
}

/**
 * Pick one of a few options. Separate cards rather than a joined segmented control, so long
 * labels wrap instead of overflowing on a phone.
 */
export function ChoiceGroup<T extends string>({ value, onChange, choices, labelledBy, columns = 3 }: ChoiceGroupProps<T>) {
    return (
        <ToggleGroup
            type="single"
            variant="outline"
            value={value}
            aria-labelledby={labelledBy}
            onValueChange={(next) => {
                // Radix sends "" when the selected item is pressed again; keep the choice.
                const match = choices.find((c) => c.value === next)
                if (!match) return
                void haptic.select()
                onChange(match.value)
            }}
            // items-stretch overrides the group's items-center, so every card is the row's height.
            className={cn("grid w-full auto-rows-fr items-stretch gap-2 shadow-none", columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}
        >
            {choices.map((choice) => (
                <ToggleGroupItem
                    key={choice.value}
                    value={choice.value}
                    className={cn(
                        "h-full min-h-11 flex-col items-start justify-start gap-0.5 rounded-md px-4 py-3 text-left whitespace-normal",
                        "border data-[variant=outline]:border-l first:rounded-md last:rounded-md",
                        "data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-foreground",
                    )}
                >
                    <span className="font-medium">{choice.label}</span>
                    {choice.description && <span className="text-xs font-normal text-muted-foreground">{choice.description}</span>}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    )
}
