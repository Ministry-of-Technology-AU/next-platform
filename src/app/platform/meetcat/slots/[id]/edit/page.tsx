import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { HapticLink } from "../../../_components/haptic-link"
import { MeetCatMessage } from "../../../_components/meetcat-message"
import { isPageOwner } from "../../../_server/access"
import { listPageBookings } from "../../../_server/bookings"
import { getSlotsPage } from "../../../_server/slots"
import type { MeetCatIdPageProps } from "../../../types"
import { dateKey, displayName } from "../../../utils"
import { BACK_TO_SLOTS, SLOTS_HOME, SlotsTitle, slotsPaths } from "../../_components/slots-title"
import { SlotsWizard } from "../../_components/wizard/slots-wizard"

export const dynamic = "force-dynamic"

export default async function EditSlotsPage({ params }: MeetCatIdPageProps) {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    const { id } = await params
    const page = await getSlotsPage(decodeURIComponent(id)).catch((error: unknown) => {
        platform.error("MeetCat Slots edit page failed to load:", error)
        return null
    })

    if (!page || !isPageOwner(page, { uid: user.uid, email: user.email })) {
        return (
            <>
                <SlotsTitle back={BACK_TO_SLOTS} />
                <MeetCatMessage
                    mascot="missing"
                    title="Slots page not found"
                    body="It doesn't exist, the link is wrong, or it belongs to someone else. Only its creator can edit it."
                    action={
                        <Button asChild variant="outline">
                            <HapticLink href={SLOTS_HOME}>Go to my Slots</HapticLink>
                        </Button>
                    }
                />
            </>
        )
    }

    const upcoming = await listPageBookings(page, { from: new Date().toISOString(), status: "confirmed" }).catch((error: unknown) => {
        platform.error("MeetCat Slots edit page: bookings failed to load:", error)
        return []
    })

    return (
        <>
            <SlotsTitle back={{ href: slotsPaths(page).manage, label: page.title }} subheading="Change anything. Bookings already made stay as they are." />
            <SlotsWizard
                host={displayName(user.email)}
                initial={{
                    uid: page.uid,
                    title: page.title,
                    slug: page.slug,
                    startDate: dateKey(page.grid.startDate),
                    endDate: dateKey(page.grid.endDate),
                    lockedTimes: page.grid.lockedTimes,
                    config: page.config,
                    upcomingBookings: upcoming.length,
                }}
            />
        </>
    )
}
