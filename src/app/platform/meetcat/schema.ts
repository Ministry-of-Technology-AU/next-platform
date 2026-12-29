import { z } from "zod";

/**
 * zod schemas for everything MeetCat sends across a boundary: request bodies and the grid JSON
 * stored in Strapi. Client-safe, so pages and routes share them.
 */

const MAX_SLOTS_PER_PERSON = 5000;
const MAX_PEOPLE = 1000;

export const WeekdaySchema = z.enum(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
export const SlotModeSchema = z.enum(["default", "ashoka", "custom"]);

export const TimeSlotSchema = z.object({
    date: z.coerce.date(),
    day: WeekdaySchema,
    startTime: z.string().max(10),
    endTime: z.string().max(10),
    slotMode: SlotModeSchema,
});

export const TimeTableGridSchema = z.object({
    dateMode: z.enum(["dates", "days"]),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    selectedDays: z.array(z.string().max(3)).max(7).optional(),
    slotMode: SlotModeSchema,
    customSlotDuration: z.union([z.literal(30), z.literal(60)]),
    owner: z.string().max(200).catch(""),
    users: z.array(z.string().max(200)).max(MAX_PEOPLE).catch([]),
    blockedTimes: z
        .record(z.string().max(200), z.array(TimeSlotSchema).max(MAX_SLOTS_PER_PERSON))
        .refine((value) => Object.keys(value).length <= MAX_PEOPLE, "Too many respondents")
        .catch({}),
    onlyShareOwnerAvail: z.boolean().catch(false),
    lockedTimes: z.array(TimeSlotSchema).max(MAX_SLOTS_PER_PERSON).catch([]),
    uid: z.string().max(100).catch(""),
});

const RESERVED_SLUGS = new Set(["new", "edit", "manage", "export"]);
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Every MeetCat uid is a UUID (uuid v4, then randomUUID), and no slug may look like one. */
export function isUuidShaped(value: string): boolean {
    return UUID_SHAPE.test(value.toLowerCase());
}

/** Lowercase letters, digits and hyphens, 3 to 40 characters, no leading or trailing hyphen. */
export const SlugSchema = z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/, "Use 3 to 40 lowercase letters, digits or hyphens")
    // Route segments under /common-time and /slots; a slug with these names could never be opened.
    .refine((slug) => !RESERVED_SLUGS.has(slug), "That link is reserved. Try another.")
    // Lookups try uids first, so a uid-shaped slug could open someone else's page.
    .refine((slug) => !UUID_SHAPE.test(slug), "That looks like an ID. Use words instead.");

export const TimeTableDraftSchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(200),
    grid: TimeTableGridSchema,
});

export const CreateCommonTimeBodySchema = z.object({
    timetable: TimeTableDraftSchema,
    slug: SlugSchema.optional(),
});

export const UpdateCommonTimeBodySchema = z.object({
    timetable: TimeTableDraftSchema,
    /** true: a respondent saving their own availability. false: the owner changing settings. */
    isAvailabilityUpdate: z.boolean(),
    /** Owner settings only. A string sets the custom link, null removes it, absent leaves it. */
    slug: SlugSchema.nullable().optional(),
});

export type CreateCommonTimeBody = z.infer<typeof CreateCommonTimeBodySchema>;
export type UpdateCommonTimeBody = z.infer<typeof UpdateCommonTimeBodySchema>;

// ── Slots ────────────────────────────────────────────────────────────────────

export const SLOTS_DURATIONS = [15, 20, 30, 45, 60, 90, 120] as const;
export const SLOTS_BUFFERS = [0, 5, 10, 15, 30] as const;
export const MAX_FIELDS = 15;
export const MAX_SHORT_ANSWER = 500;
export const MAX_LONG_ANSWER = 5000;
const MAX_EMAILS = 2000;
const MAX_CAPACITY = 500;

const EmailSchema = z.string().trim().toLowerCase().email().max(200);
const DurationSchema = z.union([z.literal(15), z.literal(20), z.literal(30), z.literal(45), z.literal(60), z.literal(90), z.literal(120)]);
const BufferSchema = z.union([z.literal(0), z.literal(5), z.literal(10), z.literal(15), z.literal(30)]);

export const CustomFieldSchema = z
    .object({
        id: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
        label: z.string().trim().min(1, "Give every question a label").max(200),
        type: z.enum(["short_text", "long_text", "single_choice", "multi_choice", "checkbox"]),
        required: z.boolean(),
        options: z.array(z.string().trim().min(1).max(200)).max(30).optional(),
        hidden: z.boolean().optional(),
    })
    .refine(
        (field) => !(field.type === "single_choice" || field.type === "multi_choice") || (field.options?.length ?? 0) >= 2,
        "Choice questions need at least 2 options",
    );

export const SlotsVenueSchema = z
    .discriminatedUnion("kind", [
        z.object({ kind: z.literal("text"), text: z.string().trim().min(1).max(300) }),
        z.object({ kind: z.literal("meet") }),
    ])
    .nullable();

export const SlotOverrideSchema = z.object({
    leaderEmail: EmailSchema.optional(),
    venue: z.string().trim().min(1).max(300).optional(),
    capacity: z.number().int().min(1).max(MAX_CAPACITY).optional(),
});

export const SlotsAccessSchema = z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("anyone") }),
    z.object({ mode: z.literal("list"), emails: z.array(EmailSchema).min(1, "Add at least one email").max(MAX_EMAILS) }),
]);

/** Everything a creator sets on a Slots page. Defaults match PRD §5. */
export const SlotsConfigSchema = z
    .object({
        durationMin: DurationSchema,
        capacity: z.number().int().min(1).max(MAX_CAPACITY).default(1),
        bufferMin: BufferSchema.default(0),
        minNoticeHours: z.number().int().min(0).max(24 * 30).default(12),
        maxPerPerson: z.number().int().min(1).max(50).default(1),
        venue: SlotsVenueSchema.default(null),
        invitees: z.array(EmailSchema).max(50).default([]),
        slotOverrides: z.record(z.string().datetime(), SlotOverrideSchema).default({}),
        fields: z.array(CustomFieldSchema).max(MAX_FIELDS, `Up to ${MAX_FIELDS} questions`).default([]),
        access: SlotsAccessSchema.default({ mode: "anyone" }),
        inviteeMeta: z.record(z.string(), z.record(z.string(), z.string().max(MAX_LONG_ANSWER))).default({}),
        disclaimer: z.string().trim().max(2000).optional(),
        timezone: z.literal("Asia/Kolkata").default("Asia/Kolkata"),
    })
    .refine((config) => new Set(config.fields.map((f) => f.id)).size === config.fields.length, "Two questions share an id");

/**
 * The grid a Slots page stores: a date range plus painted 30-minute cells in `lockedTimes`.
 * Owner, users and responses are set on the server.
 */
export const SlotsGridSchema = z
    .object({
        startDate: z.coerce.date(),
        endDate: z.coerce.date(),
        lockedTimes: z.array(TimeSlotSchema).min(1, "Paint at least one time you're free").max(MAX_SLOTS_PER_PERSON),
    })
    .refine((grid) => grid.endDate >= grid.startDate, "The end date is before the start date")
    .refine(
        (grid) => grid.lockedTimes.every((cell) => cell.date >= grid.startDate && cell.date <= grid.endDate),
        "Some painted times fall outside the dates you picked",
    )
    .refine((grid) => grid.endDate.getTime() - grid.startDate.getTime() <= 30 * 24 * 60 * 60 * 1000, "Pick at most 31 days");

export const CreateSlotsBodySchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(200),
    grid: SlotsGridSchema,
    config: SlotsConfigSchema,
    slug: SlugSchema.optional(),
});

export const UpdateSlotsBodySchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(200).optional(),
    grid: SlotsGridSchema.optional(),
    config: SlotsConfigSchema.optional(),
    /** A string sets the custom link, null removes it, absent leaves it. */
    slug: SlugSchema.nullable().optional(),
    status: z.enum(["active", "paused", "closed"]).optional(),
});

export const AnswerValueSchema = z.union([z.string().max(MAX_LONG_ANSWER), z.array(z.string().max(200)).max(30), z.boolean()]);

export const BookingBodySchema = z.object({
    start: z.string().datetime(),
    answers: z.record(z.string().max(40), AnswerValueSchema).default({}),
});

export const AvailabilityQuerySchema = z.object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
});

export type SlotsConfigInput = z.input<typeof SlotsConfigSchema>;
export type CreateSlotsBody = z.infer<typeof CreateSlotsBodySchema>;
export type UpdateSlotsBody = z.infer<typeof UpdateSlotsBodySchema>;
export type BookingBody = z.infer<typeof BookingBodySchema>;
