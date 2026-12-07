"use client"

import { toast } from "sonner"
import { haptic } from "@/lib/haptics"

/** Copies a site-relative link as a full URL and says so. */
export async function copyLink(path: string, fallback = "Couldn't copy the link. Open the page and copy it from the address bar."): Promise<void> {
    try {
        await navigator.clipboard.writeText(`${window.location.origin}${path}`)
        void haptic.confirm()
        toast.success("Link copied")
    } catch {
        void haptic.error()
        toast.error(fallback)
    }
}
