import "server-only";

import type { MeetCatRecord, SlotsPage } from "../types";

interface Viewer {
    uid: number | null;
    email: string;
}

/**
 * True when the viewer created this record. Uses the `owner` relation, and falls back to
 * `grid.owner` for records made before the relation existed (it holds a user id, or an email
 * on the oldest ones).
 */
export function isPageOwner(record: MeetCatRecord, viewer: Viewer): boolean {
    if (record.ownerId !== null) return viewer.uid !== null && record.ownerId === viewer.uid;
    const legacyOwner = record.grid.owner;
    if (!legacyOwner) return false;
    if (viewer.uid !== null && legacyOwner === String(viewer.uid)) return true;
    return legacyOwner.toLowerCase() === viewer.email.toLowerCase();
}

/** Whether this email may book on a Slots page: everyone signed in, or only the listed emails. */
export function isInvited(page: SlotsPage, email: string): boolean {
    if (page.config.access.mode === "anyone") return true;
    const me = email.toLowerCase();
    return page.config.access.emails.some((listed) => listed.toLowerCase() === me);
}
