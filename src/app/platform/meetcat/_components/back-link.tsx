import { ArrowLeft } from "lucide-react"
import { HapticLink } from "./haptic-link"

export interface BackTarget {
    href: string
    /** Where it goes, e.g. "My CommonTimes". */
    label: string
}

/** "← My CommonTimes" above a page title: one step up in MeetCat. */
export function BackLink({ href, label }: BackTarget) {
    return (
        <HapticLink
            href={href}
            className="mb-3 inline-flex min-h-9 items-center gap-1.5 rounded-md pr-2 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
            <ArrowLeft className="size-4" aria-hidden />
            {label}
        </HapticLink>
    )
}
