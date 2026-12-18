/**
 * MeetCat types, shared by CommonTime and Slots, their pages and their routes.
 * The grid types are the ones when2meet used; stored records keep this shape.
 */

export type Weekday = "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";

export type SlotMode = "default" | "ashoka" | "custom";

export interface TimeSlot {
    date: Date;
    day: Weekday;
    startTime: string;
    endTime: string;
    slotMode: SlotMode;
}

export interface TimeTableGrid {
    dateMode: "dates" | "days";
    startDate: Date;
    endDate: Date;
    /** e.g. ['Sun', 'Mon', 'Wed'], used in day mode */
    selectedDays?: string[];
    slotMode: SlotMode;
    customSlotDuration: 30 | 60;
    /** Strapi user id of the creator, as a string. Older records may hold an email. */
    owner: string;
    /** User ids and emails of everyone who has opened or responded. */
    users: string[];
    /** Availability keyed by respondent email. */
    blockedTimes: Record<string, TimeSlot[]>;
    onlyShareOwnerAvail: boolean;
    /** Times locked by the owner. */
    lockedTimes: TimeSlot[];
    uid: string;
}

export interface TimeTableDraft {
    title: string;
    grid: TimeTableGrid;
}

export interface TimeTableWithOwnership extends TimeTableDraft {
    isOwner: boolean;
}

export type MeetCatKind = "common_time" | "slots";
export type MeetCatStatus = "active" | "paused" | "closed";

/** A `when2meet-drafts` record, flattened and normalised. */
export interface MeetCatRecord {
    id: number;
    uid: string;
    title: string;
    grid: TimeTableGrid;
    kind: MeetCatKind;
    slug: string | null;
    status: MeetCatStatus;
    ownerId: number | null;
    linkedSource: string | null;
    linkedRef: string | null;
    createdAt: string | null;
    /** Slots settings as stored, unchecked. Null on CommonTimes. Parse with `SlotsConfigSchema`. */
    config: unknown;
}

/** One row in "My CommonTimes". */
export interface CommonTimeSummary {
    uid: string;
    slug: string | null;
    title: string;
    createdAt: string | null;
    dateMode: TimeTableGrid["dateMode"];
    startDate: string | null;
    endDate: string | null;
    selectedDays: string[];
    slotMode: SlotMode;
    customSlotDuration: 30 | 60;
    responses: number;
    /** Up to 3 people who have answered, for the initials on the card. */
    respondents: string[];
}

/** Props for pages under a `[id]` segment (uid or slug). */
export interface MeetCatIdPageProps {
    params: Promise<{ id: string }>;
}

// ── API contracts ────────────────────────────────────────────────────────────

export interface CreateCommonTimeResponse {
    uid: string;
    slug: string | null;
}

export interface CommonTimeResponse extends TimeTableWithOwnership {
    slug: string | null;
    status: MeetCatStatus;
}

// ── Slots ────────────────────────────────────────────────────────────────────

export type SlotsDuration = 15 | 20 | 30 | 45 | 60 | 90 | 120;
export type SlotsBuffer = 0 | 5 | 10 | 15 | 30;

export type CustomFieldType = "short_text" | "long_text" | "single_choice" | "multi_choice" | "checkbox";

export interface CustomField {
    /** Stable id, the key in `answers`. */
    id: string;
    label: string;
    type: CustomFieldType;
    required: boolean;
    /** Choice types only. */
    options?: string[];
    /** Filled from `inviteeMeta` on the server, never shown to the booker. */
    hidden?: boolean;
}

export type SlotsVenue = { kind: "text"; text: string } | { kind: "meet" } | null;

export interface SlotOverride {
    leaderEmail?: string;
    venue?: string;
    capacity?: number;
}

export type SlotsAccess = { mode: "anyone" } | { mode: "list"; emails: string[] };

/** A Slots page's settings, stored in `config` (PRD §5). */
export interface SlotsConfig {
    durationMin: SlotsDuration;
    /** 1 is one-on-one, more is a group slot. */
    capacity: number;
    bufferMin: SlotsBuffer;
    minNoticeHours: number;
    maxPerPerson: number;
    venue: SlotsVenue;
    /** Added to every event. */
    invitees: string[];
    /** Keyed by slot start, ISO UTC. */
    slotOverrides: Record<string, SlotOverride>;
    fields: CustomField[];
    access: SlotsAccess;
    /** Hidden values set by linked tools: email -> field id -> value. */
    inviteeMeta: Record<string, Record<string, string>>;
    disclaimer?: string;
    timezone: "Asia/Kolkata";
}

/**
 * A Slots page. `grid.lockedTimes` holds the owner's painted availability in 30-minute cells
 * (IST labels); `grid.blockedTimes` stays empty.
 */
export interface SlotsPage extends MeetCatRecord {
    config: SlotsConfig;
}

/** One bookable time, start and end in ISO UTC. The start is the slot's identity. */
export interface SlotTime {
    start: string;
    end: string;
}

export type AnswerValue = string | string[] | boolean;
export type Answers = Record<string, AnswerValue>;

export type BookingStatus = "confirmed" | "cancelled";

export interface Booking {
    uid: string;
    pageUid: string;
    start: string;
    end: string;
    bookerEmail: string;
    bookerName: string;
    answers: Answers;
    status: BookingStatus;
    googleEventId: string | null;
    cancelledBy: "booker" | "owner" | null;
    createdAt: string | null;
}

/** A slot as a booker sees it: never who else booked it. */
export interface FreeSlot extends SlotTime {
    /** Places left, for group slots. */
    spotsLeft: number;
    venue: string | null;
}

/** What a booker may see of a page. */
export interface PublicSlotsPage {
    uid: string;
    slug: string | null;
    title: string;
    /** The owner's display name, from the email saved in `grid.users`. */
    host: string;
    status: MeetCatStatus;
    durationMin: SlotsDuration;
    capacity: number;
    /** Confirmed upcoming bookings one person may hold on the page. */
    maxPerPerson: number;
    venue: SlotsVenue;
    /** Visible fields only. */
    fields: CustomField[];
    disclaimer: string | null;
    startDate: string;
    endDate: string;
}

export interface SlotsAvailabilityResponse {
    page: PublicSlotsPage;
    slots: FreeSlot[];
    /** The caller's confirmed bookings on this page. */
    myBookings: Booking[];
}

/** One row in "My Slots pages". */
export interface SlotsSummary {
    uid: string;
    slug: string | null;
    title: string;
    status: MeetCatStatus;
    createdAt: string | null;
    startDate: string;
    endDate: string;
    durationMin: SlotsDuration;
    capacity: number;
    upcomingBookings: number;
    /** Start of the earliest upcoming confirmed booking, ISO UTC. */
    nextBookingAt: string | null;
}

export interface SlotsListResponse {
    pages: SlotsSummary[];
    /** Upcoming bookings the caller made on anyone's page. */
    bookings: (Booking & { pageTitle: string; pageSlug: string | null })[];
}

export interface SlotsOwnerResponse {
    page: SlotsPage;
    bookings: Booking[];
}

export interface CreateSlotsResponse {
    uid: string;
    slug: string | null;
}

/** Why a booking was refused, for the booking page to explain. */
export type BookingRefusal = "slot_unavailable" | "limit_reached" | "calendar_unavailable" | "closed" | "not_invited";
