# Ashoka Wiki: PRD
> Status: draft (minimal) · Area: platform · Owner: Shashwat Bhajanka
> Folder: `src/app/platform/ashoka-wiki/` · Name in the app: **Ashoka Wiki**
> Layout references: two mockups, kept by the owner (not in the repo). Folder sidebar on the left, document grid in the centre, search button top right.

## 1. Summary

| | |
|---|---|
| Problem | Handbooks, requirement sheets and study material are spread across chats and drives. Students cannot find them. |
| Solution | A browsable repository of external links and Markdown documents, organised in folders, with cards that show a file icon, name, subject tags and last-updated date. Students favourite documents, and those open first. |
| Users | Signed-in students. |
| Phase 1 scope | Read published Strapi resources. Editors maintain entries in Strapi. |

Success criteria:
1. A student reaches any document in 3 clicks or fewer from the landing view.
2. Favouriting a document shows it on the landing view without a page reload.
3. The page works at 360 px width and at 1440 px width.
4. Landing view renders its empty state when the student has no favourites.
5. List requests omit Markdown. The viewer loads one document by ID.

## 2. Users & access

| Role | Can do |
|---|---|
| Student (`platform` access) | Browse, search, preview, favourite |
| Uploader / admin | TBD, with uploads (later) |

Route gate: `/platform` already requires `platform` access in `src/middleware.ts`. No new entry needed.

## 3. Stories & flows

| Story | Acceptance |
|---|---|
| As a student, I want to open the wiki on my favourites so that I get to my documents fast. | Landing view is Favourites. Each favourite shows as a full card. |
| As a new student with no favourites, I want a clear next step so that I know what to do. | Empty state shows a short friendly message and a Browse button that opens the first folder. |
| As a student, I want to move through folders so that I can find a document by topic. | Sidebar tree expands and collapses. Choosing a folder shows its cards. |
| As a student, I want to see what a document is before I open it so that I do not waste time. | Each card shows file icon, name, subject tags and last-updated date. Choosing a card opens the preview pane. |
| As a student, I want to favourite a document so that I can find it again. | Favourite button toggles on the card and in the preview pane. State survives reload in the same browser. |
| As a student, I want to search so that I do not have to browse. | Search matches name and tags across all folders. |

Flows:
1. Open `/platform/ashoka-wiki` → Favourites view → choose a card → preview pane opens → close with the X.
2. Open the wiki → choose Academic → choose Computer Science → cards load → favourite one → open Favourites → it is listed.
3. Edge cases: no favourites (empty state), empty folder (empty state with a line that nothing is here yet), search with no match (empty state).

## 4. Screens

Document links use `?doc=<id>`. Use the All files breadcrumb or Back to navigate. Switch between grid and list, filter by tags and request 12 results per page from Strapi.

One page, one view at a time, three regions (from the reference images).

| Region | Purpose | States |
|---|---|---|
| Header | File icon, "Ashoka Wiki", tagline. Tagline copy: TBD. | n/a |
| Folder sidebar | Rounded card titled "Folders". Favourites entry pinned on top and selected by default. Then the folder tree. | Expanded, collapsed, active |
| Card grid | Cards for the active folder, favourites or search results. | Loading (skeleton cards), empty, error |
| Preview pane | Replaces the card grid when a card is chosen. Inline Markdown or HTTPS PDF preview, or an external link with its domain. Closing brings the grid back. | Closed, loading, ready, error. |
| Search | Round button at the top right that opens a search field. | Idle, typing, no results |

Document card: resource icon, name, all tags, last-updated date, favourite button (filled when favourited).

Folder tree:

| Folder | Children |
|---|---|
| Academic | Computer Science, Economics, Ecofin, CS+X, Philosophy, Psychology, Sociology, PPE, Physics, Biology, Chemistry |
| Student Life | none (flat) |
| General | none (flat) |

Mobile vs desktop:
- Desktop: sidebar and grid side by side. Opening a document replaces the grid with a full-width viewer (Download and Close buttons) until it is closed.
- Mobile: sidebar becomes a sheet opened from a Folders button. The viewer is full width, same as desktop.

Wireframe: no (the two reference images stand in).
Design direction: yes, chosen (existing design system only, no new colours, fonts or radii):
- Hierarchy: the card grid is the hero. The heart is the only crimson element on a card. Active folder uses `bg-primary/10` with crimson text.
- Cards: same recipe as the borrow-assets card (`rounded-xl border bg-card`, `shadow-sm` rising to `shadow-lg` on hover). The whole card opens the preview, the heart sits above it.
- Density: compact icon cards with all tags visible as muted badges.
- Motion: heart press scales down, chevron rotates. All honour reduced motion. Haptics on every control.
- Mobile: sidebar becomes a left sheet behind a Folders button. 
- Finish: skeleton cards match the real grid, friendly empty states, `/` opens search, `Esc` closes the preview.

## 5. Data

### Strapi v4 setup

Use these singular and plural API IDs. Disable internationalisation. Enable Draft & Publish on resources only. Create both collections and the Resource Tag component, then add the relations.

| Type | Field | Configuration |
|---|---|---|
| `wiki-category` / `wiki-categories` | `name` | Required short text |
| | `collaborator` | Optional enumeration. Exact values `MACL` and `Jazbaa`. Leave blank for no banner. |
| | `parent` ↔ `children` | Optional many-to-one self relation. A root has no parent. A subcategory points to one root. |
| Resource Tag (component) | `name` | Required short text |
| `platform-resource` / `platform-resources` | `name` | Required short text for the title |
| | `submittedBy` | Required short text for the submitting body, independent of the category collaborator |
| | `link` | Optional long text for a full HTTP or HTTPS URL. Direct HTTPS .pdf paths also get an inline preview. |
| | `content` | Optional classic Rich Text (Markdown), not Blocks |
| | `category` ↔ `resources` | Many-to-one to Wiki Category. Assign one category, using the most specific subcategory. |
| | `tags` | Repeatable Resource Tag component. Put the subject first for the coloured badge. |

Use Strapi's built-in `id` and `updatedAt`. Publish with exactly one of `link` and `content`. Treat this and category assignment as editorial rules or enforce them in Strapi lifecycle validation. Never nest below a subcategory. Folder banners use the selected category's own setting. Add new enum choices to `collaborators.ts` before enabling them in Strapi.

Grant the existing server API token `find` on both collections, including the relations. Public access is unnecessary. Test with Academic → CS, a CS tag, a Markdown resource and a PDF resource. Check the parent includes both, a preview opens via `?doc=<numeric id>`, and a thirteenth entry starts page two.

### Temporary marketing fallback

When a successful Strapi check finds zero published resources, show the sample catalogue from `_server/samples.ts`. Recheck after 60 seconds or on webhook invalidation. Sample favourites last for the current visit. Start on All files when there are no saved IDs. Failed requests and empty searches never trigger the sample catalogue.

## 6. Data access

The page reads categories. Search and filters use a shared 24-hour index of names, categories and component tags loaded in batches of 100. The filter requests the deduplicated tag list when opened. Authenticated server actions load listings and previews with platform access and per-user read limits. Search matches title and tags. Favourites store numeric IDs in browser local storage. They do not sync between devices.

## 7. Live data

None. Load on open.

## 8. Caching and invalidation

Directory, unfiltered folder pages, All files pages and individual previews share a 24-hour Next Data Cache tag, `ashoka-wiki`. Free-text search, tag combinations and favourites bypass shared page caching.

Configure the existing Strapi webhook to POST to `<platform origin>/api/revalidate` with `Authorization: Bearer <WEBHOOK_SECRET_TOKEN>` on entry create, update, delete, publish and unpublish. Model IDs are mapped in `src/lib/cache/tags.ts`. Changes reach readers on the next request after invalidation.

## 9. Integrations

Use the existing Strapi configuration. No new environment keys.

## 10. Launch

Sidebar category and icon: TBD (entry goes in `src/components/sidebar/platform.ts`). Guided tour, what's-new entry and credits: after phase 2.

## 11. Milestones

- [ ] M1: Page shell, header, folder sidebar with the full tree, placeholder data · acceptance: all 13 folders navigate, typecheck passes
- [ ] M2: Card grid with file icon, name, tags, date, favourite button · acceptance: cards render for every folder, empty and loading states exist
- [ ] M3: Favourites landing and empty state · acceptance: favourite on a card shows it on landing without reload
- [ ] M4: Preview pane (stub viewer) and search · acceptance: pane opens and closes, grid reflows, search filters by name and tag
- [ ] M5: Mobile layout · acceptance: works at 360 px, sidebar and preview as sheets
- [ ] M6: Verify the Strapi mapping against published entries and test webhook invalidation.

## 12. Non-goals

- Uploads, moderation, versioning and comments.
- Real-time updates.
- Nested folders under Student Life or General (flat for now).


## 13. Risks & open questions

| Risk or question | Plan |
|---|---|
| Favourites would be lost on a new device without Strapi | Browser-local by design. |
| Tagline copy | TBD, owner supplies |
| Who may upload | TBD |
| Sidebar category and icon | TBD |
