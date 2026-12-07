import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getAuthenticatedUser } from "@/lib/auth"
import { checkRateLimit } from "@/lib/rate-limit"
import { HapticLink } from "../../_components/haptic-link"
import { MeetCatMessage } from "../../_components/meetcat-message"
import { isInvited, isPageOwner } from "../../_server/access"
import { MAX_RANGE_DAYS, SLOTS_VIEW_LIMIT, availableSlots, slotsViewKey } from "../../_server/availability"
import { publicBooking } from "../../_server/bookings"
import { getSlotsPage, publicPage } from "../../_server/slots"
import type { MeetCatIdPageProps } from "../../types"
import { BackLink } from "../../_components/back-link"
import { BACK_TO_SLOTS, SLOTS_HOME } from "../_components/slots-title"
import { BookingView, type BookingViewProps } from "./_components/booking-view"

export const dynamic = "force-dynamic"

const WINDOW_MS = MAX_RANGE_DAYS * 24 * 60 * 60 * 1000

type Loaded = { kind: "ready"; props: Omit<BookingViewProps, "viewerEmail"> } | { kind: "missing" | "not_invited" | "busy" | "failed" }

/**
 * Loads what the booker sees for the first 31 days: the page, its free times, and their own
 * bookings on it. Later dates load on demand through the availability route.
 */
async function load(id: string, viewer: { uid: number; email: string }): Promise<Loaded> {
    try {
        if (!checkRateLimit(slotsViewKey(viewer.uid), SLOTS_VIEW_LIMIT).ok) return { kind: "busy" }

        const page = await getSlotsPage(id)
        if (!page) return { kind: "missing" }
        const isOwner = isPageOwner(page, viewer)
        if (!isOwner && !isInvited(page, viewer.email)) return { kind: "not_invited" }

        const now = Date.now()
        const window = { from: new Date(now).toISOString(), to: new Date(now + WINDOW_MS).toISOString() }
        const result = await availableSlots(page, viewer.email, window)
        return {
            kind: "ready",
            props: {
                page: publicPage(page),
                isOwner,
                initial: result.ok ? { slots: result.slots, myBookings: result.mine.map(publicBooking) } : null,
                loadedUntil: window.to,
            },
        }
    } catch (error) {
        platform.error("MeetCat Slots booking page failed to load:", error)
        return { kind: "failed" }
    }
}

const MESSAGES: Record<Exclude<Loaded["kind"], "ready">, { title: string; body: string }> = {
    missing: { title: "Slots page not found", body: "It doesn't exist, or the link is wrong. Ask whoever shared it for a fresh link." },
    not_invited: { title: "This page is invite-only", body: "Only the people the host listed can book here, and your email isn't one of them. Ask the host to add you." },
    busy: { title: "That's a lot of reloads", body: "Give it a minute, then reload the page." },
    failed: { title: "This page didn't load", body: "Reload the page in a minute." },
}

/** Screen 8: pick a day, then a time, answer the questions, book. */
export default async function BookSlotsPage({ params }: MeetCatIdPageProps) {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    const { id } = await params
    const loaded = user.uid === null ? ({ kind: "failed" } as const) : await load(decodeURIComponent(id), { uid: user.uid, email: user.email })

    if (loaded.kind !== "ready") {
        const message = MESSAGES[loaded.kind]
        return (
            <>
                <BackLink {...BACK_TO_SLOTS} />
                <MeetCatMessage
                    mascot={loaded.kind === "busy" || loaded.kind === "failed" ? "empty" : "missing"}
                    title={message.title}
                    body={message.body}
                    action={
                        <Button asChild variant="outline">
                            <HapticLink href={SLOTS_HOME}>Go to my Slots</HapticLink>
                        </Button>
                    }
                />
            </>
        )
    }

    return (
        <>
            {/* No tool title here: the booking card is the page (PRD §4, screen 8). */}
            <BackLink {...BACK_TO_SLOTS} />
            <div className="mx-auto w-full max-w-5xl">
                <BookingView {...loaded.props} viewerEmail={user.email} />
            </div>
        </>
    )
}
