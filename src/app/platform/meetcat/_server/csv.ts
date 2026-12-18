import "server-only";

import { csvEscape } from "@/lib/forms/api-helpers";
import type { AnswerValue, SlotsPage } from "../types";
import type { BookingRow } from "./bookings";

/** Bookings as CSV (PRD U17): one row per booking, one column per question, hidden ones included. */

const IST = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function istTime(iso: string | null): string {
    if (!iso) return "";
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? "" : IST.format(date);
}

function answerText(value: AnswerValue | undefined): string {
    if (value === undefined) return "";
    if (Array.isArray(value)) return value.join("; ");
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return value;
}

export function bookingsCsv(page: SlotsPage, rows: readonly BookingRow[]): string {
    const fields = page.config.fields;
    const header = ["Start (IST)", "End (IST)", "Name", "Email", "Status", "Cancelled by", "Booked at (IST)", ...fields.map((f) => f.label)];
    const lines = rows.map((row) => [
        istTime(row.start),
        istTime(row.end),
        row.bookerName,
        row.bookerEmail,
        row.status,
        row.cancelledBy ?? "",
        istTime(row.createdAt),
        ...fields.map((f) => answerText(row.answers[f.id])),
    ]);
    // BOM so Excel reads UTF-8 names correctly; Google Sheets ignores it.
    return `﻿${[header, ...lines].map((line) => line.map(csvEscape).join(",")).join("\r\n")}\r\n`;
}
