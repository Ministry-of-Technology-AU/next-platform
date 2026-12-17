"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"
import { AlertTriangle, ChevronDown } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { haptic } from "@/lib/haptics"
import { calendarConnectUrl } from "@/app/platform/profile/_components/calendar-connect"
import { ChoiceGroup } from "../../../_components/choice-group"
import { HapticLink } from "../../../_components/haptic-link"
import { useSlugCheck } from "../../../_components/use-slug-check"
import { WizardShell, type WizardStep } from "../../../_components/wizard/wizard-shell"
import { useLocalDraft } from "../../../_components/wizard/use-local-draft"
import { SLOTS_BUFFERS, SLOTS_DURATIONS, SlugSchema, type SlotsConfigInput } from "../../../schema"
import type { FreeSlot, SlotsVenue } from "../../../types"
import {
    MAX_DATE_COLUMNS,
    WEEKDAY_SHORT,
    capacityLabel,
    cellKeysToSlots,
    dateColumns,
    dateFromKey,
    durationLabel,
    formatDayKey,
    formatIstDay,
    formatIstTime,
    generateSlots,
    parseEmailList,
    splitCellKey,
} from "../../../utils"
import { venueText } from "../booking/booking-header"
import { BookingPreview } from "../booking/booking-preview"
import { SLOTS_HOME, slotsPaths } from "../slots-title"
import { AvailabilityEditor } from "./availability-editor"
import {
    CHOICE_TYPES,
    DraftSchema,
    asBuffer,
    asDuration,
    draftFromPage,
    emptyDraft,
    fieldsFromDraft,
    optionsOf,
    overridesFromDraft,
    toInt,
    type Draft,
    type SlotsWizardInitial,
} from "./draft"
import { OverridesEditor } from "./overrides-editor"
import { QuestionEditor } from "./question-editor"

interface SlotsWizardProps {
    /** The creator's name, as bookers will see it. */
    host: string
    /** Present when editing an existing page. */
    initial?: SlotsWizardInitial
}

const DRAFT_KEY = "meetcat:slots:new:v1"
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const MAX_INVITEES = 50
const MAX_ACCESS = 2000
const MAX_CAPACITY = 500

/** Compact, equal-width options for short values (durations, buffers): one row on desktop. */
function CompactChoice<T extends string>({
    value,
    onChange,
    options,
    labelledBy,
}: {
    value: T
    onChange: (value: T) => void
    options: readonly { value: T; label: string }[]
    labelledBy: string
}) {
    return (
        <ToggleGroup
            type="single"
            variant="outline"
            value={value}
            aria-labelledby={labelledBy}
            onValueChange={(next) => {
                const match = options.find((o) => o.value === next)
                if (!match) return
                void haptic.select()
                onChange(match.value)
            }}
            className="grid w-full auto-rows-fr grid-cols-4 gap-2 shadow-none sm:flex"
        >
            {options.map((option) => (
                <ToggleGroupItem
                    key={option.value}
                    value={option.value}
                    className="min-h-11 flex-1 rounded-md border first:rounded-md last:rounded-md data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-foreground data-[variant=outline]:border-l"
                >
                    {option.label}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    )
}

function EmailCount({ id, emails, invalid, max, empty }: { id: string; emails: number; invalid: string[]; max: number; empty: string }) {
    return (
        <p id={id} aria-live="polite" className="text-xs text-muted-foreground">
            {invalid.length > 0 ? (
                <span className="text-destructive">Not an email: {invalid.slice(0, 3).join(", ")}{invalid.length > 3 ? ` and ${invalid.length - 3} more` : ""}</span>
            ) : emails > max ? (
                <span className="text-destructive">That&apos;s {emails}. The most is {max}.</span>
            ) : emails > 0 ? (
                `${emails} email${emails === 1 ? "" : "s"}`
            ) : (
                empty
            )}
        </p>
    )
}

/** Create (or edit) a Slots page in six steps (PRD §4, screen 6). */
export function SlotsWizard({ host, initial }: SlotsWizardProps) {
    const router = useRouter()
    const editing = initial !== undefined
    const [draft, setDraft] = useState<Draft>(() => (initial ? draftFromPage(initial) : emptyDraft()))
    const [painted, setPainted] = useState<Set<string>>(() => new Set(initial ? draftFromPage(initial).painted : []))
    const [submitting, setSubmitting] = useState(false)

    const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

    const { clear } = useLocalDraft<Draft>(
        editing ? null : DRAFT_KEY,
        useMemo(() => ({ ...draft, painted: [...painted] }), [draft, painted]),
        (raw) => {
            const parsed = DraftSchema.safeParse(raw)
            return parsed.success ? parsed.data : null
        },
        (saved) => {
            setDraft(saved)
            setPainted(new Set(saved.painted))
        },
    )

    // ── Derived ─────────────────────────────────────────────────────────────
    const durationMin = asDuration(draft.duration)
    const bufferMin = asBuffer(draft.buffer)
    const groupSize = toInt(draft.groupSize)
    const capacity = draft.group ? (groupSize ?? 2) : 1
    const minNotice = toInt(draft.minNotice)
    const maxPerPerson = toInt(draft.maxPerPerson)

    const columns = useMemo(() => {
        const all = dateColumns(draft.startKey, draft.endKey)
        return draft.weekdays.length ? all.filter((c) => draft.weekdays.includes(format(parseISO(c), "eee"))) : all
    }, [draft.startKey, draft.endKey, draft.weekdays])

    // Only cells on the current grid count; others come back if the dates change back.
    const lockedTimes = useMemo(() => {
        const visible = new Set(columns)
        return cellKeysToSlots(
            [...painted].filter((key) => visible.has(splitCellKey(key, "dates").column)),
            "dates",
            "custom",
        )
    }, [painted, columns])
    const slots = useMemo(() => generateSlots(lockedTimes, durationMin, bufferMin), [lockedTimes, durationMin, bufferMin])
    const slotStarts = useMemo(() => new Set(slots.map((s) => s.start)), [slots])

    const venue: SlotsVenue = draft.venueKind === "meet" ? { kind: "meet" } : draft.venueKind === "text" && draft.venueText.trim() ? { kind: "text", text: draft.venueText.trim() } : null
    const invitees = parseEmailList(draft.inviteesText)
    const accessList = parseEmailList(draft.accessText)
    const fields = fieldsFromDraft(draft.fields)

    // ── Validation, one message per step ────────────────────────────────────
    const detailsError = !draft.title.trim()
        ? "Give your page a title."
        : draft.group && (groupSize === null || groupSize < 2 || groupSize > MAX_CAPACITY)
            ? `A group slot holds 2 to ${MAX_CAPACITY} people.`
            : null

    const spanDays = draft.startKey && draft.endKey ? (dateFromKey(draft.endKey).getTime() - dateFromKey(draft.startKey).getTime()) / DAY_MS + 1 : 0
    const availabilityError =
        !draft.startKey || !draft.endKey
            ? "Pick a start and an end date."
            : spanDays < 1
                ? "The end date is before the start date."
                : spanDays > MAX_DATE_COLUMNS
                    ? `Pick ${MAX_DATE_COLUMNS} days or fewer.`
                    : columns.length === 0
                        ? "None of these dates fall on the days you picked."
                        : lockedTimes.length === 0
                            ? "Paint at least one time you're free."
                            : slots.length === 0
                                ? `Paint a stretch of at least ${durationLabel(durationMin)}, so one slot fits.`
                                : null

    const rulesError =
        minNotice === null || minNotice > 720
            ? "Minimum notice is a whole number of hours, up to 720."
            : maxPerPerson === null || maxPerPerson < 1 || maxPerPerson > 50
                ? "Bookings per person is a number from 1 to 50."
                : null

    const badOverride = Object.entries(draft.overrides).find(([start, o]) => {
        if (!slotStarts.has(start)) return false
        const places = toInt(o.capacity)
        const badEmail = o.leaderEmail.trim() !== "" && parseEmailList(o.leaderEmail).emails.length !== 1
        const badPlaces = o.capacity.trim() !== "" && (places === null || places < 1 || places > MAX_CAPACITY)
        return badEmail || badPlaces
    })
    const peopleError =
        draft.venueKind === "text" && !draft.venueText.trim()
            ? "Type where it happens, or pick another venue option."
            : invitees.invalid.length > 0
                ? "Fix the invitee emails that aren't emails."
                : invitees.emails.length > MAX_INVITEES
                    ? `Invite up to ${MAX_INVITEES} people to every booking.`
                    : badOverride
                        ? `Check the changes for ${formatIstDay(badOverride[0])}, ${formatIstTime(badOverride[0])}: a leader needs one email, and places are 1 to ${MAX_CAPACITY}.`
                        : null

    const badQuestion = draft.fields.find((f) => !f.hidden && (!f.label.trim() || (CHOICE_TYPES.has(f.type) && optionsOf(f).length < 2)))
    const questionsError = badQuestion ? (!badQuestion.label.trim() ? "Give every question a label." : "Questions with answers to pick from need at least 2 answers.") : null

    const slugResult = draft.slug.trim() ? SlugSchema.safeParse(draft.slug) : null
    const slugToCheck = slugResult?.success && slugResult.data !== initial?.slug ? slugResult.data : null
    const slugCheck = useSlugCheck(slugToCheck, initial?.uid)
    const accessError =
        draft.accessMode === "list" && accessList.invalid.length > 0
            ? "Fix the emails that aren't emails."
            : draft.accessMode === "list" && accessList.emails.length === 0
                ? "Add at least one email, or let anyone at Ashoka book."
                : draft.accessMode === "list" && accessList.emails.length > MAX_ACCESS
                    ? `List up to ${MAX_ACCESS} emails.`
                    : slugResult && !slugResult.success
                        ? (slugResult.error.issues[0]?.message ?? "Check the custom link.")
                        : null

    // ── Preview ─────────────────────────────────────────────────────────────
    const place = venueText(venue)
    const sampleSlots: FreeSlot[] = useMemo(() => {
        const earliest = Date.now() + (minNotice ?? 0) * HOUR_MS
        return slots
            .filter((s) => Date.parse(s.start) >= earliest)
            .map((s) => {
                const o = draft.overrides[s.start]
                const places = o ? toInt(o.capacity) : null
                return { ...s, spotsLeft: places ?? capacity, venue: o?.venue.trim() || place }
            })
    }, [slots, minNotice, draft.overrides, capacity, place])

    const preview = (
        <BookingPreview
            title={draft.title.trim()}
            description={draft.description.trim()}
            host={host}
            durationMin={durationMin}
            capacity={capacity}
            venue={venue}
            fields={fields.filter((f) => !f.hidden)}
            slots={sampleSlots}
            emptyHint={
                slots.length === 0
                    ? "Paint some times on step 2 and the slots show up here."
                    : `Every slot starts within your ${minNotice ?? 0}-hour notice, so none would show right now.`
            }
        />
    )

    // ── Submit ──────────────────────────────────────────────────────────────
    const submit = async () => {
        setSubmitting(true)
        try {
            const config: SlotsConfigInput = {
                durationMin,
                capacity,
                bufferMin,
                minNoticeHours: minNotice ?? 12,
                maxPerPerson: maxPerPerson ?? 1,
                venue,
                invitees: invitees.emails,
                slotOverrides: overridesFromDraft(draft.overrides, slotStarts),
                fields,
                access: draft.accessMode === "list" ? { mode: "list", emails: accessList.emails } : { mode: "anyone" },
                inviteeMeta: initial?.config.inviteeMeta ?? {},
                ...(draft.description.trim() ? { disclaimer: draft.description.trim() } : {}),
                timezone: "Asia/Kolkata",
            }
            const grid = { startDate: `${draft.startKey}T00:00:00.000Z`, endDate: `${draft.endKey}T00:00:00.000Z`, lockedTimes }
            const slug = slugResult?.success ? slugResult.data : null
            const title = draft.title.trim()

            const response = initial
                ? await fetch(`/api/platform/meetcat/slots/${initial.uid}`, {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ title, grid, config, slug }),
                  })
                : await fetch("/api/platform/meetcat/slots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ title, grid, config, ...(slug ? { slug } : {}) }),
                  })

            const result = (await response.json().catch(() => null)) as { data?: { uid?: string; slug?: string | null }; error?: string; code?: string } | null
            if (!response.ok) {
                void haptic.error()
                if (result?.code === "calendar_not_connected") {
                    toast.error("Connect your Google Calendar first", {
                        description: "Your answers are kept while you connect.",
                        action: { label: "Connect", onClick: () => window.location.assign(calendarConnectUrl(`${SLOTS_HOME}/new`)) },
                    })
                } else {
                    toast.error(result?.error ?? "Couldn't save. Try again in a minute.")
                }
                setSubmitting(false)
                return
            }

            const uid = result?.data?.uid ?? initial?.uid ?? ""
            const savedSlug = result?.data?.slug ?? null
            clear()
            void haptic.confirm()
            toast.success(editing ? "Changes saved" : "Slots page published", {
                description: slug && savedSlug && savedSlug !== slug ? `"${slug}" was taken, so your link is "${savedSlug}".` : undefined,
            })
            router.push(slotsPaths({ uid, slug: savedSlug }).manage)
            router.refresh()
        } catch (error) {
            platform.error("Slots wizard: save failed", error)
            void haptic.error()
            toast.error("Couldn't save. Check your connection and try again.")
            setSubmitting(false)
        }
    }

    // ── Steps ───────────────────────────────────────────────────────────────
    const steps: WizardStep[] = [
        {
            id: "details",
            title: "Details",
            hint: "What people are booking, and how long it takes.",
            error: detailsError,
            content: (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="sl-title">Title</Label>
                        <Input
                            id="sl-title"
                            value={draft.title}
                            maxLength={200}
                            placeholder="Office hours for ECO-1101"
                            aria-invalid={!draft.title.trim() ? true : undefined}
                            onChange={(e) => update({ title: e.target.value })}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="sl-description">Description (optional)</Label>
                        <Textarea
                            id="sl-description"
                            value={draft.description}
                            maxLength={2000}
                            rows={3}
                            placeholder="What to bring, what to expect."
                            onChange={(e) => update({ description: e.target.value })}
                        />
                        <p className="text-xs text-muted-foreground">Shown at the top of the booking page.</p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label id="sl-duration-label">Each slot lasts</Label>
                        <CompactChoice
                            value={String(draft.duration)}
                            onChange={(value) => update({ duration: Number(value) })}
                            labelledBy="sl-duration-label"
                            options={SLOTS_DURATIONS.map((d) => ({ value: String(d), label: durationLabel(d) }))}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label id="sl-size-label">People per slot</Label>
                        <ChoiceGroup<"one" | "group">
                            value={draft.group ? "group" : "one"}
                            onChange={(value) => update({ group: value === "group" })}
                            labelledBy="sl-size-label"
                            columns={2}
                            choices={[
                                { value: "one", label: "One-on-one", description: "One person books each slot" },
                                { value: "group", label: "Group", description: "Several people share a slot" },
                            ]}
                        />
                        {draft.group && (
                            <div className="mt-2 flex items-center gap-3">
                                <Label htmlFor="sl-group-size" className="shrink-0">
                                    Places in each slot
                                </Label>
                                <Input
                                    id="sl-group-size"
                                    inputMode="numeric"
                                    className="w-24"
                                    value={draft.groupSize}
                                    aria-invalid={groupSize === null || groupSize < 2 || groupSize > MAX_CAPACITY ? true : undefined}
                                    onChange={(e) => update({ groupSize: e.target.value })}
                                />
                            </div>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: "availability",
            title: "Dates and times",
            hint: "Pick the dates, then paint the times you're free. Slots are cut from what you paint.",
            error: availabilityError,
            previewInline: true,
            previewTitle: "Paint when you're free",
            preview: (
                <AvailabilityEditor columns={columns} painted={painted} setPainted={setPainted} slotCount={slots.length} durationMin={durationMin} />
            ),
            content: (
                <div className="flex flex-col gap-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="sl-start">From</Label>
                            <DatePicker
                                id="sl-start"
                                value={draft.startKey}
                                clearable={false}
                                onChange={(_, value) => {
                                    void haptic.select()
                                    update({ startKey: value, endKey: draft.endKey && draft.endKey < value ? value : draft.endKey })
                                }}
                            />
                        </div>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="sl-end">To</Label>
                            <DatePicker
                                id="sl-end"
                                value={draft.endKey}
                                clearable={false}
                                minDate={draft.startKey ? dateFromKey(draft.startKey) : undefined}
                                onChange={(_, value) => {
                                    void haptic.select()
                                    update({ endKey: value })
                                }}
                            />
                        </div>
                        <p className="text-xs text-muted-foreground sm:col-span-2">Up to {MAX_DATE_COLUMNS} days.</p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label id="sl-days-label">Only on these days (optional)</Label>
                        <ToggleGroup
                            type="multiple"
                            variant="outline"
                            value={draft.weekdays}
                            aria-labelledby="sl-days-label"
                            onValueChange={(value) => {
                                void haptic.tap()
                                update({ weekdays: value })
                            }}
                            className="w-full"
                        >
                            {WEEKDAY_SHORT.map((day) => (
                                <ToggleGroupItem
                                    key={day}
                                    value={day}
                                    aria-label={day}
                                    className="min-h-11 flex-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                                >
                                    {day.charAt(0)}
                                </ToggleGroupItem>
                            ))}
                        </ToggleGroup>
                        <p className="text-xs text-muted-foreground">Leave them all off to offer every day in the range.</p>
                    </div>
                </div>
            ),
        },
        {
            id: "rules",
            title: "Booking rules",
            hint: "Breathing room between slots, and how late and how often people can book.",
            error: rulesError,
            content: (
                <div className="flex flex-col gap-5">
                    <div className="space-y-1 rounded-lg bg-muted/50 p-4 text-sm">
                        <p className="font-semibold">Bookings are confirmed immediately</p>
                        <p className="text-muted-foreground">
                            There’s no approval step. If you need to decline a booking after review, email the person your reason,
                            then open Manage bookings and select “Cancel this booking” under their name.
                        </p>
                        <p className="text-muted-foreground">
                            Deleting the event in Google Calendar removes it for the whole group and leaves the booking confirmed in MeetCat.
                        </p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label id="sl-buffer-label">Break after each slot</Label>
                        <CompactChoice
                            value={String(draft.buffer)}
                            onChange={(value) => update({ buffer: Number(value) })}
                            labelledBy="sl-buffer-label"
                            options={SLOTS_BUFFERS.map((b) => ({ value: String(b), label: b === 0 ? "None" : `${b} min` }))}
                        />
                        <p className="text-xs text-muted-foreground">Also kept clear around your other calendar events.</p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="sl-notice">Minimum notice, in hours</Label>
                            <Input
                                id="sl-notice"
                                inputMode="numeric"
                                value={draft.minNotice}
                                aria-invalid={minNotice === null || minNotice > 720 ? true : undefined}
                                aria-describedby="sl-notice-help"
                                onChange={(e) => update({ minNotice: e.target.value })}
                            />
                            <p id="sl-notice-help" className="text-xs text-muted-foreground">
                                Nobody can book a slot that starts sooner than this.
                            </p>
                        </div>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="sl-max">Bookings per person</Label>
                            <Input
                                id="sl-max"
                                inputMode="numeric"
                                value={draft.maxPerPerson}
                                aria-invalid={maxPerPerson === null || maxPerPerson < 1 || maxPerPerson > 50 ? true : undefined}
                                aria-describedby="sl-max-help"
                                onChange={(e) => update({ maxPerPerson: e.target.value })}
                            />
                            <p id="sl-max-help" className="text-xs text-muted-foreground">
                                How many slots one person can hold on this page at once.
                            </p>
                        </div>
                    </div>
                </div>
            ),
        },
        {
            id: "people",
            title: "Venue and people",
            hint: "Where it happens, and who else gets every invite.",
            error: peopleError,
            content: (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <Label id="sl-venue-label">Venue</Label>
                        <ChoiceGroup<Draft["venueKind"]>
                            value={draft.venueKind}
                            onChange={(venueKind) => update({ venueKind })}
                            labelledBy="sl-venue-label"
                            choices={[
                                { value: "meet", label: "Google Meet", description: "A Meet link in every invite" },
                                { value: "text", label: "A place", description: "A room, building or address" },
                                { value: "none", label: "Not set", description: "Say it in the description" },
                            ]}
                        />
                        {draft.venueKind === "text" && (
                            <Input
                                id="sl-venue"
                                aria-label="Where it happens"
                                value={draft.venueText}
                                maxLength={300}
                                placeholder="AC-04 LR-005"
                                aria-invalid={!draft.venueText.trim() ? true : undefined}
                                onChange={(e) => update({ venueText: e.target.value })}
                            />
                        )}
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="sl-invitees">Also invite (optional)</Label>
                        <Textarea
                            id="sl-invitees"
                            value={draft.inviteesText}
                            rows={2}
                            placeholder="co-host@ashoka.edu.in"
                            aria-invalid={invitees.invalid.length > 0 || invitees.emails.length > MAX_INVITEES ? true : undefined}
                            aria-describedby="sl-invitees-help"
                            onChange={(e) => update({ inviteesText: e.target.value })}
                        />
                        <EmailCount
                            id="sl-invitees-help"
                            emails={invitees.emails.length}
                            invalid={invitees.invalid}
                            max={MAX_INVITEES}
                            empty="Added to the invite of every booking, like a co-host. Separate emails with commas or new lines."
                        />
                    </div>
                    <Collapsible defaultOpen={Object.keys(draft.overrides).length > 0} onOpenChange={() => void haptic.tap()}>
                        <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between rounded-md text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                            <span>
                                Change single slots (optional)
                                <span className="block text-xs font-normal text-muted-foreground">A leader, a different venue or a different number of places for one slot.</span>
                            </span>
                            <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                        </CollapsibleTrigger>
                        <CollapsibleContent className="pt-3">
                            <OverridesEditor
                                slots={slots}
                                overrides={draft.overrides}
                                onChange={(overrides) => update({ overrides })}
                                defaultCapacity={capacity}
                                invalidStart={badOverride?.[0] ?? null}
                            />
                        </CollapsibleContent>
                    </Collapsible>
                </div>
            ),
        },
        {
            id: "questions",
            title: "Questions",
            hint: "What people answer when they book. Every answer lands in your CSV export.",
            error: questionsError,
            content: (
                <QuestionEditor
                    fields={draft.fields}
                    onChange={(next) => update({ fields: next })}
                    invalidId={badQuestion?.id ?? null}
                />
            ),
        },
        {
            id: "publish",
            title: editing ? "Review and save" : "Access and publish",
            hint: "Who can book, the link you'll share, and one last look.",
            error: detailsError ?? availabilityError ?? rulesError ?? peopleError ?? questionsError ?? accessError,
            content: (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <Label id="sl-access-label">Who can book</Label>
                        <ChoiceGroup<Draft["accessMode"]>
                            value={draft.accessMode}
                            onChange={(accessMode) => update({ accessMode })}
                            labelledBy="sl-access-label"
                            columns={2}
                            choices={[
                                { value: "anyone", label: "Anyone at Ashoka", description: "Anyone signed in with the link" },
                                { value: "list", label: "Only people I list", description: "Everyone else sees it's invite-only" },
                            ]}
                        />
                        {draft.accessMode === "list" && (
                            <>
                                <Textarea
                                    id="sl-access"
                                    aria-label="Emails that can book"
                                    value={draft.accessText}
                                    rows={4}
                                    placeholder={"first.last_ug25@ashoka.edu.in\nanother.person@ashoka.edu.in"}
                                    aria-invalid={accessList.invalid.length > 0 || accessList.emails.length === 0 ? true : undefined}
                                    aria-describedby="sl-access-help"
                                    onChange={(e) => update({ accessText: e.target.value })}
                                />
                                <EmailCount
                                    id="sl-access-help"
                                    emails={accessList.emails.length}
                                    invalid={accessList.invalid}
                                    max={MAX_ACCESS}
                                    empty="Paste the emails, separated by commas or new lines."
                                />
                            </>
                        )}
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label htmlFor="sl-slug">Custom link (optional)</Label>
                        <div className="flex items-center rounded-md border border-input focus-within:ring-[3px] focus-within:ring-ring/50">
                            <span className="hidden shrink-0 pl-3 text-sm text-muted-foreground sm:inline">…/slots/</span>
                            <Input
                                id="sl-slug"
                                value={draft.slug}
                                maxLength={40}
                                placeholder="eco-office-hours"
                                className="border-0 shadow-none focus-visible:ring-0"
                                aria-invalid={slugResult && !slugResult.success ? true : undefined}
                                aria-describedby="sl-slug-help"
                                onChange={(e) => update({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })}
                            />
                        </div>
                        <p id="sl-slug-help" aria-live="polite" className="text-xs text-muted-foreground">
                            {slugResult && !slugResult.success ? (
                                <span className="text-destructive">{slugResult.error.issues[0]?.message ?? "Check the custom link."}</span>
                            ) : slugCheck.state === "checking" ? (
                                "Checking the link…"
                            ) : slugCheck.state === "available" ? (
                                <span className="text-green-dark dark:text-green-light">This link is free.</span>
                            ) : slugCheck.state === "taken" ? (
                                <>
                                    Someone already has this link, so yours will be <span className="font-medium text-foreground">{slugCheck.suggestion}</span>.
                                </>
                            ) : (
                                "3 to 40 lowercase letters, numbers or hyphens. Leave it empty to use a random link."
                            )}
                        </p>
                    </div>

                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-border p-4 text-sm">
                        <dt className="text-muted-foreground">Title</dt>
                        <dd className="font-medium break-words">{draft.title.trim() || "Not set"}</dd>
                        <dt className="text-muted-foreground">Dates</dt>
                        <dd>
                            {draft.startKey && draft.endKey ? `${formatDayKey(draft.startKey, "d MMM")} to ${formatDayKey(draft.endKey, "d MMM")}` : "Not set"}
                            {draft.weekdays.length > 0 && `, ${WEEKDAY_SHORT.filter((d) => draft.weekdays.includes(d)).join(", ")} only`}
                        </dd>
                        <dt className="text-muted-foreground">Slots</dt>
                        <dd>
                            {slots.length} of {durationLabel(durationMin)}, {capacityLabel(capacity).toLowerCase()}
                            {bufferMin > 0 && `, ${bufferMin} min break after each`}
                        </dd>
                        <dt className="text-muted-foreground">Venue</dt>
                        <dd>{place ?? "Not set"}</dd>
                        <dt className="text-muted-foreground">Questions</dt>
                        <dd>{fields.length === 0 ? "None" : fields.length}</dd>
                        <dt className="text-muted-foreground">Who</dt>
                        <dd>{draft.accessMode === "anyone" ? "Anyone at Ashoka" : `${accessList.emails.length} listed`}</dd>
                    </dl>

                    {editing && (initial?.upcomingBookings ?? 0) > 0 && (
                        <Alert>
                            <AlertTriangle aria-hidden />
                            <AlertTitle>
                                {initial?.upcomingBookings} upcoming booking{initial?.upcomingBookings === 1 ? "" : "s"}
                            </AlertTitle>
                            <AlertDescription>Bookings already made stay as they are, even if you remove their times. Cancel them from the manage page if you need to.</AlertDescription>
                        </Alert>
                    )}
                </div>
            ),
        },
    ]

    return (
        <div aria-busy={submitting}>
            <WizardShell
                steps={steps}
                preview={preview}
                previewTitle="What bookers will see"
                submitLabel={editing ? "Save changes" : "Publish"}
                submittingLabel={editing ? "Saving…" : "Publishing…"}
                submitting={submitting}
                onSubmit={() => void submit()}
                secondaryAction={
                    <Button asChild variant="ghost">
                        <HapticLink href={initial ? slotsPaths(initial).manage : SLOTS_HOME}>Cancel</HapticLink>
                    </Button>
                }
            />
        </div>
    )
}
