"use client"

import type { ComponentProps, ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { haptic } from "@/lib/haptics"

interface IconButtonProps extends Omit<ComponentProps<typeof Button>, "children" | "size"> {
    /** Accessible name and tooltip text: say what happens, not what the icon is. */
    label: string
    children: ReactNode
}

/** An icon-only button with a tooltip and a tap haptic (`frontend.md` §8). */
export function IconButton({ label, children, onClick, variant = "ghost", ...props }: IconButtonProps) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant={variant}
                    size="icon"
                    aria-label={label}
                    onClick={(event) => {
                        void haptic.tap()
                        onClick?.(event)
                    }}
                    {...props}
                >
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    )
}
