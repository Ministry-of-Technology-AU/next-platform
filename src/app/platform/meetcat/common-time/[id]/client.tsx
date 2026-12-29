"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { CalendarPlus, CalendarSync, Loader2, Pencil, Trophy, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { TourStep } from "@/components/guided-tour"
import { haptic } from "@/lib/haptics"
import { HapticLink } from "../../_components/haptic-link"
import { ShareLink } from "../../_components/share-link"
import { TimeGrid } from "../../_components/time-grid"
import type { TimeTableDraft, TimeTableGrid } from "../../types"
import {
    availabilityByCell,
    bestTimes,
    calendarInviteUrl,
    cellKeysToSlots,
    columnHeading,
    columnsForGrid,
    describeSchedule,
    displayName,
    slotsToCellKeys,
    timeLabelsFor,
} from "../../utils"

export interface CommonTimePollData {
    uid: string
    slug: string | null
    title: string
    grid: TimeTableGrid
    isOwner: boolean
}

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((k) => b.has(k))

/** A CommonTime as respondents see it: the grid, the best times so far, and who has answered. */
export function CommonTimePoll({ data, me }: { data: CommonTimePollData; me: string }) {
    const router = useRouter()
    const { grid } = data
    const path = `/platform/meetcat/common-time/${data.slug ?? data.uid}`

    const savedMine = useMemo(() => slotsToCellKeys(grid.blockedTimes[me] ?? [], grid.dateMode), [grid, me])
    const [mine, setMine] = useState<Set<string>>(() => new Set(savedMine))
    const [saving, setSaving] = useState(false)

    // A refresh after saving brings new data; adopt it when nothing is unsaved.
    useEffect(() => setMine(new Set(savedMine)), [savedMine])

    const columns = useMemo(() => columnsForGrid(grid), [grid])
    const labels = timeLabelsFor(grid.slotMode, grid.customSlotDuration)
    const others = useMemo(() => availabilityByCell(grid.blockedTimes, grid.dateMode, me), [grid, me])
    const best = useMemo(() => bestTimes(others, mine, me, grid.dateMode), [others, mine, me, grid.dateMode])
    const dirty = !sameSet(mine, savedMine)

    const people = useMemo(() => {
        const answered = new Set(Object.entries(grid.blockedTimes).filter(([, s]) => s.length > 0).map(([email]) => email))
        const everyone = new Set([...grid.users.filter((u) => u.includes("@")), ...answered])
        return [...everyone].map((email) => ({ email, answered: answered.has(email) })).sort((a, b) => Number(b.answered) - Number(a.answered))
    }, [grid])

    const save = useCallback(async () => {
        if (saving) return
        void haptic.press()
        setSaving(true)
        try {
            const timetable: TimeTableDraft = {
                title: data.title,
                grid: { ...grid, blockedTimes: { [me]: cellKeysToSlots(mine, grid.dateMode, grid.slotMode) } },
            }
            const response = await fetch(`/api/platform/meetcat/common-time/${data.uid}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ timetable, isAvailabilityUpdate: true }),
            })
            if (!response.ok) {
                const result = (await response.json().catch(() => null)) as { error?: string } | null
                void haptic.error()
                toast.error(result?.error ?? "Couldn't save your times. Try again in a minute.")
                return
            }
            void haptic.confirm()
            toast.success("Your times are saved")
            router.refresh()
        } catch (error) {
            platform.error("CommonTime: save failed", error)
            void haptic.error()
            toast.error("Couldn't save your times. Check your connection and try again.")
        } finally {
            setSaving(false)
        }
    }, [data.title, data.uid, grid, me, mine, router, saving])

    // Ctrl/Cmd+Enter saves.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && dirty) {
                event.preventDefault()
                void save()
            }
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [dirty, save])

    const openInvite = (column: string, label: string, invitees: string[]) => {
        void haptic.press()
        window.open(calendarInviteUrl({ title: data.title, column, label, dateMode: grid.dateMode, invitees }), "_blank", "noopener")
    }

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                    <h2 className="!text-left !text-2xl font-bold">{data.title}</h2>
                    <p className="text-sm text-muted-foreground">{describeSchedule(grid)}</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1 sm:max-w-md">
                        <ShareLink path={path} />
                    </div>
                    <div className="flex gap-2">
                        {data.isOwner && (
                            <Button asChild variant="outline">
                                <HapticLink href={`${path}/edit`}>
                                    <Pencil className="size-4" aria-hidden />
                                    Edit
                                </HapticLink>
                            </Button>
                        )}
                        <Tooltip>
                            <TooltipTrigger asChild>
                                {/* Disabled buttons don't fire pointer events, so the span carries the tooltip. */}
                                <span tabIndex={0} className="inline-flex rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                                    <Button variant="outline" disabled aria-describedby="sync-soon">
                                        <CalendarSync className="size-4" aria-hidden />
                                        Sync my schedule
                                    </Button>
                                </span>
                            </TooltipTrigger>
                            <TooltipContent id="sync-soon">Coming soon</TooltipContent>
                        </Tooltip>
                    </div>
                </div>
            </header>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <TourStep
                    id="commontime-grid"
                    title="Mark when you're free"
                    content="Drag across the grid to mark your times, then press Save. Darker cells suit more people."
                    order={1}
                    position="bottom"
                    className="min-w-0"
                >
                    <div className="flex min-w-0 flex-col gap-3">
                        <TimeGrid
                            columns={columns}
                            labels={labels}
                            dateMode={grid.dateMode}
                            selected={mine}
                            onSelectedChange={setMine}
                            others={others}
                            label={`${data.title}: mark when you're free`}
                        />
                        <div className="sticky bottom-0 z-20 -mx-4 flex items-center justify-end gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                            <span aria-live="polite" className="text-sm text-muted-foreground">
                                {dirty ? "Unsaved changes" : savedMine.size ? "Saved" : ""}
                            </span>
                            <Button onClick={() => void save()} disabled={saving || !dirty}>
                                {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
                                {saving ? "Saving…" : "Save my times"}
                            </Button>
                        </div>
                    </div>
                </TourStep>

                <div className="flex min-w-0 flex-col gap-4">
                    <TourStep
                        id="commontime-invites"
                        title="Best times"
                        content="The times most people can make show up here. Press Invite to open a Google Calendar event with everyone who's free."
                        order={2}
                    >
                        <Card>
                            <CardContent className="flex flex-col gap-3 p-4">
                                <p className="flex items-center gap-2 text-sm font-semibold">
                                    <Trophy className="size-4" aria-hidden /> Best times
                                </p>
                                {best.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Nobody has marked a time yet.</p>
                                ) : (
                                    <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                                        {best.map((slot) => {
                                            const heading = columnHeading(slot.column, grid.dateMode)
                                            return (
                                                <li key={slot.key} className="flex items-center justify-between gap-2 rounded-md border border-border bg-primary/5 px-3 py-2">
                                                    <div className="min-w-0 text-sm">
                                                        <p className="font-semibold">
                                                            {heading.top} {heading.bottom}
                                                        </p>
                                                        <p className="text-muted-foreground">{slot.label}</p>
                                                        <p className="text-xs">
                                                            {slot.people.length} {slot.people.length === 1 ? "person" : "people"}
                                                        </p>
                                                    </div>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => openInvite(slot.column, slot.label, slot.people)}
                                                        aria-label={`Invite everyone free on ${heading.top} ${heading.bottom ?? ""} at ${slot.label}`}
                                                    >
                                                        <CalendarPlus className="size-4" aria-hidden />
                                                        Invite
                                                    </Button>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </CardContent>
                        </Card>
                    </TourStep>

                    <TourStep id="commontime-people" title="People" content="Everyone who has opened this CommonTime, and whether they've marked their times." order={3}>
                        <Card>
                            <CardContent className="flex flex-col gap-3 p-4">
                                <p className="flex items-center justify-between text-sm font-semibold">
                                    <span className="flex items-center gap-2">
                                        <Users className="size-4" aria-hidden /> People
                                    </span>
                                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{people.length}</span>
                                </p>
                                {people.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Send the link. People show up here once they open it.</p>
                                ) : (
                                    <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                                        {people.map((person) => (
                                            <li key={person.email} className="flex items-center justify-between gap-2 text-sm">
                                                <div className="min-w-0">
                                                    <p className="font-medium">{person.email === me ? "You" : displayName(person.email)}</p>
                                                    <p className="truncate text-xs text-muted-foreground">{person.email}</p>
                                                </div>
                                                <span className="shrink-0 text-xs text-muted-foreground">{person.answered ? "Answered" : "Not yet"}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </CardContent>
                        </Card>
                    </TourStep>
                </div>
            </div>
        </div>
    )
}
