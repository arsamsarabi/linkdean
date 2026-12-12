# V1 QA Visual Wave Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the folder sidebar sliding tree and per-viewer Comfortable/Compact dashboard header from the approved UX spec.

**Architecture:** Pure `folderWindow` helpers drive a rewritten `SidebarFolders` (always-on tree, 3-level slide, sibling Show more, ‹ Parent, custom icons). Header mode is a new server-side `dashboard_header_prefs` row per viewer×dashboard, returned on `DashboardView` and toggled from the ⋯ menu; Comfortable collapses greeting/stats on scroll while keeping the filter.

**Tech Stack:** React + Mantine + Vitest (web); Postgres migration + sqlx + Axum (API); existing CategoryIcon / dashboard pin patterns.

**Spec:** `docs/superpowers/specs/2026-12-04-v1-qa-feedback-ux-design.md` (§1–§2)  
**Follow-on:** `docs/superpowers/plans/2026-12-04-v1-qa-polish-wave.md`

**Branch:** `git fetch origin && git switch -c feat/v1-qa-visual-wave origin/main`  
**Before each commit:** from `apps/web`, `pnpm exec prettier --check` on touched files and `pnpm exec tsc -b`; Rust via repo workflow (`cargo test -j 2`, fmt in pinned container). Stage only your files. Do not commit `graphify-out/` or `docs/product/ideas.md`. After code changes run `graphify update .`.

---

## File map

| File | Responsibility |
| --- | --- |
| `apps/web/src/pages/app-shell/folderWindow.ts` | Pure sliding-window + sibling-cap helpers |
| `apps/web/src/pages/app-shell/folderWindow.test.ts` | Unit tests for those helpers |
| `apps/web/src/pages/app-shell/SidebarFolders.tsx` | Always-on tree UI using helpers |
| `apps/web/src/pages/app-shell/SidebarFolders.test.tsx` | Component tests (create if missing; else extend AppSidebar tests) |
| `apps/web/src/pages/app-shell/folderLists.ts` | Remove or stop using `recentFolders` in sidebar |
| `migrations/075_dashboard_header_prefs.sql` | Viewer header mode table |
| `crates/db/src/repo/dashboard_header_prefs.rs` (or extend `dashboards.rs`) | get/upsert pref |
| `crates/db/tests/dashboard_header_prefs.rs` | DB tests |
| `crates/core/src/models/mod.rs` | `header_mode` on `DashboardView`; patch body |
| `crates/api/src/routes/` dashboards module | PATCH preference; include mode on GET |
| `apps/web/src/schemas/dashboards/dashboards.ts` | Zod for `header_mode` |
| `apps/web/src/api/api.ts` + hooks | Client + mutation |
| `apps/web/src/pages/dashboard/DashboardPageHeader.tsx` | Modes, menu, collapse-on-scroll |
| `apps/web/src/pages/dashboard/DashboardStatsRow.tsx` | Compact one-line summary variant |
| `apps/web/src/pages/dashboard/DashboardHero.module.css` | Compact header / collapsed styles |
| `docs/product/features.md`, `docs/CHANGELOG.md` | User-visible bullets under Unreleased |
| `docs/design/dashboard-header-mode.md` (optional short) | Lasting design note in feature PR |

---

### Task 1: Folder window pure helpers (TDD)

**Files:**
- Create: `apps/web/src/pages/app-shell/folderWindow.ts`
- Create: `apps/web/src/pages/app-shell/folderWindow.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest'
import { buildCategoryTree, type CatNode } from '@/lib'
import type { Category } from '@/schemas'
import { SIBLING_PAGE, visibleChildren, windowRootId, parentOf } from './folderWindow'

function cat(partial: Partial<Category> & Pick<Category, 'id' | 'name'>): Category {
  return {
    access: 'owner',
    shared_out: false,
    is_vault: false,
    ...partial,
  } as Category
}

function tree(): CatNode[] {
  return buildCategoryTree([
    cat({ id: 'work', name: 'Work' }),
    cat({ id: 'clients', name: 'Clients', parent_id: 'work' }),
    cat({ id: 'acme', name: 'Acme', parent_id: 'clients' }),
    cat({ id: 'y2024', name: '2024', parent_id: 'acme' }),
    cat({ id: 'q1', name: 'Q1', parent_id: 'y2024' }),
  ])
}

describe('folderWindow', () => {
  it('keeps root as window when depth ≤ 3', () => {
    expect(windowRootId(tree(), undefined, 'clients')).toBeNull()
  })

  it('slides so active deep folder stays within 3 levels of the window root', () => {
    // Path work→clients→acme→y2024→q1: window root becomes clients so q1 is at depth 3 under it.
    expect(windowRootId(tree(), undefined, 'q1')).toBe('clients')
  })

  it('parentOf returns the category parent id', () => {
    expect(parentOf(tree(), 'acme')).toBe('clients')
    expect(parentOf(tree(), 'work')).toBeNull()
  })

  it('visibleChildren caps at SIBLING_PAGE until expanded', () => {
    const many = Array.from({ length: 12 }, (_, i) => cat({ id: `c${i}`, name: `C${i}`, parent_id: 'work' }))
    const roots = buildCategoryTree([cat({ id: 'work', name: 'Work' }), ...many])
    const work = roots[0]!
    const capped = visibleChildren(work.children, false)
    expect(capped.shown).toHaveLength(SIBLING_PAGE)
    expect(capped.hidden).toBe(12 - SIBLING_PAGE)
    expect(visibleChildren(work.children, true).hidden).toBe(0)
  })
})
```

Adjust expected `windowRootId` if your path math uses a different slide (spec: max three indent levels visible). Document the chosen rule in a one-line comment on `windowRootId`.

- [ ] **Step 2: Run tests — expect FAIL**

Run: `cd apps/web && pnpm exec vitest run src/pages/app-shell/folderWindow.test.ts`  
Expected: FAIL (module missing)

- [ ] **Step 3: Implement helpers**

```ts
import type { CatNode } from '@/lib'

export const MAX_VISIBLE_DEPTH = 3
export const SIBLING_PAGE = 8

/** Ancestor ids from root to `id` inclusive; empty if missing. */
export function pathTo(roots: CatNode[], id: string): CatNode[] {
  const walk = (nodes: CatNode[], trail: CatNode[]): CatNode[] | null => {
    for (const n of nodes) {
      const next = [...trail, n]
      if (n.cat.id === id) return next
      const hit = walk(n.children, next)
      if (hit) return hit
    }
    return null
  }
  return walk(roots, []) ?? []
}

export function parentOf(roots: CatNode[], id: string): string | null {
  const path = pathTo(roots, id)
  return path.length >= 2 ? path[path.length - 2]!.cat.id : null
}

/**
 * Id of the subtree root for the sliding window, or null = real forest roots.
 * Active folder must lie within MAX_VISIBLE_DEPTH levels under that root.
 */
export function windowRootId(
  roots: CatNode[],
  manualRoot: string | null | undefined,
  activeFolder: string | undefined
): string | null {
  if (manualRoot) return manualRoot
  if (!activeFolder) return null
  const path = pathTo(roots, activeFolder)
  if (path.length <= MAX_VISIBLE_DEPTH) return null
  // Keep the last MAX_VISIBLE_DEPTH nodes; window root is the first of those.
  return path[path.length - MAX_VISIBLE_DEPTH]!.cat.id
}

export function subtreeAt(roots: CatNode[], rootId: string | null): CatNode[] {
  if (!rootId) return roots
  const path = pathTo(roots, rootId)
  return path.length ? [path[path.length - 1]!] : roots
}

export function visibleChildren(
  children: CatNode[],
  expanded: boolean
): { shown: CatNode[]; hidden: number } {
  if (expanded || children.length <= SIBLING_PAGE) {
    return { shown: children, hidden: 0 }
  }
  return { shown: children.slice(0, SIBLING_PAGE), hidden: children.length - SIBLING_PAGE }
}
```

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd apps/web && pnpm exec vitest run src/pages/app-shell/folderWindow.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/pages/app-shell/folderWindow.ts apps/web/src/pages/app-shell/folderWindow.test.ts
git commit -m "$(cat <<'EOF'
feat: add sliding folder window helpers for sidebar tree

EOF
)"
git push -u origin HEAD
```

---

### Task 2: Rewrite SidebarFolders

**Files:**
- Modify: `apps/web/src/pages/app-shell/SidebarFolders.tsx`
- Modify: `apps/web/src/pages/app-shell/AppSidebar.test.tsx` (and/or new `SidebarFolders.test.tsx`)
- Modify: `apps/web/src/pages/app-shell/folderLists.ts` — stop exporting recent list for sidebar if unused; keep file only if tests still need it elsewhere

- [ ] **Step 1: Failing UI test**

Add a test that expanded recent-only copy (`Show all N folders`) is gone, filter is always available, and a deep active folder shows a `Back to` / parent control (`‹` + parent name). Use existing category fixtures from `AppSidebar.test.tsx`.

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement SidebarFolders**

Behavior checklist:
- Always show filter + Unsorted + tree (drop `useLocalStorage` expanded/recent mode).
- `manualRoot` state: null at forest; set to child id when user expands past depth; **‹ Parent** sets to `parentOf(manualRoot)` or null.
- `windowRootId(tree, manualRoot, activeFolder)` + `subtreeAt` for body.
- Depth under window: NavLink children only to `MAX_VISIBLE_DEPTH`; deeper open updates `manualRoot` instead of nesting further.
- Per-parent `showAll` Set for sibling expansion; **Show more** uses `visibleChildren`.
- Keep `folderIcon` / `sharedMark` / `FlatFolderLink` for filter matches.
- Custom icons via existing `folderIcon`.

- [ ] **Step 4: Tests PASS; prettier + tsc on touched files**

- [ ] **Step 5: Commit + push**

```bash
git commit -m "$(cat <<'EOF'
feat: sliding three-level folder tree in the sidebar

EOF
)"
```

---

### Task 3: Header preference migration + DB

**Files:**
- Create: `migrations/075_dashboard_header_prefs.sql`
- Create or extend: `crates/db/src/repo/dashboards.rs` (or new `dashboard_header_prefs.rs` + `mod` export)
- Create: `crates/db/tests/dashboard_header_prefs.rs`

- [ ] **Step 1: Confirm next migration number on origin/main** (`ls migrations | sort | tail`) — use **075** only if free; renumber if taken.

- [ ] **Step 2: Write failing DB test** (pattern from `crates/db/tests/dashboard_pins.rs`): missing pref → treat as comfortable; upsert compact for user A; user B still comfortable on same dashboard.

- [ ] **Step 3: Run with throwaway DB**

```bash
DATABASE_URL=postgres://linkdean:linkdean@localhost:55432/linkdean_test cargo test -j 2 -p linkdean-db --test dashboard_header_prefs
```

Expected: FAIL until migration + repo exist. Ensure no `skipping ... DATABASE_URL unset`.

- [ ] **Step 4: Migration**

```sql
-- Per-viewer dashboard header density (Comfortable default when no row).
CREATE TABLE dashboard_header_prefs (
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    dashboard_id UUID NOT NULL REFERENCES dashboards (id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('comfortable', 'compact')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, dashboard_id)
);

CREATE INDEX dashboard_header_prefs_dashboard_id_idx
    ON dashboard_header_prefs (dashboard_id);
```

Repo helpers: `get_header_mode(pool, user_id, dashboard_id) -> Result<String>` defaulting to `"comfortable"`; `upsert_header_mode(...)`.

- [ ] **Step 5: Tests PASS; commit + push**

```bash
git commit -m "$(cat <<'EOF'
feat: store per-viewer dashboard header mode

EOF
)"
```

---

### Task 4: API + models for header_mode

**Files:**
- Modify: `crates/core/src/models/mod.rs` — on `DashboardView` add:

```rust
/// Viewer preference: `comfortable` (default) or `compact`.
#[serde(default = "default_header_mode")]
pub header_mode: String,
```

with `fn default_header_mode() -> String { "comfortable".into() }`

- Patch body: `PatchDashboardHeaderMode { mode: String }` or extend an existing small PATCH.
- Modify: dashboard GET builder to load pref.
- Add: `PUT` or `PATCH /dashboards/{id}/header-mode` (auth user must be able to **read** the dashboard).
- OpenAPI / utoipa annotations as siblings do.
- Test: API or DB-level coverage that GET includes mode after upsert.

- [ ] **Steps:** failing test → implement → `cargo test -j 2` relevant packages → commit

```bash
git commit -m "$(cat <<'EOF'
feat: expose dashboard header_mode on view and patch

EOF
)"
```

---

### Task 5: Web client + header UI

**Files:**
- Modify: `apps/web/src/schemas/dashboards/dashboards.ts` — `header_mode: z.enum(['comfortable', 'compact']).default('comfortable')`
- Modify: `apps/web/src/api/api.ts` + dashboard hooks
- Modify: `DashboardStatsRow.tsx` — add `variant: 'tiles' | 'line'`; line renders one `Text` summary from the same `DashboardStats`
- Modify: `DashboardPageHeader.tsx` — Comfortable vs Compact; scroll collapse; ⋯ menu items
- Modify: `DashboardHero.module.css`
- Tests: header test file(s) for mode switch and collapsed chrome

**UI rules (spec):**
- Comfortable at top: date, greeting, title/actions, **line** stats (not five tiles), filter.
- Comfortable scrolled: title + actions + filter only (IntersectionObserver or scroll container ref on the page scroll parent — match how AppShell scrolls).
- Compact always: title + actions + filter.
- Menu: `Header: Comfortable` / `Header: Compact` calling the patch mutation; invalidate dashboard query.

- [ ] **TDD:** write component test for line stats + menu calling mutate → implement → prettier/tsc/vitest → commit

```bash
git commit -m "$(cat <<'EOF'
feat: Comfortable and Compact dashboard header modes

EOF
)"
```

---

### Task 6: Docs for visual wave

**Files:**
- Modify: `docs/product/features.md` — folder tree + header mode bullets
- Modify: `docs/CHANGELOG.md` under `## [Unreleased]`
- Grep stale “recent folders” / five-tile stats wording in `docs/` and fix in the same commit
- Optional: `docs/design/dashboard-header-mode.md` short lasting note

- [ ] **Commit**

```bash
git commit -m "$(cat <<'EOF'
docs: folder tree and dashboard header modes

EOF
)"
```

- [ ] **`graphify update .`** from repo root
- [ ] Open PR with `GH_TOKEN=$(gh auth token --user arsamsarabi) gh pr create ...` summarizing visual wave only

---

## Visual wave done when

- Deep folders: ≤3 indents; ‹ Parent works; custom icons show; Show more for long sibling lists; no recent-only mode.
- New dashboard view: Comfortable by default; Compact persists per viewer; scroll collapses Comfortable chrome; filter remains.
