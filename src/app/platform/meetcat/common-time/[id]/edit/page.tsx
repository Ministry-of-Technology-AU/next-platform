import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { HapticLink } from "../../../_components/haptic-link"
import { MeetCatMessage } from "../../../_components/meetcat-message"
import { isPageOwner } from "../../../_server/access"
import { getMeetCatRecord } from "../../../_server/pages"
import type { MeetCatIdPageProps } from "../../../types"
import { countResponses } from "../../../utils"
import { BACK_TO_LIST, CommonTimeTitle } from "../../_components/common-time-title"
import { CommonTimeWizard } from "../../_components/common-time-wizard"

export const dynamic = "force-dynamic"

export default async function EditCommonTimePage({ params }: MeetCatIdPageProps) {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    const { id } = await params
    const record = await getMeetCatRecord(decodeURIComponent(id)).catch((error: unknown) => {
        platform.error("MeetCat CommonTime edit page failed to load:", error)
        return null
    })

    const back = (
        <Button asChild variant="outline">
            <HapticLink href="/platform/meetcat/common-time">Back to my CommonTimes</HapticLink>
        </Button>
    )

    if (!record || record.kind !== "common_time") {
        return (
            <>
                <CommonTimeTitle back={BACK_TO_LIST} />
                <MeetCatMessage mascot="missing" title="CommonTime not found" body="This CommonTime doesn't exist, or the link is wrong." action={back} />
            </>
        )
    }

    if (!isPageOwner(record, { uid: user.uid, email: user.email })) {
        return (
            <>
                <CommonTimeTitle back={BACK_TO_LIST} />
                <MeetCatMessage
                    mascot="missing"
                    title="Only the creator can edit this"
                    body="You can still mark your own times on the CommonTime itself."
                    action={
                        <Button asChild>
                            <HapticLink href={`/platform/meetcat/common-time/${record.slug ?? record.uid}`}>Open the CommonTime</HapticLink>
                        </Button>
                    }
                />
            </>
        )
    }

    const responses = countResponses(record.grid.blockedTimes)

    return (
        <>
            <CommonTimeTitle back={{ href: `/platform/meetcat/common-time/${record.slug ?? record.uid}`, label: "Back to the CommonTime" }} subheading="Change the title, link, dates or slot length. Everyone's answers are kept." />
            <CommonTimeWizard
                me={user.email}
                initial={{ uid: record.uid, title: record.title, slug: record.slug, grid: record.grid, responses }}
            />
        </>
    )
}
