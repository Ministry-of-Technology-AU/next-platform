import type { Metadata } from "next"
import { Suspense } from "react"
import DeveloperCredits from "@/components/developer-credits"
import Loader from "../loading"
import { MEETCAT_CREDITS } from "./data"

export const metadata: Metadata = {
    title: "MeetCat",
    description: "Find a time that works for a group with CommonTime, or let people book your time with Slots.",
}

export default function MeetCatLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
            <Suspense fallback={<Loader />}>{children}</Suspense>
            <DeveloperCredits developers={MEETCAT_CREDITS} />
        </div>
    )
}
