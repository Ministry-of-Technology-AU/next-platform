import { ArrowUpRight, type LucideIcon } from "lucide-react"
import { HapticLink } from "./haptic-link"

interface ToolCardProps {
    name: string
    description: string
    icon: LucideIcon
    href: string
}

export function ToolCard({ name, description, icon: Icon, href }: ToolCardProps) {
    return (
        <HapticLink href={href} className="group flex h-full flex-col rounded-2xl border bg-card p-6 text-card-foreground transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-8">
            <div className="mb-6 flex items-center justify-between">
                <Icon className="size-8" strokeWidth={1.6} aria-hidden />
                <ArrowUpRight className="size-5 text-muted-foreground group-hover:text-foreground" aria-hidden />
            </div>
            <span className="text-2xl font-bold">{name}</span>
            <span className="mt-1 text-muted-foreground">{description}</span>
        </HapticLink>
    )
}
