import { redirect } from "next/navigation"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { FreshOnReturn } from "../_components/fresh-on-return"
import { HapticLink } from "../_components/haptic-link"
import { MeetCatMessage } from "../_components/meetcat-message"
import { listOwnedCommonTimes } from "../_server/pages"
import type { CommonTimeSummary } from "../types"
import { CommonTimeList } from "./_components/common-time-list"
import { BACK_TO_MEETCAT, CommonTimeTitle } from "./_components/common-time-title"

export const dynamic = "force-dynamic"

/** "My CommonTimes": the ones you made in the last 90 days, plus New CommonTime. */
export default async function CommonTimeHomePage() {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    let items: CommonTimeSummary[] | null = null
    if (user.uid !== null) {
        items = await listOwnedCommonTimes({ uid: user.uid, email: user.email }).catch((error: unknown) => {
            platform.error("MeetCat CommonTime list failed to load:", error)
            return null
        })
    }

    const newButton = (
        <Button asChild>
            <HapticLink href="/platform/meetcat/common-time/new">
                <Plus className="size-4" aria-hidden />
                New CommonTime
            </HapticLink>
        </Button>
    )

    return (
        <>
            <FreshOnReturn renderedAt={Date.now()} />
            <CommonTimeTitle back={BACK_TO_MEETCAT} />
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                    <div>
                        <h2 className="!text-left !text-xl font-bold">My CommonTimes</h2>
                        <p className="text-sm text-muted-foreground">The ones you made in the last 90 days.</p>
                    </div>
                    {/* Desktop: top right. Mobile: the sticky bar below. */}
                    <div className="hidden sm:block">{newButton}</div>
                </div>

                {items === null ? (
                    <MeetCatMessage mascot="missing" title="Your CommonTimes didn't load" body="Reload the page in a minute." />
                ) : items.length === 0 ? (
                    <MeetCatMessage
                        title="No CommonTimes in the last 90 days"
                        body="Make one, send the link, and everyone marks when they're free."
                        action={newButton}
                    />
                ) : (
                    <CommonTimeList items={items} />
                )}
            </div>

            {items !== null && items.length > 0 && (
                <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:hidden">
                    <Button asChild className="w-full">
                        <HapticLink href="/platform/meetcat/common-time/new">
                            <Plus className="size-4" aria-hidden />
                            New CommonTime
                        </HapticLink>
                    </Button>
                </div>
            )}
        </>
    )
}
