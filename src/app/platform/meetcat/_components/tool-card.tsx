import type { LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { HapticLink } from "./haptic-link"

interface ToolCardProps {
    name: string
    description: string
    icon: LucideIcon
    href: string
    /** Shown as a badge; the card is not a link while set. */
    comingSoon?: boolean
}

/** One choice on the MeetCat home. The whole card is the hit target. */
export function ToolCard({ name, description, icon: Icon, href, comingSoon = false }: ToolCardProps) {
    const body = (
        <Card
            className={cn(
                "h-full transition-colors",
                comingSoon ? "opacity-60" : "hover:border-primary focus-within:border-primary",
            )}
        >
            <CardContent className="flex h-full flex-col gap-3 p-6">
                <div className="flex items-center justify-between">
                    <Icon className="size-8 text-primary" aria-hidden />
                    {comingSoon && <Badge variant="secondary">Coming soon</Badge>}
                </div>
                <p className="text-xl font-semibold">{name}</p>
                <p className="text-muted-foreground">{description}</p>
            </CardContent>
        </Card>
    )

    if (comingSoon) return <div aria-disabled="true">{body}</div>

    return (
        <HapticLink href={href} className="block rounded-xl focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            {body}
        </HapticLink>
    )
}
