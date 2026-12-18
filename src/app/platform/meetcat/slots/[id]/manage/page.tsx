import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { getCalendarStatus } from "@/lib/google/user-calendar"
import { FreshOnReturn } from "../../../_components/fresh-on-return"
import { HapticLink } from "../../../_components/haptic-link"
import { MeetCatMessage } from "../../../_components/meetcat-message"
import { isPageOwner } from "../../../_server/access"
import { listPageBookings, publicBooking } from "../../../_server/bookings"
import { getSlotsPage } from "../../../_server/slots"
import type { Booking, MeetCatIdPageProps, SlotsPage } from "../../../types"
import { dateKey } from "../../../utils"
import { CalendarOutcome, ReconnectBanner } from "../../_components/connect-calendar"
import { BACK_TO_SLOTS, SLOTS_HOME, SlotsTitle, slotsPaths } from "../../_components/slots-title"
import { ManageView } from "./_components/manage-view"

export const dynamic = "force-dynamic"

async function load(id: string, viewer: { uid: number | null; email: string }): Promise<{ page: SlotsPage; bookings: Booking[] } | "missing" | "failed"> {
    try {
        const page = await getSlotsPage(id)
        // Someone else's page reads as missing, so page ids can't be probed.
        if (!page || !isPageOwner(page, viewer)) return "missing"
        const rows = await listPageBookings(page)
        return { page, bookings: rows.map(publicBooking) }
    } catch (error) {
        platform.error("MeetCat Slots manage page failed to load:", error)
        return "failed"
    }
}

export default async function ManageSlotsPage({ params }: MeetCatIdPageProps) {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    const { id } = await params
    const [result, calendar] = await Promise.all([
        load(decodeURIComponent(id), { uid: user.uid, email: user.email }),
        user.uid === null ? null : getCalendarStatus(user.uid).catch(() => null),
    ])

    if (result === "missing" || result === "failed") {
        return (
            <>
                <SlotsTitle back={BACK_TO_SLOTS} />
                <MeetCatMessage
                    mascot="missing"
                    title={result === "missing" ? "Slots page not found" : "This page didn't load"}
                    body={result === "missing" ? "It doesn't exist, the link is wrong, or it belongs to someone else." : "Reload the page in a minute."}
                    action={
                        <Button asChild variant="outline">
                            <HapticLink href={SLOTS_HOME}>Go to my Slots</HapticLink>
                        </Button>
                    }
                />
            </>
        )
    }

    const { page, bookings } = result
    return (
        <>
            <FreshOnReturn renderedAt={Date.now()} />
            <CalendarOutcome />
            <SlotsTitle back={BACK_TO_SLOTS} subheading="Who booked, what they answered, and the page's controls." />
            {calendar && calendar.state !== "connected" && (
                <div className="mb-6">
                    <ReconnectBanner returnTo={slotsPaths(page).manage} state={calendar.state} />
                </div>
            )}
            <ManageView
                now={Date.now()}
                bookings={bookings}
                page={{
                    uid: page.uid,
                    slug: page.slug,
                    title: page.title,
                    status: page.status,
                    startDate: dateKey(page.grid.startDate),
                    endDate: dateKey(page.grid.endDate),
                    durationMin: page.config.durationMin,
                    capacity: page.config.capacity,
                    slotOverrides: page.config.slotOverrides,
                    fields: page.config.fields,
                }}
            />
        </>
    )
}
