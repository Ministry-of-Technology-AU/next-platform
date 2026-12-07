import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { HapticLink } from "../../_components/haptic-link"
import { MeetCatMessage } from "../../_components/meetcat-message"
import { isPageOwner } from "../../_server/access"
import { getMeetCatRecord } from "../../_server/pages"
import type { MeetCatIdPageProps } from "../../types"
import { BACK_TO_LIST, CommonTimeTitle } from "../_components/common-time-title"
import { CommonTimePoll, type CommonTimePollData } from "./client"

export const dynamic = "force-dynamic"

async function loadCommonTime(id: string, viewer: { uid: number | null; email: string }): Promise<CommonTimePollData | "missing" | "failed"> {
    try {
        const record = await getMeetCatRecord(id)
        if (!record || record.kind !== "common_time") return "missing"
        return {
            uid: record.uid,
            slug: record.slug,
            title: record.title,
            grid: record.grid,
            isOwner: isPageOwner(record, viewer),
        }
    } catch (error) {
        platform.error("MeetCat CommonTime page failed to load:", error)
        return "failed"
    }
}

export default async function CommonTimePollPage({ params }: MeetCatIdPageProps) {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    const { id } = await params
    const result = await loadCommonTime(decodeURIComponent(id), { uid: user.uid, email: user.email })

    if (result === "missing" || result === "failed") {
        return (
            <>
                <CommonTimeTitle back={BACK_TO_LIST} />
                <MeetCatMessage
                    mascot="missing"
                    title={result === "missing" ? "CommonTime not found" : "This CommonTime didn't load"}
                    body={result === "missing" ? "It doesn't exist, or the link is wrong. Ask whoever sent it for the link again." : "Reload the page in a minute."}
                    action={
                        <Button asChild variant="outline">
                            <HapticLink href="/platform/meetcat/common-time">Go to my CommonTimes</HapticLink>
                        </Button>
                    }
                />
            </>
        )
    }

    return (
        <>
            <CommonTimeTitle back={BACK_TO_LIST} tour />
            <CommonTimePoll data={result} me={user.email} />
        </>
    )
}
