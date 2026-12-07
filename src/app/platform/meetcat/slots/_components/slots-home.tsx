"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { haptic } from "@/lib/haptics"
import { copyLink } from "../../_components/copy-link"
import { HapticLink } from "../../_components/haptic-link"
import { useBareKey } from "../../_components/use-bare-key"
import type { SlotsListResponse, SlotsSummary } from "../../types"
import { formatIstDay, formatIstTime } from "../../utils"
import { CancelBookingDialog } from "./cancel-booking-dialog"
import { SLOTS_HOME, slotsPaths } from "./slots-title"
import { SlotsPageCard } from "./slots-page-card"

type MyBooking = SlotsListResponse["bookings"][number]

interface SlotsHomeProps {
    pages: SlotsSummary[]
    bookings: MyBooking[]
    /** Shown in place of the pages list when there are none (the connect card or the empty state). */
    pagesFallback: ReactNode
    /** False until the calendar is connected: "n" does nothing. */
    newEnabled: boolean
    /** Next to the "My pages" heading from `sm` up (phones get a sticky bar instead). */
    pagesAction: ReactNode
}

function isEnded(item: SlotsSummary, todayKey: string): boolean {
    return item.status === "closed" || item.endDate < todayKey
}

function SectionHeading({ id, title, count }: { id: string; title: string; count?: number }) {
    return (
        <h2 id={id} className="!text-left !text-xl font-bold">
            {title}
            {count !== undefined && count > 0 && <span className="ml-2 text-base font-normal text-muted-foreground">{count}</span>}
        </h2>
    )
}

/**
 * Screen 5 body. Desktop: "My pages" and "My bookings" side by side. Phones: the same two as
 * tabs. Both panels render once; CSS decides whether the tabs or the columns show.
 */
export function SlotsHome({ pages, bookings, pagesFallback, newEnabled, pagesAction }: SlotsHomeProps) {
    const router = useRouter()
    const [cancelling, setCancelling] = useState<MyBooking | null>(null)
    const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
    const [tab, setTab] = useState("pages")

    useBareKey("n", () => router.push(`${SLOTS_HOME}/new`), newEnabled)

    const todayKey = format(new Date(), "yyyy-MM-dd")
    const open = pages.filter((p) => !isEnded(p, todayKey))
    const ended = pages.filter((p) => isEnded(p, todayKey))
    const visibleBookings = bookings.filter((b) => !hidden.has(b.uid))

    const card = (item: SlotsSummary) => (
        <li key={item.uid} className="h-full">
            <SlotsPageCard item={item} ended={isEnded(item, todayKey)} onCopyLink={(i) => void copyLink(slotsPaths(i).book)} />
        </li>
    )

    const pagesPanel = (
        <section aria-labelledby="slots-pages" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
                <SectionHeading id="slots-pages" title="My pages" count={pages.length} />
                {pagesAction && <div className="hidden sm:block">{pagesAction}</div>}
            </div>
            {pages.length === 0 ? (
                pagesFallback
            ) : (
                <div className="flex flex-col gap-8">
                    {open.length > 0 && <ul className="grid auto-rows-fr items-stretch gap-4 sm:grid-cols-2">{open.map(card)}</ul>}
                    {ended.length > 0 && (
                        <div className="flex flex-col gap-3">
                            <h3 className="!text-left !text-sm font-semibold tracking-wide text-muted-foreground uppercase">Ended or closed</h3>
                            <ul className="grid auto-rows-fr items-stretch gap-4 sm:grid-cols-2">{ended.map(card)}</ul>
                        </div>
                    )}
                </div>
            )}
        </section>
    )

    const bookingsPanel = (
        <section aria-labelledby="slots-bookings" className="flex flex-col gap-4">
            <SectionHeading id="slots-bookings" title="My bookings" count={visibleBookings.length} />
            {visibleBookings.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                    Times you book on other people&apos;s Slots pages show up here.
                </p>
            ) : (
                <ul className="flex flex-col gap-3">
                    {visibleBookings.map((booking) => (
                        <li key={booking.uid} className="flex items-center gap-4 rounded-xl border border-border bg-card p-4">
                            <div className="min-w-0 flex-1">
                                <HapticLink
                                    href={slotsPaths({ uid: booking.pageUid, slug: booking.pageSlug }).book}
                                    className="line-clamp-1 font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                >
                                    {booking.pageTitle || "Slots page"}
                                </HapticLink>
                                <p className="text-sm text-muted-foreground">
                                    {formatIstDay(booking.start)}, {formatIstTime(booking.start)} to {formatIstTime(booking.end)}
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                className="shrink-0"
                                onClick={() => {
                                    void haptic.warn()
                                    setCancelling(booking)
                                }}
                            >
                                Cancel
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )

    return (
        <>
            <Tabs
                value={tab}
                onValueChange={(value) => {
                    void haptic.select()
                    setTab(value)
                }}
                className="gap-4 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-8"
            >
                <TabsList className="h-11 w-full lg:hidden">
                    <TabsTrigger value="pages">My pages</TabsTrigger>
                    <TabsTrigger value="bookings">My bookings</TabsTrigger>
                </TabsList>
                {/* Mounted always: on desktop both show as columns, and the hidden one keeps its state on phones. */}
                <TabsContent value="pages" forceMount className="data-[state=inactive]:hidden lg:data-[state=inactive]:block">
                    {pagesPanel}
                </TabsContent>
                <TabsContent value="bookings" forceMount className="data-[state=inactive]:hidden lg:data-[state=inactive]:block">
                    {bookingsPanel}
                </TabsContent>
            </Tabs>

            <CancelBookingDialog
                target={cancelling}
                onClose={() => setCancelling(null)}
                onCancelled={(booking) => {
                    setHidden((prev) => new Set(prev).add(booking.uid))
                    setCancelling(null)
                    router.refresh()
                }}
            />
        </>
    )
}
