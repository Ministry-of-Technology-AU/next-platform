import { redirect } from "next/navigation"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { getCalendarStatus, type CalendarConnectionStatus } from "@/lib/google/user-calendar"
import { FreshOnReturn } from "../_components/fresh-on-return"
import { HapticLink } from "../_components/haptic-link"
import { MeetCatMessage } from "../_components/meetcat-message"
import { slotsOverview } from "../_server/slots"
import type { SlotsListResponse } from "../types"
import { CalendarOutcome, ConnectCalendarCard, ReconnectBanner } from "./_components/connect-calendar"
import { SlotsHome } from "./_components/slots-home"
import { BACK_TO_MEETCAT, SLOTS_HOME, SlotsTitle } from "./_components/slots-title"

export const dynamic = "force-dynamic"

/** "My Slots": the pages you run, the slots you've booked, and New Slots page. */
export default async function SlotsHomePage() {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    const owner = user.uid !== null ? { uid: user.uid, email: user.email } : null
    const [calendar, overview] = await Promise.all([
        owner
            ? getCalendarStatus(owner.uid).catch((error: unknown): CalendarConnectionStatus | null => {
                  platform.error("MeetCat Slots home: calendar status failed:", error)
                  return null
              })
            : null,
        owner
            ? slotsOverview(owner).catch((error: unknown): SlotsListResponse | null => {
                  platform.error("MeetCat Slots home failed to load:", error)
                  return null
              })
            : null,
    ])

    // Unknown status (the check failed) counts as connected: the create route checks again.
    const blocked = calendar !== null && calendar.state !== "connected" ? calendar.state : null
    const hasPages = (overview?.pages.length ?? 0) > 0

    const newButton = (
        <Button asChild>
            <HapticLink href={`${SLOTS_HOME}/new`} aria-keyshortcuts="n" title="New Slots page (N)">
                <Plus className="size-4" aria-hidden />
                New Slots page
            </HapticLink>
        </Button>
    )

    // With no calendar and no pages, connecting is the only thing to do here.
    const pagesFallback =
        blocked && !hasPages ? (
            <ConnectCalendarCard returnTo={SLOTS_HOME} state={blocked} />
        ) : (
            <MeetCatMessage
                title="No Slots pages yet"
                body="Paint the times you're free and share the link. People pick a slot, and it lands in your calendar."
                action={newButton}
            />
        )

    return (
        <>
            <FreshOnReturn renderedAt={Date.now()} />
            <CalendarOutcome />
            <SlotsTitle back={BACK_TO_MEETCAT} />

            {overview === null ? (
                <MeetCatMessage mascot="missing" title="Your Slots didn't load" body="Reload the page in a minute." />
            ) : (
                <div className="flex flex-col gap-6">
                    {blocked && hasPages && <ReconnectBanner returnTo={SLOTS_HOME} state={blocked} />}
                    <SlotsHome
                        pages={overview.pages}
                        bookings={overview.bookings}
                        pagesFallback={pagesFallback}
                        newEnabled={!blocked}
                        pagesAction={!blocked && hasPages ? newButton : null}
                    />
                </div>
            )}

            {overview !== null && hasPages && !blocked && (
                <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:hidden">
                    <Button asChild className="w-full">
                        <HapticLink href={`${SLOTS_HOME}/new`}>
                            <Plus className="size-4" aria-hidden />
                            New Slots page
                        </HapticLink>
                    </Button>
                </div>
            )}
        </>
    )
}
