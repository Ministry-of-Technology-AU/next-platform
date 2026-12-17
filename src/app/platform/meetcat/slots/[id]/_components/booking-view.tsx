"use client"

import { useMemo, useState, type FormEvent, type ReactNode } from "react"
import Image from "next/image"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ChevronLeft, Eye, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { TourStep } from "@/components/guided-tour"
import { TourManager } from "../../../_components/tour-manager"
import { Button } from "@/components/ui/button"
import { haptic } from "@/lib/haptics"
import { HapticLink } from "../../../_components/haptic-link"
import { IconButton } from "../../../_components/icon-button"
import type { Answers, Booking, FreeSlot, MeetCatStatus, PublicSlotsPage, SlotsAvailabilityResponse } from "../../../types"
import { checkAnswers, formatIstDay, formatIstTime, slotsByDay } from "../../../utils"
import { BookingFields } from "../../_components/booking/booking-fields"
import { BookingHeader } from "../../_components/booking/booking-header"
import { DayStrip } from "../../_components/booking/day-strip"
import { TimeChips } from "../../_components/booking/time-chips"
import { CancelBookingDialog, type CancelTarget } from "../../_components/cancel-booking-dialog"
import { slotsPaths } from "../../_components/slots-title"
import { BookingConfirmation } from "./booking-confirmation"

const DAY_MS = 24 * 60 * 60 * 1000
/** The availability route's widest range: 31 days. */
const WINDOW_MS = 31 * DAY_MS
const FORM_ID = "slots-booking-form"
/** How long a taken chip fades before the list refreshes. */
const FADE_MS = 200

export interface BookingViewProps {
    page: PublicSlotsPage
    viewerEmail: string
    isOwner: boolean
    /** Null when the owner's calendar couldn't be read: booking is paused. */
    initial: { slots: FreeSlot[]; myBookings: Booking[] } | null
    /** End of the range loaded so far, ISO. */
    loadedUntil: string
}

type ApiBody<T> = { data?: T; error?: string; code?: string; fieldId?: string } | null

const iso = (ms: number) => new Date(ms).toISOString()
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Screen 8's body: header, the booker's own bookings, then the picker or whichever state applies. */
export function BookingView({ page, viewerEmail, isOwner, initial, loadedUntil: initialUntil }: BookingViewProps) {
    const reduceMotion = useReducedMotion()
    const [slots, setSlots] = useState<FreeSlot[]>(initial?.slots ?? [])
    const [myBookings, setMyBookings] = useState<Booking[]>(initial?.myBookings ?? [])
    const [status, setStatus] = useState<MeetCatStatus>(page.status)
    const [calendarDown, setCalendarDown] = useState(initial === null)
    const [loadedUntil, setLoadedUntil] = useState(initialUntil)
    const [loadingMore, setLoadingMore] = useState(false)

    const [day, setDay] = useState<string | null>(null)
    const [slot, setSlot] = useState<string | null>(null)
    const [answers, setAnswers] = useState<Answers>({})
    const [invalidId, setInvalidId] = useState<string | null>(null)
    const [submitting, setSubmitting] = useState(false)
    const [leaving, setLeaving] = useState<string | null>(null)
    const [booked, setBooked] = useState<{ booking: Booking; venue: string | null } | null>(null)
    const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null)

    const days = useMemo(() => slotsByDay(slots), [slots])
    // Fall back to the first day when the chosen one has no free times left.
    const activeDay = days.find((d) => d.day === day) ?? days[0] ?? null
    const activeSlot = activeDay?.slots.find((s) => s.start === slot) ?? null

    const pageEnd = Date.parse(`${page.endDate}T00:00:00+05:30`) + DAY_MS
    const hasMore = Date.parse(loadedUntil) < pageEnd
    const limitReached = myBookings.length >= page.maxPerPerson

    /** One window of free times. "calendar" means the owner's calendar can't be read. */
    const fetchWindow = async (from: string, to: string): Promise<SlotsAvailabilityResponse | "calendar" | null> => {
        try {
            const query = new URLSearchParams({ from, to })
            const response = await fetch(`/api/platform/meetcat/slots/${page.uid}/availability?${query}`, { cache: "no-store" })
            const body = (await response.json().catch(() => null)) as ApiBody<SlotsAvailabilityResponse>
            if (response.ok && body?.data) return body.data
            if (body?.code === "calendar_unavailable") return "calendar"
            toast.error(body?.error ?? "Free times didn't load. Reload the page in a minute.")
            return null
        } catch (error) {
            platform.error("MeetCat Slots: availability failed", error)
            toast.error("Free times didn't load. Check your connection and reload.")
            return null
        }
    }

    /** Back to the first window, fresh: after a refusal, a booking or a cancellation. */
    const refresh = async () => {
        const now = Date.now()
        const to = iso(now + WINDOW_MS)
        const result = await fetchWindow(iso(now), to)
        if (result === "calendar") return setCalendarDown(true)
        if (!result) return
        setCalendarDown(false)
        setSlots(result.slots)
        setMyBookings(result.myBookings)
        setStatus(result.page.status)
        setLoadedUntil(to)
    }

    const loadLater = async () => {
        void haptic.tap()
        setLoadingMore(true)
        const from = loadedUntil
        const to = iso(Date.parse(from) + WINDOW_MS)
        const result = await fetchWindow(from, to)
        setLoadingMore(false)
        if (result === "calendar") return setCalendarDown(true)
        if (!result) return
        setSlots((prev) => {
            const known = new Set(prev.map((s) => s.start))
            return [...prev, ...result.slots.filter((s) => !known.has(s.start))]
        })
        setLoadedUntil(to)
        if (result.slots.length === 0) toast("No free times in that stretch", { description: "Try the next one, if there is one." })
    }

    const book = async (event: FormEvent) => {
        event.preventDefault()
        if (!activeSlot || submitting) return
        const chosen = activeSlot

        // Same check the route runs, so a missed question is caught before the round trip.
        const check = checkAnswers(page.fields, answers)
        if (!check.ok) {
            void haptic.error()
            setInvalidId(check.fieldId)
            toast.error(check.message)
            return
        }

        void haptic.press()
        setSubmitting(true)
        setInvalidId(null)
        try {
            const response = await fetch(`/api/platform/meetcat/slots/${page.uid}/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ start: chosen.start, answers: check.answers }),
            })
            const body = (await response.json().catch(() => null)) as ApiBody<Booking>
            if (response.ok && body?.data) {
                const booking = body.data
                void haptic.confirm()
                setBooked({ booking, venue: chosen.venue })
                setMyBookings((prev) => [...prev, booking])
                setSlots((prev) => prev.filter((s) => s.start !== chosen.start))
                setSlot(null)
                setAnswers({})
                window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" })
                return
            }

            void haptic.error()
            const message = body?.error ?? "Couldn't book that time. Try again in a minute."
            toast.error(message)
            switch (body?.code) {
                case "slot_unavailable":
                    // The chip fades, then the list comes back without it.
                    setLeaving(chosen.start)
                    setSlot(null)
                    await Promise.all([wait(FADE_MS), refresh()])
                    setLeaving(null)
                    break
                case "limit_reached":
                case "closed":
                    await refresh()
                    break
                case "calendar_unavailable":
                    setCalendarDown(true)
                    break
                case "invalid_answer":
                    setInvalidId(body.fieldId ?? null)
                    break
            }
        } catch (error) {
            platform.error("MeetCat Slots: booking failed", error)
            void haptic.error()
            toast.error("Couldn't book that time. Check your connection and try again.")
        } finally {
            setSubmitting(false)
        }
    }

    const laterButton = (
        <Button variant="ghost" size="sm" className="self-start text-muted-foreground" disabled={loadingMore} onClick={() => void loadLater()}>
            {loadingMore && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Show dates after {formatIstDay(iso(Date.parse(loadedUntil) - 1), "d MMM")}
        </Button>
    )

    /** The right column when there's nothing to pick: why, and what to do. */
    const notice = (title: string, body: string, action?: ReactNode) => (
        <div className="flex h-full flex-col items-center justify-center gap-3 py-8 text-center">
            <Image src="/mascot.png" alt="" width={120} height={120} className="h-auto w-20 opacity-90" />
            <p className="font-semibold">{title}</p>
            <p className="max-w-xs text-sm text-muted-foreground">{body}</p>
            {action}
        </div>
    )

    const time = activeSlot ? formatIstTime(activeSlot.start) : ""
    const slide = (direction: 1 | -1) => ({
        initial: { opacity: 0, x: reduceMotion ? 0 : 12 * direction },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: reduceMotion ? 0 : -12 * direction },
        transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const },
    })

    const panel = () => {
        if (booked) {
            return (
                <BookingConfirmation
                    booking={booked.booking}
                    venue={booked.venue}
                    email={viewerEmail}
                    canBookMore={!limitReached && status === "active"}
                    onBookAnother={() => setBooked(null)}
                    onCancel={() => setCancelTarget({ uid: booked.booking.uid, pageUid: page.uid, start: booked.booking.start })}
                />
            )
        }
        if (status === "closed") return notice("This page is closed", "It isn't taking bookings any more. Ask the host if they have another one.")
        if (status === "paused") return notice("Not taking bookings right now", "The host paused this page. Check back later.")
        if (calendarDown) {
            return notice(
                "Booking is paused",
                "The host's calendar isn't connected right now, so free times can't be checked.",
                <Button variant="outline" size="sm" onClick={() => void refresh()}>
                    Try again
                </Button>,
            )
        }
        if (limitReached) {
            return notice(
                "You've booked all you can here",
                `This page allows ${page.maxPerPerson === 1 ? "one booking" : `${page.maxPerPerson} bookings`} per person. Cancel one to pick another time.`,
            )
        }
        if (activeDay === null) {
            return notice(
                "No free times right now",
                hasMore ? "Nothing is free in the next few weeks. Later dates may have room." : "Every time is booked or has passed. Check back later.",
                hasMore ? laterButton : undefined,
            )
        }

        return (
            <AnimatePresence mode="wait" initial={false}>
                {activeSlot ? (
                    <motion.form key="details" id={FORM_ID} noValidate onSubmit={(event) => void book(event)} className="flex flex-col gap-5" {...slide(1)}>
                        <div className="flex items-start gap-2">
                            <IconButton type="button" label="Back to times" className="-ml-2 shrink-0" onClick={() => setSlot(null)}>
                                <ChevronLeft className="size-4" aria-hidden />
                            </IconButton>
                            <div className="min-w-0">
                                <p className="font-semibold">{formatIstDay(activeSlot.start, "EEEE d MMMM")}</p>
                                <p className="text-sm text-muted-foreground">
                                    {time} to {formatIstTime(activeSlot.end)}
                                    {activeSlot.venue && ` · ${activeSlot.venue}`}
                                </p>
                            </div>
                        </div>
                        {page.fields.length > 0 && (
                            <BookingFields
                                idPrefix="book"
                                fields={page.fields}
                                values={answers}
                                invalidId={invalidId}
                                onChange={(id, value) => {
                                    setAnswers((prev) => ({ ...prev, [id]: value }))
                                    if (id === invalidId) setInvalidId(null)
                                }}
                            />
                        )}
                        <div className="flex flex-col gap-2 max-lg:hidden">
                            <Button type="submit" size="lg" disabled={submitting}>
                                {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                                Book {time}
                            </Button>
                            <p className="text-center text-xs text-muted-foreground">
                                The invite goes to <span className="break-all">{viewerEmail}</span>
                            </p>
                        </div>
                    </motion.form>
                ) : (
                    <motion.section key="times" aria-label="Pick a time" className="flex flex-col gap-6" {...slide(-1)}>
                        <TourManager screen="booking" />
                        <TourStep id="meetcat-book-day" order={0} title="Choose a day" content="Only dates with free times appear here. Swipe or use the arrow keys to see more days.">
                            <DayStrip
                                days={days.map((d) => ({ key: d.day, count: d.slots.length }))}
                                value={activeDay.day}
                                onChange={(key) => {
                                    setDay(key)
                                    setInvalidId(null)
                                }}
                            />
                        </TourStep>
                        <TourStep id="meetcat-book-time" order={1} title="Choose a time" content="Times are in India Standard Time. Pick one to review the details and answer any questions. Press Book to confirm and receive a calendar invite.">
                            <TimeChips
                                slots={activeDay.slots}
                                capacity={page.capacity}
                                selected={null}
                                leaving={leaving}
                                onSelect={(start) => {
                                    setSlot(start)
                                    setInvalidId(null)
                                }}
                            />
                        </TourStep>
                        {hasMore && laterButton}
                    </motion.section>
                )}
            </AnimatePresence>
        )
    }

    const showMine = myBookings.length > 0
    return (
        <div className="flex flex-col gap-3">
            {isOwner && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                    <Eye className="size-4" aria-hidden />
                    This is your page, as people see it.
                    <HapticLink href={slotsPaths(page).manage} className="font-medium text-foreground underline-offset-4 hover:underline">
                        Manage bookings
                    </HapticLink>
                </p>
            )}

            <div className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
                <aside className="flex flex-col gap-6 border-b border-border p-5 sm:p-6 lg:border-r lg:border-b-0">
                    <BookingHeader
                        title={page.title}
                        host={page.host}
                        durationMin={page.durationMin}
                        capacity={page.capacity}
                        venue={page.venue}
                        description={page.disclaimer ?? ""}
                    />
                    {showMine && (
                        <section aria-labelledby="my-bookings-here" className="flex flex-col gap-2 border-t border-border pt-5">
                            <p id="my-bookings-here" className="text-[0.7rem] font-medium tracking-wider text-muted-foreground uppercase">
                                {myBookings.length === 1 ? "Your booking" : "Your bookings"}
                            </p>
                            <ul className="flex flex-col gap-1">
                                {myBookings.map((booking) => (
                                    <li key={booking.uid} className="flex items-center justify-between gap-2 text-sm">
                                        <span className="tabular-nums">
                                            {formatIstDay(booking.start)}, {formatIstTime(booking.start)}
                                        </span>
                                        <button
                                            type="button"
                                            className="rounded px-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                            onClick={() => {
                                                void haptic.warn()
                                                setCancelTarget({ uid: booking.uid, pageUid: page.uid, start: booking.start })
                                            }}
                                        >
                                            Cancel
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </aside>
                <div className="min-h-[26rem] min-w-0 p-5 sm:p-6">{panel()}</div>
            </div>

            {activeSlot && !booked && !limitReached && !calendarDown && status === "active" && (
                <div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
                    <Button type="submit" form={FORM_ID} size="lg" disabled={submitting} className="w-full">
                        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                        Book {time}
                    </Button>
                </div>
            )}

            <CancelBookingDialog
                target={cancelTarget}
                onClose={() => setCancelTarget(null)}
                onCancelled={(target) => {
                    setCancelTarget(null)
                    setMyBookings((prev) => prev.filter((b) => b.uid !== target.uid))
                    if (booked?.booking.uid === target.uid) setBooked(null)
                    void refresh()
                }}
            />
        </div>
    )
}
