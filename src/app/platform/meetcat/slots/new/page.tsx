import { redirect } from "next/navigation"
import { getAuthenticatedUser } from "@/lib/auth"
import { getCalendarStatus } from "@/lib/google/user-calendar"
import { displayName } from "../../utils"
import { CalendarOutcome, ConnectCalendarCard } from "../_components/connect-calendar"
import { BACK_TO_SLOTS, SLOTS_HOME, SlotsTitle } from "../_components/slots-title"
import { SlotsWizard } from "../_components/wizard/slots-wizard"

export const dynamic = "force-dynamic"

export default async function NewSlotsPage() {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    // A failed check doesn't block: publishing checks again on the server.
    const calendar =
        user.uid === null
            ? null
            : await getCalendarStatus(user.uid).catch((error: unknown) => {
                  platform.error("MeetCat new Slots page: calendar status failed:", error)
                  return null
              })

    if (calendar && calendar.state !== "connected") {
        return (
            <>
                <CalendarOutcome />
                <SlotsTitle back={BACK_TO_SLOTS} subheading="Bookings go straight into your Google Calendar, so connect it before you set up a page." />
                <ConnectCalendarCard returnTo={`${SLOTS_HOME}/new`} state={calendar.state} />
            </>
        )
    }

    return (
        <>
            <CalendarOutcome />
            <SlotsTitle back={BACK_TO_SLOTS} subheading="Set it up in six steps. You'll get a link to share, and bookings land in your calendar." />
            <SlotsWizard host={displayName(user.email)} />
        </>
    )
}
