import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns"
import { z } from "zod"
import { ASHOKA_TIME_SLOTS, HOUR_SLOTS, THIRTY_MIN_SLOTS } from "./data"
import { MAX_LONG_ANSWER, MAX_SHORT_ANSWER } from "./schema"
import type { Answers, CustomField, SlotMode, SlotTime, TimeSlot, TimeTableGrid, Weekday } from "./types"

/**
 * Client-safe grid maths shared by MeetCat pages, components and routes.
 *
 * Vocabulary:
 * - column: "YYYY-MM-DD" in dates mode, "Mon" in days mode
 * - label:  a time range as shown, "8:30am-10:00am" (IST)
 * - cell key: `${column}-${label}`
 * Dates are stored as UTC midnight of the calendar day, so date keys use UTC parts.
 */

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const
export type WeekdayShort = (typeof WEEKDAY_SHORT)[number]

const WEEKDAY_FULL: Record<WeekdayShort, Weekday> = {
    Sun: "Sunday",
    Mon: "Monday",
    Tue: "Tuesday",
    Wed: "Wednesday",
    Thu: "Thursday",
    Fri: "Friday",
    Sat: "Saturday",
}

/** Longest date range a CommonTime can cover, in days. Keeps the grid usable on a phone. */
export const MAX_DATE_COLUMNS = 31

export type DateMode = TimeTableGrid["dateMode"]

// ── Slot length ──────────────────────────────────────────────────────────────

/** The one choice people make, mapped onto the stored `slotMode` + `customSlotDuration`. */
export type SlotLength = "30" | "60" | "ashoka"

export function slotLengthOf(grid: Pick<TimeTableGrid, "slotMode" | "customSlotDuration">): SlotLength {
    if (grid.slotMode === "ashoka") return "ashoka"
    if (grid.slotMode === "custom" && grid.customSlotDuration === 30) return "30"
    return "60"
}

export function slotSettingsFor(length: SlotLength): { slotMode: SlotMode; customSlotDuration: 30 | 60 } {
    switch (length) {
        case "ashoka":
            return { slotMode: "ashoka", customSlotDuration: 60 }
        case "30":
            return { slotMode: "custom", customSlotDuration: 30 }
        default:
            return { slotMode: "default", customSlotDuration: 60 }
    }
}

export const SLOT_LENGTH_LABELS: Record<SlotLength, string> = {
    "30": "30 minutes",
    "60": "1 hour",
    ashoka: "Ashoka class slots",
}

export function timeLabelsFor(slotMode: SlotMode, customSlotDuration: 30 | 60): readonly string[] {
    if (slotMode === "ashoka") return ASHOKA_TIME_SLOTS
    if (slotMode === "custom" && customSlotDuration === 30) return THIRTY_MIN_SLOTS
    return HOUR_SLOTS
}

// ── Columns ──────────────────────────────────────────────────────────────────

/** "YYYY-MM-DD" for a stored date (UTC midnight) or an ISO string. */
export function dateKey(value: Date | string): string {
    const date = typeof value === "string" ? new Date(value) : value
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
    return date.toISOString().slice(0, 10)
}

/** The stored form of a "YYYY-MM-DD" key: UTC midnight. */
export function dateFromKey(key: string): Date {
    return new Date(`${key}T00:00:00.000Z`)
}

/** Every day from start to end inclusive, capped at MAX_DATE_COLUMNS. */
export function dateColumns(startKey: string, endKey: string): string[] {
    if (!startKey || !endKey) return []
    const start = parseISO(startKey)
    const end = parseISO(endKey)
    const span = differenceInCalendarDays(end, start)
    if (Number.isNaN(span) || span < 0) return []
    return Array.from({ length: Math.min(span + 1, MAX_DATE_COLUMNS) }, (_, i) => format(addDays(start, i), "yyyy-MM-dd"))
}

export function dayColumns(selectedDays: Iterable<string>): string[] {
    const chosen = new Set(selectedDays)
    return WEEKDAY_SHORT.filter((day) => chosen.has(day))
}

export function columnsForGrid(grid: Pick<TimeTableGrid, "dateMode" | "startDate" | "endDate" | "selectedDays">): string[] {
    return grid.dateMode === "days"
        ? dayColumns(grid.selectedDays ?? [])
        : dateColumns(dateKey(grid.startDate), dateKey(grid.endDate))
}

export function columnHeading(column: string, dateMode: DateMode): { top: string; bottom: string | null } {
    if (dateMode === "days") return { top: column, bottom: null }
    const date = parseISO(column)
    return { top: format(date, "eee"), bottom: format(date, "d MMM") }
}

// ── Cells and stored slots ───────────────────────────────────────────────────

export const cellKey = (column: string, label: string): string => `${column}-${label}`

export function splitCellKey(key: string, dateMode: DateMode): { column: string; label: string; startTime: string; endTime: string } {
    const cut = dateMode === "dates" ? 10 : key.indexOf("-")
    const column = key.slice(0, cut)
    const label = key.slice(cut + 1)
    const lastDash = label.lastIndexOf("-")
    return { column, label, startTime: label.slice(0, lastDash), endTime: label.slice(lastDash + 1) }
}

function slotColumn(slot: TimeSlot, dateMode: DateMode): string {
    return dateMode === "days" ? (slot.day ?? "").slice(0, 3) : dateKey(slot.date)
}

export function slotsToCellKeys(slots: readonly TimeSlot[], dateMode: DateMode): Set<string> {
    return new Set(slots.map((slot) => cellKey(slotColumn(slot, dateMode), `${slot.startTime}-${slot.endTime}`)))
}

export function cellKeysToSlots(keys: Iterable<string>, dateMode: DateMode, slotMode: SlotMode): TimeSlot[] {
    return Array.from(keys, (key) => {
        const { column, startTime, endTime } = splitCellKey(key, dateMode)
        if (dateMode === "days") {
            const short = WEEKDAY_SHORT.find((d) => d === column) ?? "Mon"
            return { date: new Date(0), day: WEEKDAY_FULL[short], startTime, endTime, slotMode }
        }
        const date = dateFromKey(column)
        return { date, day: WEEKDAY_FULL[WEEKDAY_SHORT[date.getUTCDay()]], startTime, endTime, slotMode }
    })
}

/** Who marked each cell, from stored availability. `exclude` leaves one person out (the viewer). */
export function availabilityByCell(
    blockedTimes: Record<string, TimeSlot[]>,
    dateMode: DateMode,
    exclude?: string,
): Map<string, string[]> {
    const byCell = new Map<string, string[]>()
    for (const [email, slots] of Object.entries(blockedTimes)) {
        if (email === exclude || !Array.isArray(slots)) continue
        for (const key of slotsToCellKeys(slots, dateMode)) {
            const people = byCell.get(key)
            if (people) people.push(email)
            else byCell.set(key, [email])
        }
    }
    return byCell
}

export interface BestTime {
    key: string
    column: string
    label: string
    people: string[]
}

/** The cells most people can make, counting the viewer's unsaved selection. Empty if nobody has marked anything. */
export function bestTimes(others: Map<string, string[]>, mine: ReadonlySet<string>, me: string, dateMode: DateMode): BestTime[] {
    const counts = new Map<string, string[]>()
    for (const [key, people] of others) counts.set(key, [...people])
    for (const key of mine) counts.set(key, [me, ...(counts.get(key) ?? [])])

    let max = 0
    for (const people of counts.values()) max = Math.max(max, people.length)
    if (max === 0) return []

    return [...counts.entries()]
        .filter(([, people]) => people.length === max)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, people]) => {
            const { column, label } = splitCellKey(key, dateMode)
            return { key, column, label, people }
        })
}

/** How many people have marked at least one cell. */
export function countResponses(blockedTimes: Record<string, TimeSlot[]>): number {
    return Object.values(blockedTimes).filter((slots) => Array.isArray(slots) && slots.length > 0).length
}

/** "riya_sharma_ug25@ashoka.edu.in" → "Riya". */
export function displayName(email: string): string {
    const local = email.split("@")[0] ?? email
    const first = local.split("_")[0] ?? local
    return first.replace(/[.]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

/** One-line summary: "3 Dec to 9 Dec · 30 minutes" or "Mon, Wed · 1 hour". */
export function describeSchedule(grid: Pick<TimeTableGrid, "dateMode" | "startDate" | "endDate" | "selectedDays" | "slotMode" | "customSlotDuration">): string {
    const length = SLOT_LENGTH_LABELS[slotLengthOf(grid)]
    if (grid.dateMode === "days") {
        const days = dayColumns(grid.selectedDays ?? [])
        return `${days.length ? days.join(", ") : "No days"} · ${length}`
    }
    const start = parseISO(dateKey(grid.startDate))
    const end = parseISO(dateKey(grid.endDate))
    return `${format(start, "d MMM")} to ${format(end, "d MMM")} · ${length}`
}

// ── Google Calendar invite link ──────────────────────────────────────────────

function parseClock(time: string): { hours: number; minutes: number } {
    const meridiem = time.slice(-2).toLowerCase()
    const [h, m] = time.slice(0, -2).split(":").map(Number)
    let hours = Number.isNaN(h) ? 0 : h
    const minutes = Number.isNaN(m) ? 0 : m
    if (meridiem === "pm" && hours < 12) hours += 12
    if (meridiem === "am" && hours === 12) hours = 0
    return { hours, minutes }
}

const pad = (n: number) => String(n).padStart(2, "0")

function gcalStamp(day: Date, time: string): string {
    const { hours, minutes } = parseClock(time)
    return `${day.getFullYear()}${pad(day.getMonth() + 1)}${pad(day.getDate())}T${pad(hours)}${pad(minutes)}00`
}

/**
 * A prefilled Google Calendar "new event" link for one cell, in IST. In days mode it repeats
 * weekly from the next occurrence of that day.
 */
export function calendarInviteUrl(options: { title: string; column: string; label: string; dateMode: DateMode; invitees: string[] }): string {
    const { title, column, label, dateMode, invitees } = options
    const lastDash = label.lastIndexOf("-")
    const startTime = label.slice(0, lastDash)
    const endTime = label.slice(lastDash + 1)

    let day: Date
    const params = new URLSearchParams({
        action: "TEMPLATE",
        text: title || "Meeting",
        ctz: "Asia/Kolkata",
        details: `Scheduled with MeetCat CommonTime for ${column} ${label}.`,
    })
    if (invitees.length) params.set("add", invitees.join(","))

    if (dateMode === "days") {
        const target = Math.max(0, WEEKDAY_SHORT.findIndex((d) => d === column))
        const today = new Date()
        const ahead = (target - today.getDay() + 7) % 7 || 7
        day = addDays(today, ahead)
        params.set("recur", `RRULE:FREQ=WEEKLY;BYDAY=${column.slice(0, 2).toUpperCase()}`)
    } else {
        day = parseISO(column)
    }
    params.set("dates", `${gcalStamp(day, startTime)}/${gcalStamp(day, endTime)}`)
    return `https://calendar.google.com/calendar/render?${params.toString()}`
}

// ── Slots: painted cells to bookable times ───────────────────────────────────

/** India Standard Time, UTC+05:30 all year (no daylight saving). */
export const IST_OFFSET_MIN = 330
/** Grid rows start at 8am; a row labelled earlier (12am to 3am) is the night after its column's day. */
const DAY_START_MIN = 8 * 60
const MINUTE_MS = 60_000

function minutesOf(time: string): number {
    const { hours, minutes } = parseClock(time)
    return hours * 60 + minutes
}

/** A cell's start and end, in minutes after its column's midnight (IST). Rows after midnight go past 1440. */
export function cellMinutes(startTime: string, endTime: string): { start: number; end: number } {
    let start = minutesOf(startTime)
    if (start < DAY_START_MIN) start += 24 * 60
    let end = minutesOf(endTime)
    while (end <= start) end += 24 * 60
    return { start, end }
}

/** The UTC instant `minutes` after midnight IST of `column` ("YYYY-MM-DD"). */
export function istToUtc(column: string, minutes: number): Date {
    return new Date(dateFromKey(column).getTime() + (minutes - IST_OFFSET_MIN) * MINUTE_MS)
}

/** One canonical ISO string per instant, so slot keys always match. Null if not a date. */
export function slotKey(value: string | Date): string | null {
    const date = typeof value === "string" ? new Date(value) : value
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Painted cells merged into continuous windows, as UTC milliseconds, earliest first. */
export function paintedWindows(cells: readonly TimeSlot[]): { start: number; end: number }[] {
    const spans = cells
        .map((cell) => {
            const { start, end } = cellMinutes(cell.startTime, cell.endTime)
            const column = dateKey(cell.date)
            return { start: istToUtc(column, start).getTime(), end: istToUtc(column, end).getTime() }
        })
        .filter((span) => Number.isFinite(span.start) && Number.isFinite(span.end))
        .sort((a, b) => a.start - b.start)

    const windows: { start: number; end: number }[] = []
    for (const span of spans) {
        const last = windows.at(-1)
        if (last && span.start <= last.end) last.end = Math.max(last.end, span.end)
        else windows.push({ ...span })
    }
    return windows
}

/**
 * Every slot a page offers: from the start of each painted window, one every `duration + buffer`
 * minutes, each fitting inside its window (PRD §14.4).
 */
export function generateSlots(cells: readonly TimeSlot[], durationMin: number, bufferMin: number): SlotTime[] {
    const length = durationMin * MINUTE_MS
    const step = (durationMin + bufferMin) * MINUTE_MS
    const slots: SlotTime[] = []
    for (const window of paintedWindows(cells)) {
        for (let start = window.start; start + length <= window.end; start += step) {
            slots.push({ start: new Date(start).toISOString(), end: new Date(start + length).toISOString() })
        }
    }
    return slots
}

/** True when [aStart, aEnd) and [bStart, bEnd) share any time. Milliseconds. */
export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
    return aStart < bEnd && bStart < aEnd
}

// ── Slots: booking answers ───────────────────────────────────────────────────

export type AnswersCheck = { ok: true; answers: Answers } | { ok: false; fieldId: string; message: string }

/**
 * Checks a booker's answers against the page's questions and returns only what the questions
 * ask for. Hidden questions take their value from `hiddenValues` (set by a linked tool), never
 * from the booker. Shared by the booking form and the booking route.
 */
export function checkAnswers(fields: readonly CustomField[], given: Answers, hiddenValues: Record<string, string> = {}): AnswersCheck {
    const answers: Answers = {}
    for (const field of fields) {
        if (field.hidden) {
            const value = hiddenValues[field.id]
            if (value !== undefined) answers[field.id] = value
            continue
        }
        const raw = given[field.id]
        const fail = (message: string): AnswersCheck => ({ ok: false, fieldId: field.id, message })

        switch (field.type) {
            case "short_text":
            case "long_text": {
                const text = typeof raw === "string" ? raw.trim() : ""
                const max = field.type === "short_text" ? MAX_SHORT_ANSWER : MAX_LONG_ANSWER
                if (!text) {
                    if (field.required) return fail(`Answer "${field.label}".`)
                    break
                }
                if (text.length > max) return fail(`Keep "${field.label}" under ${max} characters.`)
                answers[field.id] = text
                break
            }
            case "single_choice": {
                const choice = typeof raw === "string" ? raw : ""
                if (!choice) {
                    if (field.required) return fail(`Pick an answer for "${field.label}".`)
                    break
                }
                if (!field.options?.includes(choice)) return fail(`Pick one of the listed answers for "${field.label}".`)
                answers[field.id] = choice
                break
            }
            case "multi_choice": {
                const picked = Array.isArray(raw) ? [...new Set(raw)] : []
                if (picked.some((choice) => !field.options?.includes(choice))) {
                    return fail(`Pick from the listed answers for "${field.label}".`)
                }
                if (picked.length === 0) {
                    if (field.required) return fail(`Pick at least one answer for "${field.label}".`)
                    break
                }
                answers[field.id] = picked
                break
            }
            case "checkbox": {
                const checked = raw === true
                if (field.required && !checked) return fail(`Tick "${field.label}" to book.`)
                answers[field.id] = checked
                break
            }
        }
    }
    return { ok: true, answers }
}

// ── Slots: showing times (always IST) ────────────────────────────────────────

/** The IST wall clock of an instant, read through UTC getters (IST has no daylight saving). */
function istClock(value: string | Date): Date {
    const ms = typeof value === "string" ? Date.parse(value) : value.getTime()
    return new Date(ms + IST_OFFSET_MIN * MINUTE_MS)
}

/** "YYYY-MM-DD" of the IST calendar day an instant falls on. */
export function istDateKey(value: string | Date): string {
    return istClock(value).toISOString().slice(0, 10)
}

/** "10:30am" in IST. */
export function formatIstTime(value: string | Date): string {
    const clock = istClock(value)
    const hours = clock.getUTCHours()
    const minutes = clock.getUTCMinutes()
    const h12 = hours % 12 === 0 ? 12 : hours % 12
    return `${h12}:${pad(minutes)}${hours < 12 ? "am" : "pm"}`
}

/** "Wed 3 Dec" (or another date-fns pattern) for the IST day an instant falls on. */
export function formatIstDay(value: string | Date, pattern = "eee d MMM"): string {
    return format(parseISO(istDateKey(value)), pattern)
}

/** "Wed 3 Dec" for a "YYYY-MM-DD" key. */
export function formatDayKey(key: string, pattern = "eee d MMM"): string {
    return format(parseISO(key), pattern)
}

export type PartOfDay = "Morning" | "Afternoon" | "Evening"
export const PARTS_OF_DAY: readonly PartOfDay[] = ["Morning", "Afternoon", "Evening"]

/** Before noon is morning, before 5pm afternoon, the rest (late night included) evening. IST. */
export function partOfDay(value: string | Date): PartOfDay {
    const hours = istClock(value).getUTCHours()
    if (hours >= 5 && hours < 12) return "Morning"
    if (hours >= 12 && hours < 17) return "Afternoon"
    return "Evening"
}

/** "30 min", "1 hour", "1.5 hours". */
export function durationLabel(minutes: number): string {
    if (minutes < 60) return `${minutes} min`
    const hours = minutes / 60
    return `${hours} hour${hours === 1 ? "" : "s"}`
}

/** "One-on-one" or "Groups of 8". */
export function capacityLabel(capacity: number): string {
    return capacity <= 1 ? "One-on-one" : `Groups of ${capacity}`
}

/** Slots grouped by the IST day they start on, days and slots in time order. */
export function slotsByDay<T extends { start: string }>(slots: readonly T[]): { day: string; slots: T[] }[] {
    const days = new Map<string, T[]>()
    for (const slot of [...slots].sort((a, b) => a.start.localeCompare(b.start))) {
        const day = istDateKey(slot.start)
        const list = days.get(day)
        if (list) list.push(slot)
        else days.set(day, [slot])
    }
    return [...days.entries()].map(([day, list]) => ({ day, slots: list }))
}

// ── Email lists (invitees, access lists) ─────────────────────────────────────

/** The same check the schema uses, so the wizard and the server agree. */
const EmailCheck = z.string().email()

/** Emails pasted as one text: split on commas, semicolons, spaces and new lines, lowercased, deduplicated. */
export function parseEmailList(text: string): { emails: string[]; invalid: string[] } {
    const emails = new Set<string>()
    const invalid: string[] = []
    for (const part of text.split(/[\s,;]+/)) {
        const value = part.trim().replace(/^<|>$/g, "").toLowerCase()
        if (!value) continue
        if (EmailCheck.safeParse(value).success) emails.add(value)
        else invalid.push(part.trim())
    }
    return { emails: [...emails], invalid }
}
