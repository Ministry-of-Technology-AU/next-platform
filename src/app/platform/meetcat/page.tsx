import PageTitle from "@/components/page-title"
import { CalendarClock, CalendarSearch } from "lucide-react"
import { TourStep } from "@/components/guided-tour"
import { getAuthenticatedUser } from "@/lib/auth"
import { FreshOnReturn } from "./_components/fresh-on-return"
import { HapticLink } from "./_components/haptic-link"
import { ToolCard } from "./_components/tool-card"
import { TourManager } from "./_components/tour-manager"
import { recentPages } from "./_server/pages"
import { SLOTS_HOME } from "./slots/_components/slots-title"

const COMMON_TIME = "/platform/meetcat/common-time"

export default async function MeetCatPage() {
    const user = await getAuthenticatedUser()
    const recent = user?.uid ? await recentPages(user.uid).catch((error: unknown) => {
        platform.error("MeetCat recent pages failed to load", error)
        return null
    }) : []

    return (
        <>
            <FreshOnReturn renderedAt={Date.now()} />
            <TourManager screen="home" />
            <PageTitle
                text="MeetCat"
                icon={CalendarSearch}
                subheading="Find a time that works for everyone, or let people book a slot with you."
            />
            <div className="mt-4 mb-10 border-t border-border" />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <TourStep id="meetcat-home-poll" order={0} title="Find a time together" content="Share a poll. Everyone marks when they’re free, and darker squares show the best times.">
                    <ToolCard name="CommonTime" icon={CalendarSearch} href={COMMON_TIME} description="Find when your group is free." />
                </TourStep>
                <TourStep id="meetcat-home-slots" order={1} title="Let people book you" content="Connect Google Calendar, choose your hours and share a booking link. You can also find your upcoming bookings here.">
                    <ToolCard name="Slots" icon={CalendarClock} href={SLOTS_HOME} description="Offer times for people to book." />
                </TourStep>
            </div>
            {recent === null ? (
                <p className="mt-6 text-sm text-muted-foreground">Recent pages couldn’t load. Open either tool to see your pages.</p>
            ) : recent.length > 0 && (
                <nav aria-label="Recent pages" className="mt-6 flex flex-col gap-x-5 text-sm md:flex-row md:items-center">
                    <span className="text-muted-foreground">Recent</span>
                    {recent.map(({ uid, kind, title }) => {
                        const slots = kind === "slots"
                        const Icon = slots ? CalendarClock : CalendarSearch
                        const id = encodeURIComponent(uid)
                        return (
                            <HapticLink key={uid} prefetch={false} href={slots ? `${SLOTS_HOME}/${id}/manage` : `${COMMON_TIME}/${id}`}
                                className="flex min-h-11 min-w-0 items-center gap-2 rounded hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <span className="sr-only">{slots ? "Manage Slots" : "CommonTime"}</span>
                                <span className="truncate">{title}</span>
                            </HapticLink>
                        )
                    })}
                </nav>
            )}
        </>
    )
}
