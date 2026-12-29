import Image from "next/image"
import type { ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"

interface MeetCatMessageProps {
    title: string
    body: string
    /** "empty" shows the working cat, "missing" the lost one. */
    mascot?: "empty" | "missing"
    action?: ReactNode
}

/** Empty, not-found and error states. One of the three places the cat appears (PRD §4). */
export function MeetCatMessage({ title, body, mascot = "empty", action }: MeetCatMessageProps) {
    return (
        <Card>
            <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
                <Image
                    src={mascot === "missing" ? "/mascot-not-found.png" : "/mascot.png"}
                    alt=""
                    width={180}
                    height={180}
                    className="h-auto w-36 sm:w-44"
                />
                <div className="flex max-w-md flex-col gap-1">
                    <p className="text-lg font-semibold">{title}</p>
                    <p className="text-muted-foreground">{body}</p>
                </div>
                {action}
            </CardContent>
        </Card>
    )
}
