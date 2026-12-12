# V1 QA feedback UX

**Status:** Design approved 2026-12-04. Implementation: Approach A (visual wave, then polish).  
**Source:** `linkdean-infra/docs/ops/v1-qa-feedback.md`

## Intent

Close the open V1 QA items: denser folder navigation, less wasted dashboard chrome, remove-archive affordances, hand-picked section reorder, admin list states, plain re-index copy, and autofocus on opening forms.

## Delivery

**Approach A**

1. **Visual wave** — folder sidebar tree + dashboard header modes.  
2. **Polish wave** — remove archive, section bookmark reorder, admin states, re-index copy, form focus.

Ship lasting notes in `docs/design/` and features/changelog with the code PR (not a docs-only PR).

## Non-goals

- Reordering bookmarks in self-filling dashboard sections (Latest, Most opened, …).  
- Owner-forced header style for all viewers.  
- Changing archive storage format or Peek live-vs-archive behavior.  
- Reworking the app chrome search bar or sidebar outside Folders.

---

## §1 Folder sidebar tree

### Goals

- Nested tree that stays usable at depth.  
- Sidebar width never grows past three indent levels.  
- Long sibling lists do not dominate height.

### Behavior

| Rule | Detail |
| --- | --- |
| Always on | Folders section always shows the tree (no “recent folders only” collapsed mode). |
| Filter | Keep the filter field; filtered results stay a flat path list (as today). |
| Unsorted | Remains the first row above the tree. |
| Depth window | At most **three** indent levels visible. Opening deeper **slides** the window so ancestors leave the indent stack. |
| Climb back | A single **‹ Parent** row at the top of the window (not a multi-segment crumb bar). Click returns one level (re-centers the window on that parent). |
| Sibling cap | Show about **8** children; then **Show more** reveals the rest at that level. |
| Icons | Left icon is the folder’s **custom category icon** when set; otherwise the default folder icon (same as today’s `CategoryIcon` / `folderIcon`). |
| Vaults | Unchanged — vault folders stay on Vaults, not this tree. |

### Interaction notes

- Expanding a child that would exceed three levels shifts the window: the old root of the window becomes reachable only via **‹ Parent** (or filter).  
- Active library folder: if it sits outside the current window, open/slide so the active folder is visible (same spirit as today’s `defaultOpened` / `containsFolder`).  
- Drop the recent-only vs expanded dual mode entirely. The Folders group always shows Unsorted + tree (+ filter). No separate “Show all folders” control.

---

## §2 Dashboard header modes

### Goals

- Recover vertical space above board sections.  
- Let each viewer pick density per dashboard.

### Modes (per viewer × dashboard)

Stored like pin: **viewer preference for that dashboard**, not part of the shared layout payload the owner edits.

| Mode | At rest | On scroll | Default |
| --- | --- | --- | --- |
| **Comfortable** | Date + greeting; title + actions; **one-line** stats (`N bookmarks · +N this week · …`); filter | Collapses to title + actions + **filter** (greeting and stats hide). Filter stays so narrowing the board still works. | **Yes** |
| **Compact** | Title + actions + filter; no greeting, no stats line | Stays Compact | Opt-in |

### UI

- Dashboard **⋯** menu: **Header: Comfortable** / **Header: Compact** (or equivalent clear labels).  
- Replace the five stat tiles with the one-line summary whenever Comfortable is showing stats.  
- Greeting + date only in Comfortable at the top of the page; hidden once collapsed and never shown in Compact.

### Persistence

- Server-side per viewer × dashboard preference (same idea as dashboard pin: private to the viewer, survives devices). Default missing row = Comfortable.

---

## §3 Remove archive

### Goals

- Easy to remove archived copies when a bookmark is archived.

### Behavior

- If the bookmark has archive rows (done or otherwise present as “archived” in UI): show **Remove archive** in the same menus that offer **Archive…**, and a clear control on **Peek / bookmark detail** beside archive status.  
- Action deletes archived copies via the existing delete-archives API.  
- Confirm: “Remove archived copies of this bookmark?”  
- After success, archive badges / Peek archive fallback update like today’s archive mutations.

---

## §4 Reorder bookmarks in a section

### Goals

- Hand-picked section item order is user-controlled, including drag-and-drop.

### Behavior

- **Only** sections whose items are an explicit bookmark id list (hand-picked), not self-filling kinds.  
- Reorder only in **Edit layout** (same mode as moving/resizing sections).  
- Drag-and-drop with existing **dnd-kit** patterns from the board; keyboard reorder where the board already supports keyboard moves.  
- Persist by writing the new `bookmark_ids` order through the existing dashboard layout save path.  
- Self-filling sections: no drag handles; order stays rule-based.

---

## §5 Admin User management states

### Goals

- Users, Invites, Bans, and Reports each have loading, empty, and error UI.

### Behavior

- Match existing admin empty/error patterns elsewhere in Admin.  
- Empty copy is specific (e.g. “No invites yet”) not a generic blank panel.  
- Error shows a short message and a retry when the query supports it.  
- No new endpoints.

---

## §6 Re-index search copy

### Goals

- Admins understand what the button does before clicking.

### Copy (near the control)

> Rebuilds the search index from your library so titles, notes, and archived page text stay findable. Safe to run; it can take a few minutes on a large library.

Tone may be tightened to match Admin voice, but meaning stays: rebuild from library data, safe, possibly slow.

---

## §7 Focus first field

### Goals

- Opening a form puts the caret in the first meaningful text field.

### Behavior

- **Every** drawer/form that opens with a text field focuses the first input (e.g. new bookmark → URL).  
- Do not steal focus if the user already moved focus elsewhere before the effect runs.  
- Respect existing discard-guard / “already ran on open” drawer patterns (`useRef` + `useEffectEvent`).

---

## Out of scope follow-ups (not this design)

- Crumb-bar climb for folders (rejected; **‹ Parent** only).  
- Always-on collapse without Comfortable mode.  
- Reorder outside Edit layout.

## Success checks

- Deep folder path (≥4 levels): sidebar indent never exceeds three steps; **‹ Parent** recovers ancestors; custom icons still show.  
- Comfortable default on a fresh viewer/dashboard; Compact sticks after toggle; shared board viewers do not overwrite each other’s header mode.  
- Remove archive visible on Peek when archived; confirm then clears copies.  
- Hand-picked section order survives save + reload in Edit layout; Latest section has no item drag.  
- Each User management tab: forced loading / empty / error look correct.  
- Re-index explanation visible without opening a separate doc.  
- New bookmark drawer: URL focused on open; rename folder: name focused on open.
