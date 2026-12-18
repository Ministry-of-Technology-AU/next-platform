"use client"

import Link from "next/link"
import type { ComponentProps } from "react"
import { haptic } from "@/lib/haptics"

/** `next/link` that gives a press haptic, so server components can render haptic links. */
export function HapticLink({ onClick, ...props }: ComponentProps<typeof Link>) {
    return (
        <Link
            {...props}
            onClick={(event) => {
                void haptic.press()
                onClick?.(event)
            }}
        />
    )
}
