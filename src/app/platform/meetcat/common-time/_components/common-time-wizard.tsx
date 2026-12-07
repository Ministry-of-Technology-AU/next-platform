"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { addDays, format } from "date-fns"
import { AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ChoiceGroup } from "../../_components/choice-group"
import { useSlugCheck } from "../../_components/use-slug-check"
import { haptic } from "@/lib/haptics"
import { HapticLink } from "../../_components/haptic-link"
import { TimeGrid } from "../../_components/time-grid"
import { WizardShell, type WizardStep } from "../../_components/wizard/wizard-shell"
import { useLocalDraft } from "../../_components/wizard/use-local-draft"
import { SlugSchema } from "../../schema"
import type { TimeTableDraft, TimeTableGrid } from "../../types"
import {
    MAX_DATE_COLUMNS,
    SLOT_LENGTH_LABELS,
    WEEKDAY_SHORT,
    availabilityByCell,
    cellKey,
    cellKeysToSlots,
    dateColumns,
    dateFromKey,
    dateKey,
    dayColumns,
    describeSchedule,
    slotLengthOf,
    slotSettingsFor,
    timeLabelsFor,
    type DateMode,
    type SlotLength,
} from "../../utils"

export interface CommonTimeWizardInitial {
    uid: string
    title: string
    slug: string | null
    grid: TimeTableGrid
    responses: number
}

interface CommonTimeWizardProps {
    /** The signed-in user's email; their marked cells are saved under it. */
    me: string
    /** Present when editing an existing CommonTime. */
    initial?: CommonTimeWizardInitial
}

const DRAFT_KEY = "meetcat:commontime:new:v1"
const PREFIX = "/platform/meetcat/common-time/"

const DraftSchema = z.object({
    title: z.string().max(200),
    slug: z.string().max(40),
    dateMode: z.enum(["dates", "days"]),
    startKey: z.string().max(10),
    endKey: z.string().max(10),
    days: z.array(z.string().max(3)).max(7),
    length: z.enum(["30", "60", "ashoka"]),
    mine: z.array(z.string().max(40)).max(2000),
})
type Draft = z.infer<typeof DraftSchema>

function initialDraft(initial?: CommonTimeWizardInitial): Draft {
    if (initial) {
        const g = initial.grid
        return {
            title: initial.title,
            slug: initial.slug ?? "",
            dateMode: g.dateMode,
            startKey: g.dateMode === "dates" ? dateKey(g.startDate) : "",
            endKey: g.dateMode === "dates" ? dateKey(g.endDate) : "",
            days: g.selectedDays ?? [],
            length: slotLengthOf(g),
            mine: [],
        }
    }
    const today = new Date()
    return {
        title: "",
        slug: "",
        dateMode: "dates",
        startKey: format(today, "yyyy-MM-dd"),
        endKey: format(addDays(today, 6), "yyyy-MM-dd"),
        days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
        length: "60",
        mine: [],
    }
}

/** Create (or edit) a CommonTime in four steps: details, dates, times, review. */
export function CommonTimeWizard({ me, initial }: CommonTimeWizardProps) {
    const router = useRouter()
    const editing = Boolean(initial)
    const [draft, setDraft] = useState<Draft>(() => initialDraft(initial))
    const [mine, setMine] = useState<Set<string>>(new Set())
    const [submitting, setSubmitting] = useState(false)

    const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

    const { clear } = useLocalDraft<Draft>(
        editing ? null : DRAFT_KEY,
        useMemo(() => ({ ...draft, mine: [...mine] }), [draft, mine]),
        (raw) => {
            const parsed = DraftSchema.safeParse(raw)
            return parsed.success ? parsed.data : null
        },
        (saved) => {
            setDraft(saved)
            setMine(new Set(saved.mine))
        },
    )

    const columns = useMemo(
        () => (draft.dateMode === "days" ? dayColumns(draft.days) : dateColumns(draft.startKey, draft.endKey)),
        [draft.dateMode, draft.days, draft.startKey, draft.endKey],
    )
    const settings = slotSettingsFor(draft.length)
    const labels = timeLabelsFor(settings.slotMode, settings.customSlotDuration)
    const others = useMemo(
        () => (initial ? availabilityByCell(initial.grid.blockedTimes, initial.grid.dateMode) : undefined),
        [initial],
    )

    // ── Validation, one message per step ────────────────────────────────────
    const slugResult = draft.slug.trim() ? SlugSchema.safeParse(draft.slug) : null
    // Unchanged link while editing: nothing to check.
    const slugToCheck = slugResult?.success && slugResult.data !== initial?.slug ? slugResult.data : null
    const slugCheck = useSlugCheck(slugToCheck, initial?.uid)
    const detailsError = !draft.title.trim()
        ? "Give your CommonTime a title."
        : slugResult && !slugResult.success
            ? (slugResult.error.issues[0]?.message ?? "Check the custom link.")
            : null

    const spanDays = draft.startKey && draft.endKey ? (dateFromKey(draft.endKey).getTime() - dateFromKey(draft.startKey).getTime()) / 86_400_000 + 1 : 0
    const datesError =
        draft.dateMode === "days"
            ? draft.days.length === 0
                ? "Pick at least one day."
                : null
            : !draft.startKey || !draft.endKey
                ? "Pick a start and an end date."
                : spanDays < 1
                    ? "The end date is before the start date."
                    : spanDays > MAX_DATE_COLUMNS
                        ? `Pick ${MAX_DATE_COLUMNS} days or fewer.`
                        : null

    const scheduleGrid: Pick<TimeTableGrid, "dateMode" | "startDate" | "endDate" | "selectedDays" | "slotMode" | "customSlotDuration"> = {
        dateMode: draft.dateMode,
        startDate: draft.dateMode === "dates" && draft.startKey ? dateFromKey(draft.startKey) : new Date(0),
        endDate: draft.dateMode === "dates" && draft.endKey ? dateFromKey(draft.endKey) : new Date(0),
        selectedDays: draft.dateMode === "days" ? dayColumns(draft.days) : undefined,
        ...settings,
    }

    const scheduleChanged =
        initial !== undefined &&
        (initial.grid.dateMode !== draft.dateMode ||
            slotLengthOf(initial.grid) !== draft.length ||
            columns.join() !== (initial.grid.dateMode === "days" ? dayColumns(initial.grid.selectedDays ?? []) : dateColumns(dateKey(initial.grid.startDate), dateKey(initial.grid.endDate))).join())

    // ── Submit ──────────────────────────────────────────────────────────────
    const submit = async () => {
        setSubmitting(true)
        try {
            // Only cells that still exist on the final grid.
            const valid = new Set(columns.flatMap((c) => labels.map((l) => cellKey(c, l))))
            const myCells = [...mine].filter((key) => valid.has(key))
            const grid: TimeTableGrid = {
                ...(initial?.grid ?? {
                    owner: "",
                    users: [],
                    blockedTimes: {},
                    onlyShareOwnerAvail: false,
                    lockedTimes: [],
                    uid: "",
                }),
                ...scheduleGrid,
                ...(editing ? {} : { blockedTimes: myCells.length ? { [me]: cellKeysToSlots(myCells, draft.dateMode, settings.slotMode) } : {} }),
            }
            const timetable: TimeTableDraft = { title: draft.title.trim(), grid }
            const slug = slugResult?.success ? slugResult.data : null

            const response = editing
                ? await fetch(`/api/platform/meetcat/common-time/${initial?.uid ?? ""}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ timetable, isAvailabilityUpdate: false, slug }),
                })
                : await fetch("/api/platform/meetcat/common-time", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ timetable, ...(slug ? { slug } : {}) }),
                })

            const result = (await response.json().catch(() => null)) as { data?: { uid?: string; slug?: string | null }; error?: string } | null
            if (!response.ok) {
                void haptic.error()
                toast.error(result?.error ?? "Couldn't save. Try again in a minute.")
                setSubmitting(false)
                return
            }

            // The server may have added a suffix if someone took the link first.
            const savedSlug = result?.data?.slug ?? null
            const target = savedSlug ?? result?.data?.uid ?? initial?.uid ?? ""
            clear()
            void haptic.confirm()
            toast.success(editing ? "Changes saved" : "CommonTime created", {
                description: slug && savedSlug && savedSlug !== slug ? `"${slug}" was taken, so your link is "${savedSlug}".` : undefined,
            })
            router.push(`${PREFIX}${target}`)
            router.refresh()
        } catch (error) {
            platform.error("CommonTime wizard: save failed", error)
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
            hint: "Name it so people know what they're answering.",
            error: detailsError,
            content: (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="ct-title">Title</Label>
                        <Input
                            id="ct-title"
                            value={draft.title}
                            maxLength={200}
                            placeholder="Team sync for the fest"
                            aria-invalid={!draft.title.trim() ? true : undefined}
                            onChange={(e) => update({ title: e.target.value })}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="ct-slug">Custom link (optional)</Label>
                        <div className="flex items-center rounded-md border border-input focus-within:ring-[3px] focus-within:ring-ring/50">
                            <span className="hidden shrink-0 pl-3 text-sm text-muted-foreground sm:inline">…/common-time/</span>
                            <Input
                                id="ct-slug"
                                value={draft.slug}
                                maxLength={40}
                                placeholder="fest-team-sync"
                                className="border-0 shadow-none focus-visible:ring-0"
                                aria-invalid={slugResult && !slugResult.success ? true : undefined}
                                aria-describedby="ct-slug-help"
                                onChange={(e) => update({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })}
                            />
                        </div>
                        <p id="ct-slug-help" aria-live="polite" className="text-xs text-muted-foreground">
                            {slugCheck.state === "checking" ? (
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
                </div>
            ),
        },
        {
            id: "dates",
            title: "Dates",
            hint: "Specific dates for a one-off meeting, or days of the week for a regular one.",
            error: datesError,
            content: (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <Label id="ct-mode-label">Schedule by</Label>
                        <ChoiceGroup<DateMode>
                            value={draft.dateMode}
                            onChange={(dateMode) => update({ dateMode })}
                            labelledBy="ct-mode-label"
                            columns={2}
                            choices={[
                                { value: "dates", label: "Specific dates", description: "A one-off meeting" },
                                { value: "days", label: "Days of the week", description: "A regular meeting" },
                            ]}
                        />
                    </div>

                    {draft.dateMode === "dates" ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="ct-start">From</Label>
                                <DatePicker
                                    id="ct-start"
                                    value={draft.startKey}
                                    clearable={false}
                                    onChange={(_, value) => {
                                        void haptic.select()
                                        update({ startKey: value, endKey: draft.endKey && draft.endKey < value ? value : draft.endKey })
                                    }}
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="ct-end">To</Label>
                                <DatePicker
                                    id="ct-end"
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
                    ) : (
                        <div className="flex flex-col gap-2">
                            <Label id="ct-days-label">Days</Label>
                            <ToggleGroup
                                type="multiple"
                                variant="outline"
                                value={draft.days}
                                aria-labelledby="ct-days-label"
                                onValueChange={(value) => {
                                    void haptic.tap()
                                    update({ days: value })
                                }}
                                className="w-full"
                            >
                                {WEEKDAY_SHORT.map((day) => (
                                    <ToggleGroupItem
                                        key={day}
                                        value={day}
                                        aria-label={day}
                                        className="flex-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                                    >
                                        {day.charAt(0)}
                                    </ToggleGroupItem>
                                ))}
                            </ToggleGroup>
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: "times",
            title: "Times",
            hint: editing ? "How long each slot on the grid is." : "How long each slot is. You can also mark when you're free now.",
            error: null,
            previewInline: !editing,
            content: (
                <div className="flex flex-col gap-2">
                    <Label id="ct-length-label">Slot length</Label>
                    <ChoiceGroup<SlotLength>
                        value={draft.length}
                        onChange={(length) => update({ length })}
                        labelledBy="ct-length-label"
                        choices={[
                            { value: "30", label: SLOT_LENGTH_LABELS["30"], description: "Half-hour cells" },
                            { value: "60", label: SLOT_LENGTH_LABELS["60"], description: "Hour-long cells" },
                            { value: "ashoka", label: SLOT_LENGTH_LABELS.ashoka, description: "Class timetable cells" },
                        ]}
                    />
                </div>
            ),
        },
        {
            id: "review",
            title: "Review",
            hint: editing ? "Check the changes, then save." : "Check everything, then create it. You'll get a link to share.",
            error: detailsError ?? datesError,
            content: (
                <div className="flex flex-col gap-4">
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                        <dt className="text-muted-foreground">Title</dt>
                        <dd className="font-medium">{draft.title.trim() || "Not set"}</dd>
                        <dt className="text-muted-foreground">Link</dt>
                        <dd className="break-all">
                            {PREFIX}
                            {slugResult?.success
                                ? slugCheck.state === "taken"
                                    ? slugCheck.suggestion
                                    : slugResult.data
                                : editing
                                    ? initial?.uid
                                    : "a random link"}
                        </dd>
                        <dt className="text-muted-foreground">When</dt>
                        <dd>{describeSchedule(scheduleGrid)}</dd>
                        {!editing && (
                            <>
                                <dt className="text-muted-foreground">Your times</dt>
                                <dd>{mine.size ? `${mine.size} slot${mine.size === 1 ? "" : "s"} marked` : "None yet. You can add them later."}</dd>
                            </>
                        )}
                    </dl>
                    {editing && scheduleChanged && (initial?.responses ?? 0) > 0 && (
                        <Alert>
                            <AlertTriangle aria-hidden />
                            <AlertTitle>{initial?.responses} {initial?.responses === 1 ? "person has" : "people have"} answered</AlertTitle>
                            <AlertDescription>
                                Changing the dates or slot length hides answers that no longer fit the grid. They come back if you change it back.
                            </AlertDescription>
                        </Alert>
                    )}
                </div>
            ),
        },
    ]

    const preview = (
        <div className="flex flex-col gap-3">
            <div>
                <p className="text-lg font-semibold">{draft.title.trim() || "Untitled CommonTime"}</p>
                <p className="text-sm text-muted-foreground">{datesError ? "Pick dates or days to see the grid." : describeSchedule(scheduleGrid)}</p>
            </div>
            {columns.length > 0 && !datesError ? (
                <TimeGrid
                    columns={columns}
                    labels={labels}
                    dateMode={draft.dateMode}
                    selected={mine}
                    onSelectedChange={editing ? undefined : setMine}
                    others={others}
                    label={editing ? "Answers so far" : "Mark when you're free"}
                />
            ) : null}
        </div>
    )

    return (
        <WizardShell
            steps={steps}
            preview={preview}
            previewTitle={editing ? "Preview with answers so far" : "What people will see"}
            submitLabel={editing ? "Save changes" : "Create CommonTime"}
            submittingLabel={editing ? "Saving…" : "Creating…"}
            submitting={submitting}
            onSubmit={() => void submit()}
            secondaryAction={
                <Button asChild variant="ghost">
                    <HapticLink href={editing ? `${PREFIX}${initial?.slug ?? initial?.uid ?? ""}` : "/platform/meetcat/common-time"}>Cancel</HapticLink>
                </Button>
            }
        />
    )
}
