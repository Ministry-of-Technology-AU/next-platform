"use client"

import { useEffect } from "react"
import { useTour } from "@/components/guided-tour"

export function TourManager({ screen }: { screen: "home" | "commontime" | "booking" }) {
    const { startTour, isActive } = useTour()
    useEffect(() => {
        if (isActive) return
        const key = `MEETCAT_${screen.toUpperCase()}_TOUR_SEEN_V1`
        const timer = window.setTimeout(() => {
            try {
                if (localStorage.getItem(key)) return
                localStorage.setItem(key, "true")
            } catch {
                // The navbar still offers a manual tour when storage is disabled.
                return
            }
            startTour()
        }, 1000)
        return () => window.clearTimeout(timer)
    }, [screen, startTour, isActive])
    return null
}
