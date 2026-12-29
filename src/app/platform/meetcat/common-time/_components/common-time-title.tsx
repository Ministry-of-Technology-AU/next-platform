import { CalendarSearch } from "lucide-react"
import PageTitle from "@/components/page-title"
import { TourStep } from "@/components/guided-tour"
import { BackLink, type BackTarget } from "../../_components/back-link"
import { TourManager } from "../../_components/tour-manager"

const SUBHEADING = "Make a shared grid to find the best meeting time for your group. Mark when you're free and send the link to everyone."

/** One step up from each CommonTime page. */
export const BACK_TO_MEETCAT: BackTarget = { href: "/platform/meetcat", label: "MeetCat" }
export const BACK_TO_LIST: BackTarget = { href: "/platform/meetcat/common-time", label: "My CommonTimes" }

interface CommonTimeTitleProps {
    /** Where the back link goes. */
    back: BackTarget
    /** Also start the poll page's tour on a first visit. */
    tour?: boolean
    subheading?: string
}

/** Page title for CommonTime pages, with a back link above it. */
export function CommonTimeTitle({ back, tour = false, subheading = SUBHEADING }: CommonTimeTitleProps) {
    const title = <PageTitle text="MeetCat CommonTime" icon={CalendarSearch} subheading={subheading} />
    return (
        <>
            <BackLink {...back} />
            {tour ? (
                <>
                    <TourManager screen="commontime" />
                    <TourStep
                        id="commontime-intro"
                        title="Welcome to CommonTime"
                        content="Everyone marks when they're free on one grid. The darkest cells are the times that suit the most people."
                        order={0}
                    >
                        {title}
                    </TourStep>
                </>
            ) : (
                title
            )}
            <div className="mt-4 mb-8 border-t border-border" />
        </>
    )
}
