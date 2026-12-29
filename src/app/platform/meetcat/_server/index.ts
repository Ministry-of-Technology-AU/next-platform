import "server-only";

/**
 * MeetCat's server API for other tools (PRD §6). Import from here, not from the files behind it.
 * Example: inductions creates a Slots page per round with `createSlotsPage({ ..., linkedSource:
 * "inductions", linkedRef: roundId }, owner)`, attaches hidden values with `setInviteeMeta`, and
 * reads who booked with `listBookings`.
 */

// CommonTime
export { getMeetCatRecord as getCommonTime, createCommonTime, listOwnedCommonTimes } from "./pages";
export { isPageOwner, isInvited } from "./access";

// Slots
export { createSlotsPage, getSlotsPage, findPagesByLink, setInviteeMeta, listBookings, type CreateSlotsInput } from "./slots";
export { bookSlot, cancelBooking, closeSlotsPageAndCancel, type BookResult, type CancelResult } from "./booking";
export { availableSlots } from "./availability";
export { listBookingsByEmail, type BookingQuery, type BookingRow } from "./bookings";
