import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { MeetCatStatus } from "../../types"

const LABELS: Record<MeetCatStatus, string> = {
    active: "Taking bookings",
    paused: "Paused",
    closed: "Closed",
}

/** A Slots page's status. Quiet on purpose: crimson is kept for the one primary action. */
export function StatusBadge({ status, className }: { status: MeetCatStatus; className?: string }) {
    return (
        <Badge
            variant="outline"
            className={cn(
                "shrink-0 gap-1.5 font-medium",
                status === "active" ? "text-foreground" : "border-transparent bg-muted text-muted-foreground",
                className,
            )}
        >
            <span aria-hidden className={cn("size-1.5 rounded-full", status === "active" ? "bg-foreground" : "bg-muted-foreground/60")} />
            {LABELS[status]}
        </Badge>
    )
}
