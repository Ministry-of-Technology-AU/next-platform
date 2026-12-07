import type { Developer } from "@/components/developer-credits";
import type { CustomFieldType } from "./types";

/** Static MeetCat data: credits and grid time labels (IST). */

// Placeholder list, to be formalised before launch (PRD §10).
export const MEETCAT_CREDITS: readonly Developer[] = [
    { name: "Vaani Goenka", role: "Lead Developer (when2meet)" },
    { name: "Soham Tulsyan", role: "Lead Developer (MeetCat)" },
];

export const ASHOKA_TIME_SLOTS = [
    "8:30am-10:00am",
    "10:10am-11:40am",
    "11:50am-1:20pm",
    "1:30pm-2:30pm",
    "2:30pm-3:00pm",
    "3:00pm-4:30pm",
    "4:40pm-6:10pm",
    "6:20pm-7:50pm",
    "8:00pm-9:00pm",
    "9:00pm-10:00pm",
    "10:00pm-11:00pm",
    "11:00pm-12:00am",
    "12:00am-1:00am",
    "1:00am-2:00am",
    "2:00am-3:00am",
] as const;

export const HOUR_SLOTS = [
    "8:00am-9:00am",
    "9:00am-10:00am",
    "10:00am-11:00am",
    "11:00am-12:00pm",
    "12:00pm-1:00pm",
    "1:00pm-2:00pm",
    "2:00pm-3:00pm",
    "3:00pm-4:00pm",
    "4:00pm-5:00pm",
    "5:00pm-6:00pm",
    "6:00pm-7:00pm",
    "7:00pm-8:00pm",
    "8:00pm-9:00pm",
    "9:00pm-10:00pm",
    "10:00pm-11:00pm",
    "11:00pm-12:00am",
    "12:00am-1:00am",
    "1:00am-2:00am",
    "2:00am-3:00am",
] as const;

export const THIRTY_MIN_SLOTS = [
    "8:00am-8:30am",
    "8:30am-9:00am",
    "9:00am-9:30am",
    "9:30am-10:00am",
    "10:00am-10:30am",
    "10:30am-11:00am",
    "11:00am-11:30am",
    "11:30am-12:00pm",
    "12:00pm-12:30pm",
    "12:30pm-1:00pm",
    "1:00pm-1:30pm",
    "1:30pm-2:00pm",
    "2:00pm-2:30pm",
    "2:30pm-3:00pm",
    "3:00pm-3:30pm",
    "3:30pm-4:00pm",
    "4:00pm-4:30pm",
    "4:30pm-5:00pm",
    "5:00pm-5:30pm",
    "5:30pm-6:00pm",
    "6:00pm-6:30pm",
    "6:30pm-7:00pm",
    "7:00pm-7:30pm",
    "7:30pm-8:00pm",
    "8:00pm-8:30pm",
    "8:30pm-9:00pm",
    "9:00pm-9:30pm",
    "9:30pm-10:00pm",
    "10:00pm-10:30pm",
    "10:30pm-11:00pm",
    "11:00pm-11:30pm",
    "11:30pm-12:00am",
    "12:00am-12:30am",
    "12:30am-1:00am",
    "1:00am-1:30am",
    "1:30am-2:00am",
    "2:00am-2:30am",
    "2:30am-3:00am",
] as const;

/** Slots question types, as the creator picks them. */
export const FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
    short_text: "Short answer",
    long_text: "Paragraph",
    single_choice: "Pick one",
    multi_choice: "Pick any",
    checkbox: "Tick box",
};
