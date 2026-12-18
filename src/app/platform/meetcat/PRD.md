# MeetCat: PRD
> Status: draft · Area: platform · Owner: Soham Tulsyan

MeetCat replaces when2meet. It holds two tools that share one grid, one data model and one
calendar connection:

- **CommonTime**: find a time that works for a group (today's when2meet).
- **Slots**: a booking page. The creator publishes slots, people book them, and each booking
  lands in the creator's Google Calendar with no double bookings.

Inductions is not touched in this project. It moves onto Slots later, during its own refactor.

---

## 1. Summary

**Problem**
- when2meet works, but a poll is hard to find again once you close the tab. There is no
  "my polls" list.
- Inductions has its own copy of the grid for interview booking. It checks for clashes only
  against other bookings in the same round, never against the interviewer's calendar, so
  interviews kept clashing with the panel's other commitments.
- Each tool that touches a student's Google Calendar builds its own OAuth flow. The semester
  planner's flow throws the token away after one sync.

**Solution**
- One MeetCat entry point with a menu: CommonTime or Slots.
- CommonTime keeps today's behaviour, adds a list of your polls from the last 90 days, a
  step-by-step create flow, and a disabled "Sync my schedule" button.
- Slots is a booking page in the style of Calendly: one-on-one or group slots, custom
  questions, venues, invitees, and a per-slot leader. It reads the creator's calendar and
  hides any slot that clashes.
- A shared Google Calendar connection, made once from the profile page, that any tool can use.
- A small server API so other tools (inductions first) can create and read CommonTimes and
  Slots pages without copying them.

**Who:** any signed-in Ashoka user. Creators are usually organisation leads and course staff.
Bookers and respondents are students, faculty and staff.

**Success criteria**
| # | Criterion | How we measure |
|---|-----------|----------------|
| S1 | Zero bookings created on top of an existing busy event on the creator's calendar | Each booking re-checks the calendar inside the booking lock; count of `409 slot_conflict` responses vs bookings. Any overlap found by hand is a bug |
| S2 | Zero slots booked past capacity | Strapi count of confirmed bookings per slot never exceeds `capacity` |
| S3 | A creator finds a CommonTime made in the last 90 days in one click from the CommonTime home | The list loads from one Strapi query with no search |
| S4 | Every existing `/platform/when2meet/<uid>` link still opens its poll | Redirect test on 5 old uids |
| S5 | A second tool can create a Slots page and read its bookings using only the exports in `meetcat/_server/` | Proven by a test script in M4, and later by inductions |

---

## 2. Users & access

All pages need a signed-in session (the platform default). No new role or `access` grant.

| Who | CommonTime | Slots |
|-----|-----------|-------|
| Any signed-in user | Create, list own, respond to any poll they have the link to | Create (after connecting Google Calendar), list own, book any page open to them |
| Owner of a record | Edit settings, lock times, delete | Edit, pause, close, cancel any booking, see all answers |
| Booker | n/a | See and cancel their own bookings |
| Restricted page, email not on the list | n/a | Sees "This page is invite-only", cannot book (403) |
| Another tool, server-side | Creates and reads through `meetcat/_server/` | Same |

Ownership is checked on the server against `owner` on the record, following the guard-module
pattern in `src/lib/inductions/access.ts`. The guard lives at `meetcat/_server/access.ts`.

---

## 3. Stories & flows

### Stories
| # | Story | Acceptance |
|---|-------|-----------|
| U1 | As a creator, I want to pick CommonTime or Slots from one MeetCat page so that I start the right tool | `/platform/meetcat` shows two cards with name, icon and one-line description. Each opens its tool home |
| U2 | As a creator, I want to see my CommonTimes from the last 90 days so that I can reopen one | CommonTime home lists polls I own, newest first, created within 90 days. Older ones are not shown. Empty state links to create |
| U3 | As a creator, I want to set up a CommonTime one step at a time so that I don't miss a setting | 4 steps: details, dates or days, times, review. Back keeps what I entered. Create is the last step |
| U4 | As a respondent, I want the same grid and heatmap as today so that nothing I know breaks | Grid, heatmap, locked times and "only share owner availability" work as in when2meet |
| U5 | As a respondent, I want to see a "Sync my schedule" button so that I know it is coming | Button is disabled. Tooltip: "Coming soon" |
| U6 | As any user, I want to connect my Google Calendar once so that every tool can use it | Profile page has a Connected accounts card with Connect, the linked Google address and Disconnect. Connecting once makes it available to Slots (and later tools) |
| U7 | As a creator, I want to create a Slots page with a duration, capacity and my available windows so that people can book me | Cannot publish without a connected calendar. Availability is painted on the same grid. Slots are generated from duration and buffer inside the painted windows |
| U8 | As a creator, I want to add custom questions so that I collect what I need at booking | Field types: short text, long text, single choice, multiple choice, checkbox. Each can be required. Up to 15 fields |
| U9 | As a creator, I want to set a venue and invitees so that everyone who should attend gets the invite | Page-level venue (text) or "Add Google Meet link". Page-level invitees are added to every event |
| U10 | As a creator, I want group slots with a leader so that people can book a group discussion run by someone | Capacity above 1 makes a group slot. Per-slot overrides: leader email, venue, capacity. The leader is added to that slot's event |
| U11 | As a creator, I want slots that clash with my calendar hidden so that nobody books me twice | A slot is hidden if any opaque, non-declined event on my primary calendar overlaps it. My own MeetCat event for a group slot does not hide that slot |
| U12 | As a creator, I want to restrict a page to a list of emails so that only invited people can book | Access: anyone signed in, or a list of emails. Others get 403 |
| U13 | As a creator, I want a custom link so that I can share something readable | Optional slug, lowercase letters, digits and hyphens, 3 to 40 characters, unique across MeetCat. The field says live whether the link is free. If it's taken (including two people claiming it at once), 4 random lowercase letters or digits are added to the end and the creator is told. The uid link always works too |
| U14 | As a booker, I want to pick a day, then a time, then answer questions so that booking is quick | Booking creates a Google Calendar invite from the creator to me. I see a confirmation with the time and venue |
| U15 | As a booker or creator, I want to cancel a booking so that the slot frees up | Booker cancels own. Creator cancels any. I am removed from the event; the event is deleted when nobody is left |
| U16 | As another tool, I want to create a page for a set of people and read who booked what so that I don't build my own scheduler | `_server/` exports cover create, read, list bookings by page and by email, cancel. Pages carry `linked_source` and `linked_ref`. Per-invitee hidden values are attached to bookings on the server |
| U17 | As a creator, I want to export bookings as CSV so that I can work with them in a spreadsheet | Export CSV on the manage page downloads one row per booking with every answer as a column. Opens correctly in Google Sheets and Excel |

### Flows

**F1. Connect Google Calendar (happy path)**
1. User presses Connect on the profile page (or on the Slots prompt, which links to the same
   route).
2. `GET /api/platform/integrations/google-calendar/connect` sets a signed `state` cookie bound
   to the session user and redirects to Google consent (scopes `calendar.events`, `openid`,
   `email`; `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`,
   `login_hint` = the user's email).
3. Google redirects to the existing `/api/calendar/callback`. The callback sees the MeetCat
   `state`, checks it against the cookie and the session, exchanges the code, checks the
   Google email equals the session email, encrypts the refresh token, and saves it on the user.
4. Redirects back to the `returnTo` page with `?calendar=connected`.

Edge cases: user denies consent → back to `returnTo` with `?calendar=denied`, nothing stored.
Google email differs from session email → `?calendar=wrong_account`, nothing stored. No
refresh token returned → treat as failure. Token later revoked (`invalid_grant`) → mark the
connection `revoked`, Slots pages of that owner show "Booking is paused" to bookers and a
Reconnect banner to the owner.

The existing semester planner popup flow (callback without MeetCat `state`) keeps working as
it does now.

**F2. Create a CommonTime**: details (title) → dates or days → time range and slot mode
(default, Ashoka, custom 30 or 60) → review → create → land on the poll with the share link.

**F3. Book a slot (happy path)**
1. Booker opens `/platform/meetcat/slots/<slug|uid>`.
2. Server checks access, loads the page, reads the owner's calendar for the visible range,
   removes clashing and full slots, returns free slots.
3. Booker picks a day, a time, answers questions, presses Book.
4. Server takes the page lock, re-reads Strapi bookings and the owner's calendar for that slot,
   then creates (or, for a group slot, adds the booker to) the Google event, then writes the
   booking to Strapi, then releases the lock.
5. Booker sees the confirmation. Google sends the invite email.

Edge cases:
| Case | Result |
|------|--------|
| Slot filled or clashes between view and book | `409 slot_unavailable`, slot list refreshes |
| Booker already has `maxPerPerson` bookings on this page | `409 limit_reached` with their existing booking |
| Owner's calendar disconnected or revoked | `503 calendar_unavailable`, page shows "Booking is paused" |
| Google event created but Strapi write fails | Delete the event (or remove the attendee), return 500. Event id is fixed per slot, so a retry never doubles it |
| Page closed or paused | Booking page shows the state, no slots |
| Slot inside `minNoticeHours` or past `endDate` | Not offered |

**F4. Cancel**: booker or owner presses Cancel → lock → remove attendee from the event (delete
the event if no attendees from bookings remain) → set booking `status = cancelled`.

---

## 4. Screens

Wireframe: no (skipped by the owner) · Design direction: yes, recorded below the screens table

Icons: MeetCat and CommonTime keep `CalendarSearch`. Slots uses `CalendarClock`.

| # | Screen | Route | Purpose · primary action | States | Mobile vs desktop |
|---|--------|-------|-------------------------|--------|-------------------|
| 1 | MeetCat home | `/platform/meetcat` | Choose a tool · press a card | static | Cards stack on mobile, side by side on desktop |
| 2 | CommonTime home | `/platform/meetcat/common-time` | List own polls (90 days) · New CommonTime | loading skeleton, empty, error | List rows become cards on mobile |
| 3 | CommonTime create | `/platform/meetcat/common-time/new` | 4-step wizard · Create | per-step validation, submitting, error | One step per screen on both. Step indicator collapses to "Step 2 of 4" on mobile |
| 4 | CommonTime poll | `/platform/meetcat/common-time/<slug\|uid>` | Mark availability, see heatmap · Save | loading, not found, saving, error | Same layout as today's when2meet page. Adds disabled "Sync my schedule" |
| 5 | Slots home | `/platform/meetcat/slots` | Own pages, own upcoming bookings as a booker, calendar status · New Slots page | not connected (Connect prompt), empty, loading, error | Tabs on mobile: "My pages", "My bookings" |
| 6 | Slots create / edit | `/platform/meetcat/slots/new`, `/platform/meetcat/slots/<uid>/edit` | 6-step wizard · Publish | blocked if not connected, per-step validation, submitting | One step per screen |
| 7 | Slots manage | `/platform/meetcat/slots/<uid>/manage` | Bookings per slot, answers, cancel, copy link, export CSV, pause, close · Copy link | loading, no bookings, error | Table becomes grouped cards on mobile |
| 8 | Booking page | `/platform/meetcat/slots/<slug\|uid>` | Book a slot · Book | loading, paused, closed, invite-only, no free slots, booked (confirmation), error | Desktop: days and times side by side. Mobile: day list, then times, then form |
| 9 | Profile, Connected accounts (the profile page's existing "Linked Account" tab, renamed and shown first) | `/platform/profile` | Connect or disconnect Google Calendar | not connected, connected (shows Google address), revoked (Reconnect), error | Full-width card |

Slots wizard steps: 1 details (title, description, duration, capacity) · 2 dates and
availability (grid) · 3 booking rules (buffer, minimum notice, max bookings per person) ·
4 venue, Meet link, invitees, per-slot overrides · 5 questions · 6 access, custom link,
review, Publish.

### Design direction

Chosen: **steps with a live preview** for both create flows, and a **day strip with time
chips** for the booking page. The design system (`design.md`) is fixed; this decides how its
tokens are used.

**Signature, used with restraint.** The platform mascot is a cat, so MeetCat is its tool. The
cat (`public/mascot.png`) appears only on the booking confirmation and in empty states (`mascot-not-found.png` for invite-only and not found). Nowhere
inside working screens.

**Colour use.** Crimson only for the one primary action per screen and the selected slot or
day. The heatmap mixes `--color-primary` in proportion to how many people marked a cell (full
at 5), so the most popular cell is darkest. Golden yellow marks owner-locked times on CommonTime and "few left" on group
slots, nothing else. Success green only on the booking confirmation.

**Shared wizard shell** (screens 3 and 6)
- Desktop: two panes. Left (about 40%) holds a step rail (done, current, upcoming) above one
  step's fields. Right (about 60%) is a live preview: the grid for CommonTime, the booking page
  as a booker sees it for Slots. On the availability step the preview pane becomes the grid
  editor itself, so painting happens at full size.
- Mobile: one step per screen, step rail collapses to "Step 2 of 6", Back and Next sit in a
  sticky bar at the bottom within thumb reach. A Preview button opens the preview in a
  `Drawer`. The availability step is the exception: the grid shows inline under the step's
  fields, above the sticky bar (built this way in M2 instead of moving the fields into the
  drawer, so the grid is never mounted twice).
- Next validates only the current step and moves focus to the first invalid field. Back never
  loses input. The draft is kept in `localStorage` per wizard (via `src/lib/auto-save.ts` if
  it fits) so a refresh doesn't wipe it.
- Motion: steps slide 12px and fade in 180 ms in the direction of travel; the rail tick
  animates on completion. Off under `prefers-reduced-motion`.
- Shortcuts: Ctrl/Cmd+Enter for Next (and Create or Publish on the last step). Haptic tick on
  step change.

**Screen 1, MeetCat home**
- Use the standard PageTitle with the CalendarSearch icon, subtitle and divider. Below, two large cards side by side
  (stacked on mobile): icon, name, one-line description. The card is the whole hit target.
- Under the cards, a quiet "Recent" row with the 3 newest pages you created across both tools, so returning
  users skip a click. Hidden when empty.
- No other content. This page is a fork in the road, not a dashboard.

**Screen 2, CommonTime home**
- Primary action: New CommonTime, top right on desktop, sticky bottom on mobile.
- List rows: title, date range or days, response count, created date. Whole row opens the poll.
  Overflow menu: copy link, delete.
- Empty state: the cat plus "No CommonTimes in the last 90 days" and the New button.
- Skeleton rows while loading.

**Screen 4, CommonTime poll**
- Keeps today's layout and behaviour (U4). Changes are additive.
- Above the grid: title, share link with a copy button, and the disabled "Sync my schedule"
  button (tooltip "Coming soon").
- Owner settings move out of the always-open sidebar into an Edit button that reopens the
  wizard. The respondent sees only the grid, the heatmap and Save.
- Hovering, tapping or keyboard-focusing a heatmap cell shows who is free in a line under the
  grid (built this way in M2 instead of a tooltip and long-press: one behaviour for mouse,
  touch and screen readers, and a tap still marks the cell).

**Screen 5, Slots home**
- If the calendar is not connected, a single card replaces the content: what connecting does,
  in one sentence, and Connect Google Calendar. Nothing else competes with it.
- Connected: "My pages" (title, next slot, bookings count, status badge) and "My bookings"
  (upcoming, as a booker). Tabs on mobile, two columns on desktop.
- Primary action: New Slots page.

**Screen 6, Slots wizard** uses the shared shell. The preview shows the real booking page with
sample slots, so custom questions, venue and capacity are seen as the booker will see them.

**Screen 7, Slots manage**
- Header: title, status badge, Copy link (primary), overflow with Export CSV, Pause, Close,
  Edit.
- Body: bookings grouped by day, then by slot. Group slots show "4 of 8 booked" and expand to
  attendees. Each booking expands to its answers.
- Mobile: the same grouping as cards; table columns that only make sense wide (booked at,
  status) move into the expanded view.
- A slot whose Google event is missing gets a small warning with "Recreate event".

**Screen 8, Booking page**
- Top: title, host name, duration, venue, and the disclaimer if set. Description collapses
  after 3 lines.
- Day strip shows only days with free slots, scrolls horizontally (swipe on mobile, arrow
  buttons and arrow keys on desktop). Selected day is underlined in crimson.
- Times are chips grouped into Morning, Afternoon and Evening. Group slots show "x of y left",
  golden yellow when 2 or fewer remain.
- Picking a chip slides the questions in below on the same panel, headed by the chosen slot.
  On mobile the primary button sticks to the bottom and reads "Book 10:30am".
- Confirmation replaces the panel: the cat, the time, venue or Meet link, and "Invite sent to
  <email>". Cancel booking is a quiet text button below. Success haptic.
- On `409`, the chip disappears with a short fade, a toast explains, and the strip refreshes.

**Screen 9, Connected accounts card**: one row per provider. Google Calendar shows the linked
address, "Used by: MeetCat Slots" and Disconnect. A revoked connection shows a golden yellow
"Reconnect needed" badge and the Reconnect button.

Old routes: `/platform/when2meet` and `/platform/when2meet/<uid>` redirect (308) to the
CommonTime equivalents through `next.config.ts` `redirects()`.

---

## 5. Data

Kept to one new collection type. Both tools share the existing when2meet collection.

### `when2meet-drafts` (existing, extended)
The Strapi name stays as is. Renaming a collection means a data migration, and nobody outside
the codebase sees the name. Existing fields `title`, `uid`, `grid` are unchanged.

| Field | Type | New? | Notes |
|-------|------|------|-------|
| `title` | string | no | |
| `uid` | uid/string | no | |
| `grid` | JSON | no | `TimeTableGrid` for both kinds. For Slots, `grid.lockedTimes` holds the painted availability (30-minute cells, IST labels); `blockedTimes` stays empty |
| `kind` | enum `common_time`, `slots` | yes | Default `common_time`, so every old record is a CommonTime |
| `owner` | relation, many-to-one to `users-permissions` user | yes | Used for "my polls" and ownership checks |
| `slug` | string, unique, nullable | yes | Custom link |
| `status` | enum `active`, `paused`, `closed` | yes | Default `active` |
| `config` | JSON, nullable | yes | Slots settings, `SlotsConfig` below. Null for CommonTime |
| `linked_source` | string, nullable | yes | Tool that created it, for example `inductions` |
| `linked_ref` | string, nullable | yes | That tool's id, for example a pipeline round id |

Backfill: a one-off script (through `strapiGet` / `strapiPut`, never SQLite) sets `owner` from
`grid.owner` for records created in the last 90 days. Older records without `owner` keep
working by link but don't appear in lists.

```ts
interface SlotsConfig {
  durationMin: 15 | 20 | 30 | 45 | 60 | 90 | 120;
  capacity: number;                 // 1 = one-on-one, more than 1 = group
  bufferMin: 0 | 5 | 10 | 15 | 30;
  minNoticeHours: number;           // default 12
  maxPerPerson: number;             // default 1
  venue: { kind: 'text'; text: string } | { kind: 'meet' } | null;
  invitees: string[];               // added to every event
  slotOverrides: Record<string /* slot start ISO */, {
    leaderEmail?: string; venue?: string; capacity?: number;
  }>;
  fields: CustomField[];            // max 15
  access: { mode: 'anyone' } | { mode: 'list'; emails: string[] };
  inviteeMeta: Record<string /* email */, Record<string /* field id */, string>>; // hidden values set by linked tools
  disclaimer?: string;
  timezone: 'Asia/Kolkata';
}

interface CustomField {
  id: string;                       // stable, nanoid
  label: string;
  type: 'short_text' | 'long_text' | 'single_choice' | 'multi_choice' | 'checkbox';
  required: boolean;
  options?: string[];               // choice types only
  hidden?: boolean;                 // filled from inviteeMeta, never shown to the booker
}
```

### `meetcat-bookings` (new)
Bookings are rows rather than JSON on the page because: other tools query them by email and by
page; each booking carries its own Google event id and answers; cancelling one never rewrites
the whole page; and other bookers' emails and answers are never inside the page payload that a
booker loads.

| Field | Type | Notes |
|-------|------|-------|
| `uid` | uid/string | |
| `page` | relation, many-to-one to `when2meet-drafts` | |
| `start` | datetime | Slot start, UTC |
| `end` | datetime | |
| `booker` | relation, many-to-one to user | |
| `booker_email` | email | Kept for filtering and in case the user record changes |
| `booker_name` | string | |
| `answers` | JSON | `Record<fieldId, string \| string[] \| boolean>`, includes hidden values |
| `status` | enum `confirmed`, `cancelled` | |
| `google_event_id` | string | |
| `cancelled_by` | enum `booker`, `owner`, nullable | |

### `users-permissions` user (existing, one field added)
| Field | Type | Notes |
|-------|------|-------|
| `integrations` | JSON, nullable | `{ googleCalendar?: { email, scopes, refreshToken /* encrypted, v1:... */, status: 'connected' \| 'revoked', connectedAt } }`. Keyed by provider so later integrations need no new field |

**Total: 1 new collection type, 2 existing ones extended.**

### Identifying our events in Google Calendar
Three markers, all cheap, used together:
1. **Fixed event id.** Google accepts a client-chosen id (characters `a-v` and `0-9`, 5 to 1024
   long). We use `mc` + base32hex(sha256(pageUid + slotStartISO)), cut to 40 characters. One
   event per slot, so a retry cannot create a duplicate and group bookings all land on the same
   event.
2. **Private extended properties** on the event: `meetcatPageUid`, `meetcatSlotStart`. Used when
   listing events to tell ours from the owner's.
3. **`google_event_id` on each booking** in Strapi.

### Conflict rule
An event on the owner's primary calendar blocks a slot when it overlaps the slot (plus buffer)
and `transparency` is not `transparent` and the owner's `responseStatus` is not `declined`.
Events whose `meetcatPageUid` equals this page are ignored for clash checks (capacity is
counted from Strapi instead). Events from the owner's other MeetCat pages do block, so two of
their pages can't double-book them.

---

## 6. API contract

All handlers: session required, zod-validated bodies, `jsonOk` / `jsonError`, logs through
`platform.log`. Responses with any viewer data send `CACHE_CONTROL.private`.

| Route | Method | Who | Request | Response | Errors |
|-------|--------|-----|---------|----------|--------|
| `/api/platform/meetcat/common-time` | GET | signed in | | own CommonTimes, last 90 days: `{uid, slug, title, createdAt, responses}` | 401 |
| `/api/platform/meetcat/common-time` | POST | signed in | `{ timetable, slug? }` | `{ uid, slug }`, `slug` being the one saved (suffixed if taken) | 400, 401 |
| `/api/platform/meetcat/common-time/[id]` | GET | signed in | id = uid or slug | the poll (as today) | 401, 404 |
| `/api/platform/meetcat/common-time/[id]` | PUT | owner (settings) or any (own availability) | as today's PUT | | 400, 401, 403, 404 |
| `/api/platform/meetcat/common-time/[id]` | DELETE | owner | | | 401, 403, 404 |
| `/api/platform/meetcat/slug` | GET | signed in | `?value&exclude` (exclude = uid being edited) | `{ available, slug }`, `slug` being what would be saved. A preview: create and update claim under a lock (`_server/slugs.ts`) | 400 invalid, 401 |
| `/api/platform/meetcat/slots` | GET | signed in | | own pages + own upcoming bookings | 401 |
| `/api/platform/meetcat/slots` | POST | signed in, calendar connected | `{ title, grid, config, slug? }` | `{ uid, slug }` | 400, 401, 409 slug taken, 412 calendar not connected |
| `/api/platform/meetcat/slots/[id]` | GET | owner | | page + all bookings | 401, 403, 404 |
| `/api/platform/meetcat/slots/[id]` | PUT | owner | partial page | | 400, 401, 403, 404, 409 |
| `/api/platform/meetcat/slots/[id]` | DELETE | owner | | closes the page, cancels future bookings | 401, 403, 404 |
| `/api/platform/meetcat/slots/[id]/export` | GET | owner | `?status=confirmed\|all` (default confirmed) | `text/csv` download: start, end, booker name, booker email, status, one column per custom field (hidden ones included). Built with `csvEscape` from `src/lib/forms/api-helpers.ts` | 401, 403, 404 |
| `/api/platform/meetcat/slots/[id]/availability` | GET | allowed booker | `?from&to` (max 31 days) | public page info + free slots + my bookings on this page. Never other bookers | 401, 403, 404, 503 calendar unavailable |
| `/api/platform/meetcat/slots/[id]/bookings` | POST | allowed booker | `{ start, answers }` | the booking | 400, 401, 403, 404, 409 slot_unavailable, 409 limit_reached, 429, 503 |
| `/api/platform/meetcat/slots/[id]/bookings/[bookingUid]` | DELETE | booker or owner | | | 401, 403, 404 |
| `/api/platform/integrations/google-calendar/connect` | GET | signed in | `?returnTo` (same-origin path only) | 302 to Google | 401, 400 bad returnTo |
| `/api/calendar/callback` (existing, extended) | GET | Google redirect | `code`, `state` | 302 to `returnTo` with `?calendar=` | |
| `/api/platform/integrations/google-calendar` | GET | signed in | | `{ connected, email, status }`. Never the token | 401 |
| `/api/platform/integrations/google-calendar` | DELETE | signed in | | revokes at Google, clears the field | 401 |

The old `/api/platform/when2meet` routes are deleted once the pages move. Nothing else calls
them (checked with grep).

Rate limits (`src/lib/rate-limit.ts`): booking POST 10 per minute per user; availability GET 60
per minute per user; connect 5 per minute per user.

### Server API for other tools (`src/app/platform/meetcat/_server/index.ts`)
```ts
createCommonTime(input, ownerId): Promise<{ uid }>
getCommonTime(uidOrSlug): Promise<CommonTime | null>
createSlotsPage(input & { linkedSource?, linkedRef? }, ownerId): Promise<{ uid }>
getSlotsPage(uidOrSlug): Promise<SlotsPage | null>
findPagesByLink(source, ref): Promise<PageSummary[]>
listBookings(pageUid, opts?): Promise<Booking[]>
listBookingsByEmail(email, opts?): Promise<Booking[]>
cancelBooking(bookingUid, by: 'owner' | 'booker'): Promise<void>
setInviteeMeta(pageUid, email, values): Promise<void>
// added in M4
availableSlots(page, viewerEmail, range?)      // free slots + the viewer's own bookings
bookSlot(pageUid, booker, start, answers)      // the locked F3 flow; answers checked with checkAnswers (utils.ts)
closeSlotsPageAndCancel(page)                  // cancels upcoming bookings, deletes their events
```
The booking lock is per page **owner** (`meetcat:owner:<id>`), not per page, so two of one
owner's pages can't both book the same free hour.
Other tools import these directly. No HTTP between tools, no webhooks in v1. If a tool later
needs to react when someone books, add `meetcat/_server/integrations.ts` mapping
`linked_source` to a callback.

### Shared Google Calendar library (`src/lib/google/`)
No single tool owns this, so it goes in `src/lib`.
| File | Exports |
|------|---------|
| `token-crypto.ts` | `encryptToken`, `decryptToken` (AES-256-GCM, `v1:` prefix for key rotation) |
| `user-calendar.ts` | Built in M3: `getCalendarStatus(uid)`, `saveCalendarConnection`, `disconnectCalendar` (revokes at Google), `getUserAccessToken(uid)` (refreshes; marks `revoked` on `invalid_grant`), `calendarFetch(uid, path, init)`. Event helpers (list, upsert, remove attendee, delete) are added in M4 on top of `calendarFetch` |
| `oauth.ts` | Built in M3: `createState` / `verifyState` (HMAC-signed, cookie nonce, 10 minute expiry), `buildConsentUrl`, `exchangeCode`, `refreshAccessToken`, `revokeToken`, `emailFromIdToken`, `safeReturnTo` |

---

## 7. Live data

None. Pages load on open. The booking page re-fetches free slots after any 409, and the
CommonTime heatmap has a Refresh button (as today). Low write volume does not justify SSE
(`realtime.md` §7).

---

## 8. Caching & cost

| Data | Shared or per-user | Tier | Staleness |
|------|-------------------|------|-----------|
| CommonTime poll | Contains respondent emails | No server cache, `private` | fresh |
| Own lists (CommonTime, Slots, bookings) | Per-user | No server cache, `privateShort` | fresh |
| Free slots for a page | Derived from the owner's private calendar | No server cache, `private` | fresh; re-checked at booking |
| Google access token | Credential, server only | Not cached in v1. One refresh call per request that needs it | n/a |

Cost per booking-page view (counted in M6): 3 Strapi reads (the page, its upcoming bookings,
the owner's `integrations` inside `getUserAccessToken`), 1 token refresh and 1 `events.list` to
Google (about 300 to 600 ms total, estimated, not yet measured). Per booking: the same plus 1
event insert or patch and 1 Strapi write. `events.list` asks only for
`items(id,start,end,transparency,attendees(self,responseStatus),extendedProperties)`.
Expected volume: tens of pages a week, low hundreds of bookings at peak. Google Calendar quota
is not a concern at that scale. If views grow, add an L1 LRU for access tokens (max 200, TTL to
expiry minus 60 s) before anything else.

---

## 9. Integrations

**Google Calendar, the creator's own.** Needed to read busy times and create events. One
connection per user, made on the profile page, reused by any tool.

**Is storing refresh tokens safe?** Yes, with these rules, all required in M3:
| Rule | Why |
|------|-----|
| Encrypt with AES-256-GCM before it reaches Strapi. Key in `GOOGLE_TOKEN_ENCRYPTION_KEY`, never in Strapi | A Strapi export, backup or a route that leaks a user object exposes only ciphertext |
| Only `src/lib/google/` decrypts, server-side. The token never goes to the browser | The semester planner today sends the access token to the browser; this does not |
| Scope `calendar.events` only (plus `openid email`) | Can read and write events, cannot change calendar settings or sharing |
| Signed `state` bound to the session user, short-lived cookie | Stops someone linking their Google account to another platform user |
| Google email must equal the session email | Stops linking a different account |
| Disconnect revokes at Google (`oauth2.googleapis.com/revoke`) and clears the field | User stays in control. Google Workspace admins can also revoke centrally |
| Internal OAuth app | Refresh tokens don't expire after 7 days and no Google verification is needed |

What it does not protect against: someone with shell access to the box can read both the key
(`.env`) and Strapi. That is already true of every other secret on the box.

**Mail:** none. Google sends invite, update and cancellation emails (`sendUpdates=all`).

**New env keys**
| Key | Purpose | Scope | Example format |
|-----|---------|-------|----------------|
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | Encrypts stored Google refresh tokens | server-only | 32 random bytes, base64 (`openssl rand -base64 32`) |

Reused: `AUTH_CLIENT_ID`, `AUTH_CLIENT_SECRET` (the platform's one OAuth client, the sign-in one,
also used by the semester planner) and `CALENDAR_CALLBACK_URL` (registered as a redirect URI on
it). The OAuth `state` is signed with a key derived from `NEXTAUTH_SECRET`, so it needs no key of
its own. In Google Cloud, the Calendar API must be enabled on that client's project.

---

## 10. Launch

| Item | Plan |
|------|------|
| Sidebar | Rename "When2meet" to "MeetCat" in `src/components/sidebar/platform.ts`, `href: "/meetcat"`, same icon, same category |
| Other references | `src/app/organisations/page.tsx`, `src/components/whats-new-modal.tsx`, `src/components/sidebar/organisation.ts`, `src/components/landing-page/recently-visited.tsx` point to the new route |
| Tour | Replace `when2meet/_components/tour-manager.tsx` with tours for MeetCat home, CommonTime poll and booking page (`/guided-tour`) |
| New-tool banner, alert, what's-new | Only when you say it is ready to ship |
| Credits | Vaani Goenka, Soham Tulsyan |

---

## 11. Milestones

- [x] **M1: Move and extend.** Create `meetcat/` with `_shared/` (grid, slot maths, constants
  from `when2meet/types.ts`) and `_server/`. Move CommonTime pages and routes. Add the new
  fields in Strapi. Owner backfill script. Redirects. Sidebar and reference renames.
  · acceptance: old links redirect, create/respond/edit work as before, typecheck clean.
- [x] **M2: CommonTime UX.** "My CommonTimes" list (90 days), 4-step create wizard, disabled
  "Sync my schedule" with "Coming soon" tooltip, optional slug.
  · acceptance: U2, U3, U4, U5, U13 pass on desktop and mobile.
- [x] **M3: Google Calendar connection.** `src/lib/google/`, connect route, callback branch,
  status and disconnect routes, Connected accounts card on the profile page.
  · acceptance: F1 and its edge cases; token is ciphertext in Strapi; disconnect revokes.
- [x] **M4: Slots backend.** `meetcat-bookings` collection, `_server/` API, slots routes,
  availability with the conflict rule, booking with lock and fixed event ids, cancel.
  · acceptance: S1, S2 in a scripted test with a busy event and a capacity-2 slot; S5 script.
- [x] **M5: Slots creator UI.** Slots home, 6-step wizard, manage page.
  · acceptance: U7 to U13, U15 (owner side), U17.
- [ ] **M6: Booking page.** · acceptance: U14, U15 (booker side), every state in screen 8.
- [ ] **M7: MeetCat home and launch.** Menu page, tours, close out.
  · acceptance: U1; launch items per §10 once approved.
- [ ] **M8 (optional): Semester planner on the shared connection.** Replace its popup flow with
  `src/lib/google/`. · acceptance: sync works for a connected user with no popup.

---

## 12. Non-goals

- Any change to inductions. It moves to Slots in its own refactor.
- "Sync my schedule" doing anything (button only).
- Bookers outside Ashoka; the platform stays Ashoka-only.
- Reading or writing calendars of hosts other than the creator, including per-slot leaders.
  Leaders are invited, not checked for clashes.
- Round-robin across hosts, recurring bookings, payments, waitlists.
- Reminder emails beyond what Google Calendar sends.
- Live updates (SSE) on the heatmap or booking page.
- Calendars other than the creator's primary Google Calendar.
- Renaming the `when2meet-drafts` collection.

---

## 13. Risks & open questions

| Risk | Mitigation |
|------|-----------|
| The booking lock is in process memory, like inductions'. Two Next processes would each have their own lock | Confirmed: the platform runs as one Next.js instance (other processes on the box don't serve it). Still add a Strapi-side re-count after the write and roll back on overflow as a second guard. Revisit if the platform is ever scaled to more than one instance |
| Owner deletes or moves a MeetCat event in Google by hand | Strapi stays the source of truth for capacity. The manage page shows a "missing from calendar" flag when the fixed event id returns 404 |
| Owner's token revoked (password change, admin action) | Mark `revoked`, pause booking, Reconnect banner (F1) |
| `integrations` JSON on the user is returned by a route that sends whole user objects | It is ciphertext. Still, M3 greps for routes returning user records and adds `fields` to them |
| Time zones | Everything is stored in UTC and shown in `Asia/Kolkata`. No per-user time zone in v1 |
| Owner backfill misses records older than 90 days | Intended. They still open by link |

Open questions: none blocking. Credits are a placeholder (§10).

---

## 14. Implementation plan

Confirmed before any code (`tool.md` → spec, step 3). Each milestone ends with a typecheck and
a check-in.

### 14.1 Strapi setup (you create these)

**`when2meet-drafts`, add fields.** Leave existing fields and the draft and publish setting as
they are.
| Field | Strapi type | Settings |
|-------|-------------|----------|
| `kind` | Enumeration: `common_time`, `slots` | Default `common_time`, required |
| `owner` | Relation | "When2meet Draft belongs to one User" (many-to-one), no field on User |
| `slug` | Text (short) | Unique, not required |
| `status` | Enumeration: `active`, `paused`, `closed` | Default `active` |
| `config` | JSON | Not required |
| `linked_source` | Text (short) | Not required |
| `linked_ref` | Text (short) | Not required |

**`meetcat-bookings`, new collection type.** Display name "MeetCat Booking". Draft and publish
**off**.
| Field | Strapi type | Settings |
|-------|-------------|----------|
| `uid` | Text (short) | Required, unique |
| `page` | Relation | "MeetCat Booking belongs to one When2meet Draft" (many-to-one), no field on the draft |
| `start` | Datetime | Required |
| `end` | Datetime | Required |
| `booker` | Relation | "MeetCat Booking belongs to one User" (many-to-one), no field on User |
| `booker_email` | Email | Required |
| `booker_name` | Text (short) | |
| `answers` | JSON | |
| `status` | Enumeration: `confirmed`, `cancelled` | Default `confirmed` |
| `google_event_id` | Text (short) | |
| `cancelled_by` | Enumeration: `booker`, `owner` | Not required |

**User (users-permissions), add one field:** `integrations`, JSON, not required.

**API token:** give the platform's token find, findOne, create, update and delete on
`meetcat-booking`. Check it already has update on User (needed to write `integrations`).

**Env:** add a value for `GOOGLE_TOKEN_ENCRYPTION_KEY` to `.env` (`openssl rand -base64 32`).
It goes into `.env.example`, empty, in M3.

### 14.2 File tree

```
src/app/platform/meetcat/
  PRD.md
  layout.tsx                 metadata, DeveloperCredits
  page.tsx                   screen 1 (server: last 3 recent items)
  types.ts                   all MeetCat types + request/response contracts (moved from when2meet/types.ts and extended)
  schema.ts                  zod: SlotsConfig, CustomField, create/update bodies, booking body, slug
  utils.ts                   client-safe maths: slot labels, cell keys, IST to UTC, windows to slots, overlap
  data.ts                    ASHOKA_TIME_SLOTS, HOUR_SLOTS, THIRTY_MIN_SLOTS, durations, field type labels
  _components/
    time-grid.tsx            the paint/select grid, extracted from TimeSlotPage (used by both tools)
    heatmap-cell-tooltip.tsx
    share-link.tsx
    tool-card.tsx
    wizard/                  wizard-shell.tsx · step-rail.tsx · wizard-footer.tsx · preview-pane.tsx (Drawer on mobile)
  _server/                   'server-only' in every file
    index.ts                 public API for other tools (PRD §6)
    access.ts                owner and booker guards
    pages.ts                 Strapi reads/writes on when2meet-drafts (both kinds), slug lookup
    bookings.ts              Strapi reads/writes on meetcat-bookings
    availability.ts          free slots = painted windows − bookings at capacity − calendar clashes
    calendar-events.ts       fixed event ids, extended properties, upsert/attendee/delete via src/lib/google
    lock.ts                  per-page promise lock
    csv.ts                   bookings to CSV with csvEscape
  common-time/
    page.tsx · client.tsx · _components/       screen 2
    new/page.tsx · _components/steps/          screen 3 (wizard)
    [id]/page.tsx · client.tsx · _components/  screen 4 (poll, from TimeSlotPage)
    [id]/edit/page.tsx                         wizard with the poll's values
  slots/
    page.tsx · client.tsx · _components/       screen 5
    new/page.tsx · _components/steps/          screen 6 (wizard)
    [id]/edit/page.tsx
    [id]/page.tsx · client.tsx · _components/  screen 8 (day-strip, time-chips, booking-form, confirmation)
    [id]/manage/page.tsx · client.tsx · _components/   screen 7

src/app/api/platform/meetcat/
  common-time/route.ts · [id]/route.ts
  slots/route.ts · [id]/route.ts · [id]/availability/route.ts · [id]/export/route.ts
  slots/[id]/bookings/route.ts · [id]/bookings/[bookingUid]/route.ts
src/app/api/platform/integrations/google-calendar/route.ts · connect/route.ts
src/app/api/calendar/callback/route.ts        extended: MeetCat state branch, legacy branch untouched

src/lib/google/  token-crypto.ts · oauth.ts · user-calendar.ts
src/app/platform/profile/_components/connected-accounts.tsx
src/scripts/meetcat-backfill-owner.ts         one-off, you run it (it needs .env)
next.config.ts                                 redirects() for /platform/when2meet/*

deleted after M1: src/app/platform/when2meet/, src/app/api/platform/when2meet/
```

The CSV route is `[id]/export` rather than `bookings.csv`, to avoid a dot in a route folder.

### 14.3 Reused, not rebuilt
| Need | Use |
|------|-----|
| Auth in routes | `requireAuth` / `getAuthenticatedUser` (`src/lib/auth.ts`) |
| Strapi | `strapiGet` / `strapiPost` / `strapiPut` / `strapiDelete` |
| Responses, CSV | `jsonOk`, `jsonError`, `csvEscape` (`src/lib/forms/api-helpers.ts`) |
| Rate limits | `checkRateLimit`, `tooManyRequests` (`src/lib/rate-limit.ts`) |
| Cache headers | `CACHE_CONTROL` (`src/lib/cache/headers.ts`) |
| Event type | `GoogleEvent` (`src/lib/apis/calendar.ts`) |
| Wizard draft | `useAutoSave` with a `localStorage` save function |
| Mobile branch | `use-mobile` |
| Haptics | `src/lib/haptics.ts` |
| UI | `drawer`, `tabs`, `tooltip`, `card`, `skeleton`, `dropdown-menu`, `badge`, `date-picker`, `toggle-group`, `textarea`, `checkbox`, `field`, `sonner`, `multi-user-combobox` (invitees, access list), `PageTitle`, `DeveloperCredits`, `GuidedTour` |

No new shared components in `src/components/`. Every new component is MeetCat's own.

### 14.4 Decisions made while planning
- **Slots use dates only.** Bookings need real dates, so the Slots wizard has a date range
  (with an optional weekday filter), not the "days of the week" mode. CommonTime keeps both.
- **Time.** Grid labels are IST. `utils.ts` converts with a fixed +05:30 offset (India has no
  daylight saving). Strapi and Google get UTC.
- **Slot identity.** A slot is identified by its start time in ISO UTC. That is the key for
  `slotOverrides`, bookings and the fixed event id.
- **Painting granularity.** Availability is painted in 30-minute cells. Slots are generated from
  the start of each painted window, stepping by duration plus buffer, and a slot must fit
  inside its window.
- **Lock.** In-process, per page, in `_server/lock.ts`. Inductions keeps its own for now.
- **Made in M5.** The wizard's "Description" is stored in `config.disclaimer` (`SlotsConfig` has
  no description field). Invitees and access lists are pasted emails in a text box, not
  `multi-user-combobox`: access lists run to 2000 emails and the combobox expects a user search.
  `/slots/new` shows the Connect card instead of the wizard until the calendar is connected; the
  home still lists "My bookings" without a calendar. The booking page pieces (day strip, time
  chips, question fields) live in `slots/_components/booking/` for M6 to reuse. "Recreate event"
  on the manage page is not built: M4 has no route that checks whether a slot's event still
  exists.
- **Lookups and limits.** A record is fetched in one Strapi call: UUID-shaped keys by uid, others
  by slug, with a uid fallback only on a miss. The slug check is limited to 30 a minute per user.
- **Made in M6.** The booking page renders its first 31 days on the server (`availableSlots`
  directly, no client round trip) and loads later dates through the availability route on
  "Show dates after". Page views and availability calls share one limit, 60 a minute per user
  (`SLOTS_VIEW_LIMIT`). `PublicSlotsPage` gained `host` (from the email `slotsGrid` saves in
  `grid.users`, so no lookup) and `maxPerPerson` (for the "booked all you can" state). The
  header and the booker's cancel dialog are shared: `booking/booking-header.tsx` with the
  wizard preview, `cancel-booking-dialog.tsx` with Slots home. Answers are checked with
  `checkAnswers` before the request too. The owner sees their own page with a "This is your
  page" note.

- **M7 home and tours.** Recent uses the owner relation and creation date. It opens polls
  directly and Slots pages in Manage. Older polls without an owner relation appear after
  CommonTime has linked them to their creator. The home, poll and booking picker each have
  their own first-visit tour. The booking tour starts only when there are times to pick.

### 14.5 Milestone order and check-ins
| # | Scope | Check-in shows you |
|---|-------|--------------------|
| M1 | Strapi fields exist (you). Move types, data, grid into `meetcat/`. Move CommonTime routes and the poll page. Redirects, sidebar, references. Backfill script | Old links redirect, a poll creates, saves and edits as before |
| M2 | CommonTime list, wizard shell, 4-step wizard, edit, Sync my schedule | The new CommonTime flow on desktop and mobile |
| M3 | `src/lib/google/`, connect, callback branch, status, disconnect, profile card | Connecting and disconnecting your calendar, ciphertext in Strapi |
| M4 | `meetcat-bookings` (you). `_server/` for Slots, all Slots routes, export | A scripted run: busy event hides a slot, capacity 2 fills, retry makes no duplicate event |
| M5 | Slots home, 6-step wizard, manage page | Creating and managing a page |
| M6 | Booking page | Booking and cancelling end to end, all states |
| M7 | MeetCat home, tours, close out | Whole tool. Launch items wait for your go |
| M8 | Optional: semester planner on `src/lib/google/` | Only if you ask |

Build runs at the end of M1, M4 and M7 (each is over 50 lines).
