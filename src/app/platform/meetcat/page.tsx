import { CalendarClock, CalendarSearch } from "lucide-react"
import PageTitle from "@/components/page-title"
import { ToolCard } from "./_components/tool-card"

/**
 * MeetCat home: pick CommonTime or Slots. A first version for M1; the full design
 * (mascot, recent items) lands in M7.
 */
export default function MeetCatPage() {
    return (
        <>
            <PageTitle
                text="MeetCat"
                icon={CalendarSearch}
                subheading="Find a time that works for everyone, or let people book a slot with you."
            />
            <div className="mt-4 mb-10 border-t border-border" />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <ToolCard
                    name="CommonTime"
                    icon={CalendarSearch}
                    href="/platform/meetcat/common-time"
                    description="Share a grid, let everyone mark when they're free, and see the times that suit the most people."
                />
                <ToolCard
                    name="Slots"
                    icon={CalendarClock}
                    href="/platform/meetcat/slots"
                    description="Publish bookable slots from your Google Calendar. People pick one, and it lands in your calendar with no clashes."
                />
            </div>
        </>
    )
}
