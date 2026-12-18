import { addDays, format } from "date-fns"
import { z } from "zod"
import { MAX_FIELDS, SLOTS_BUFFERS, SLOTS_DURATIONS } from "../../../schema"
import type { CustomField, SlotOverride, SlotsBuffer, SlotsConfig, SlotsDuration, TimeSlot } from "../../../types"
import { dateKey, slotsToCellKeys } from "../../../utils"

/**
 * The Slots wizard's working state. Inputs stay as typed (numbers as strings, emails as pasted
 * text) so nothing jumps while someone types; `buildConfig` turns it into a `SlotsConfig`.
 * Kept in localStorage for new pages, so it is checked with zod when read back.
 */

const FieldDraftSchema = z.object({
    id: z.string().max(40),
    label: z.string().max(200),
    type: z.enum(["short_text", "long_text", "single_choice", "multi_choice", "checkbox"]),
    required: z.boolean(),
    /** One option per line, choice types only. */
    optionsText: z.string().max(6000),
    /** Filled in by a linked tool; shown locked, saved as it was. */
    hidden: z.boolean(),
})
export type FieldDraft = z.infer<typeof FieldDraftSchema>

const OverrideDraftSchema = z.object({
    leaderEmail: z.string().max(200),
    venue: z.string().max(300),
    capacity: z.string().max(4),
})
export type OverrideDraft = z.infer<typeof OverrideDraftSchema>

export const DraftSchema = z.object({
    title: z.string().max(200),
    description: z.string().max(2000),
    duration: z.number(),
    group: z.boolean(),
    groupSize: z.string().max(4),
    startKey: z.string().max(10),
    endKey: z.string().max(10),
    /** Weekdays to offer ("Mon"); empty means every day. */
    weekdays: z.array(z.string().max(3)).max(7),
    /** Painted 30-minute cells, as grid cell keys. */
    painted: z.array(z.string().max(40)).max(5000),
    buffer: z.number(),
    minNotice: z.string().max(4),
    maxPerPerson: z.string().max(3),
    venueKind: z.enum(["none", "meet", "text"]),
    venueText: z.string().max(300),
    inviteesText: z.string().max(20_000),
    /** Keyed by slot start, ISO UTC. */
    overrides: z.record(z.string().max(40), OverrideDraftSchema),
    fields: z.array(FieldDraftSchema).max(MAX_FIELDS * 2),
    accessMode: z.enum(["anyone", "list"]),
    accessText: z.string().max(100_000),
    slug: z.string().max(40),
})
export type Draft = z.infer<typeof DraftSchema>

export const asDuration = (n: number): SlotsDuration => SLOTS_DURATIONS.find((d) => d === n) ?? 30
export const asBuffer = (n: number): SlotsBuffer => SLOTS_BUFFERS.find((b) => b === n) ?? 0

/** A whole number typed into a field, or null. */
export function toInt(text: string): number | null {
    const trimmed = text.trim()
    return /^\d{1,6}$/.test(trimmed) ? Number(trimmed) : null
}

export const CHOICE_TYPES: ReadonlySet<FieldDraft["type"]> = new Set(["single_choice", "multi_choice"])

export function optionsOf(field: FieldDraft): string[] {
    return [...new Set(field.optionsText.split("\n").map((o) => o.trim()).filter(Boolean))]
}

/** A short random id for a new question: the key its answers are stored under. */
export function newFieldId(): string {
    return `q${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`
}

export function emptyDraft(): Draft {
    const today = new Date()
    return {
        title: "",
        description: "",
        duration: 30,
        group: false,
        groupSize: "6",
        startKey: format(addDays(today, 1), "yyyy-MM-dd"),
        endKey: format(addDays(today, 7), "yyyy-MM-dd"),
        weekdays: [],
        painted: [],
        buffer: 0,
        minNotice: "12",
        maxPerPerson: "1",
        venueKind: "none",
        venueText: "",
        inviteesText: "",
        overrides: {},
        fields: [],
        accessMode: "anyone",
        accessText: "",
        slug: "",
    }
}

export interface SlotsWizardInitial {
    uid: string
    title: string
    slug: string | null
    startDate: string
    endDate: string
    lockedTimes: TimeSlot[]
    config: SlotsConfig
    /** Confirmed bookings still to come, for the "already booked" note. */
    upcomingBookings: number
}

export function draftFromPage(page: SlotsWizardInitial): Draft {
    const c = page.config
    return {
        title: page.title,
        description: c.disclaimer ?? "",
        duration: c.durationMin,
        group: c.capacity > 1,
        groupSize: String(c.capacity > 1 ? c.capacity : 6),
        startKey: dateKey(page.startDate),
        endKey: dateKey(page.endDate),
        weekdays: [],
        painted: [...slotsToCellKeys(page.lockedTimes, "dates")],
        buffer: c.bufferMin,
        minNotice: String(c.minNoticeHours),
        maxPerPerson: String(c.maxPerPerson),
        venueKind: c.venue === null ? "none" : c.venue.kind,
        venueText: c.venue?.kind === "text" ? c.venue.text : "",
        inviteesText: c.invitees.join("\n"),
        overrides: Object.fromEntries(
            Object.entries(c.slotOverrides).map(([start, o]) => [
                start,
                { leaderEmail: o.leaderEmail ?? "", venue: o.venue ?? "", capacity: o.capacity === undefined ? "" : String(o.capacity) },
            ]),
        ),
        fields: c.fields.map((f) => ({
            id: f.id,
            label: f.label,
            type: f.type,
            required: f.required,
            optionsText: (f.options ?? []).join("\n"),
            hidden: f.hidden ?? false,
        })),
        accessMode: c.access.mode,
        accessText: c.access.mode === "list" ? c.access.emails.join("\n") : "",
        slug: page.slug ?? "",
    }
}

export function fieldsFromDraft(fields: readonly FieldDraft[]): CustomField[] {
    return fields.map((f) => ({
        id: f.id,
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        ...(CHOICE_TYPES.has(f.type) ? { options: optionsOf(f) } : {}),
        ...(f.hidden ? { hidden: true } : {}),
    }))
}

/** Overrides with at least one value, for slots that still exist. Values are assumed checked. */
export function overridesFromDraft(overrides: Draft["overrides"], slotStarts: ReadonlySet<string>): Record<string, SlotOverride> {
    const result: Record<string, SlotOverride> = {}
    for (const [start, o] of Object.entries(overrides)) {
        if (!slotStarts.has(start)) continue
        const capacity = toInt(o.capacity)
        const override: SlotOverride = {
            ...(o.leaderEmail.trim() ? { leaderEmail: o.leaderEmail.trim().toLowerCase() } : {}),
            ...(o.venue.trim() ? { venue: o.venue.trim() } : {}),
            ...(capacity !== null ? { capacity } : {}),
        }
        if (Object.keys(override).length) result[start] = override
    }
    return result
}
