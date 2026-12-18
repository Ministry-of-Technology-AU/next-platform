"use client"

import { useState, useSyncExternalStore } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { haptic } from "@/lib/haptics"

const noop = () => () => {}

/** A read-only link with a Copy button. `path` is site-relative, e.g. "/platform/meetcat/common-time/abc". */
export function ShareLink({ path, label = "Link to share" }: { path: string; label?: string }) {
    const origin = useSyncExternalStore(noop, () => window.location.origin, () => "")
    const [copied, setCopied] = useState(false)
    const url = `${origin}${path}`

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2000)
            void haptic.confirm()
            toast.success("Link copied")
        } catch {
            void haptic.error()
            toast.error("Couldn't copy. Select the link and copy it yourself.")
        }
    }

    return (
        <div className="flex min-w-0 items-center gap-2">
            <Input readOnly value={url} aria-label={label} className="min-w-0 flex-1 text-sm" onFocus={(e) => e.currentTarget.select()} />
            <Button type="button" variant="outline" size="icon" onClick={() => void copy()} aria-label={copied ? "Copied" : "Copy link"}>
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            </Button>
        </div>
    )
}
