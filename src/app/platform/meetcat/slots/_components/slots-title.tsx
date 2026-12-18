import { CalendarClock } from "lucide-react"
import PageTitle from "@/components/page-title"
import { BackLink, type BackTarget } from "../../_components/back-link"

const SUBHEADING = "Paint when you're free and share a link. People book a slot, and it lands in your Google Calendar."

/** One step up from each Slots page. */
export const BACK_TO_MEETCAT: BackTarget = { href: "/platform/meetcat", label: "MeetCat" }
export const BACK_TO_SLOTS: BackTarget = { href: "/platform/meetcat/slots", label: "My Slots" }

export const SLOTS_HOME = "/platform/meetcat/slots"

/** Where a page is managed, edited and booked. */
export const slotsPaths = (page: { uid: string; slug: string | null }) => ({
    manage: `${SLOTS_HOME}/${page.uid}/manage`,
    edit: `${SLOTS_HOME}/${page.uid}/edit`,
    book: `${SLOTS_HOME}/${page.slug ?? page.uid}`,
})

interface SlotsTitleProps {
    /** Where the back link goes. */
    back: BackTarget
    subheading?: string
}

/** Page title for Slots pages, with a back link above it. */
export function SlotsTitle({ back, subheading = SUBHEADING }: SlotsTitleProps) {
    return (
        <>
            <BackLink {...back} />
            <PageTitle text="MeetCat Slots" icon={CalendarClock} subheading={subheading} />
            <div className="mt-4 mb-8 border-t border-border" />
        </>
    )
}
