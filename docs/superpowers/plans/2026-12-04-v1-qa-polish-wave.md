# V1 QA Polish Wave Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the remaining V1 QA items: Remove archive affordances, confirm pinned-section reorder, admin User management states, plain re-index copy, and first-field focus on opening forms.

**Architecture:** Reuse `useDeleteArchives` / `ConfirmModal` (already in `ArchiveSection`); surface **Remove archive** on Peek and bookmark menus. Pinned section D&D already lives in `PinnedBody` during Edit layout — audit, cover gaps, check off. Align admin bans with Users/Invites/Reports state patterns. Replace Meilisearch jargon in `AdminSearchIndexPanel`. Apply Mantine `data-autofocus` everywhere a drawer/modal opens on a text field (notably `BookmarkDrawer` URL).

**Tech Stack:** React + Mantine + Vitest; existing archive/dashboard hooks.

**Spec:** `docs/superpowers/specs/2026-12-04-v1-qa-feedback-ux-design.md` (§3–§7)  
**Depends on:** Prefer merging visual wave first if both open; polish can branch from `origin/main` independently.

**Branch:** `git fetch origin && git switch -c feat/v1-qa-polish-wave origin/main`  
**Commit gate:** same as visual wave (prettier, tsc, stage only your files, `graphify update .` at end).

---

## File map

| File | Responsibility |
| --- | --- |
| `apps/web/src/components/archive/ArchiveSection.tsx` | Align copy to “Remove archive” |
| `apps/web/src/components/bookmark/BookmarkCardMenu.tsx` | Menu item when archived |
| Peek panel / bookmark detail archive chrome | Remove control beside status |
| `apps/web/src/pages/dashboard/PinnedBody.tsx` + editor tests | Audit reorder; fill test gaps |
| `apps/web/src/pages/admin/BannedUsersPanel.tsx` | Loading / empty / error (stop returning `null`) |
| Other User management panels | Fill any missing state |
| `apps/web/src/pages/admin/AdminPlatformSettings.tsx` | Re-index plain copy |
| `apps/web/src/components/bookmark/BookmarkDrawer.tsx` | `data-autofocus` on URL |
| Other drawers/modals missing autofocus | Audit + fix |
| `docs/product/features.md`, `docs/CHANGELOG.md` | Bullets |
| `linkdean-infra/docs/ops/v1-qa-feedback.md` | Check off completed items when shipped |

---

### Task 1: Remove archive everywhere it should appear

**Files:**
- Modify: `ArchiveSection.tsx` — labels `Remove archive` / confirm title+body per spec (“Remove archived copies of this bookmark?”)
- Modify: `BookmarkCardMenu.tsx` — when bookmark has archives (truthy length / status — remember API omits empty fields), show **Remove archive** (and keep Archive… as appropriate)
- Modify: Peek UI (find via `graphify query "PeekPanel archive"` — likely `PeekPanel.tsx` / peek chrome) — button next to archive status calling same confirm + `useDeleteArchives`
- Tests: menu + Peek + ArchiveSection copy/behavior

- [ ] **Step 1: Failing tests** for menu item visible when `archives` present; absent when not; confirm calls `deleteArchives`.

- [ ] **Step 2: Implement** — share a tiny helper or reuse ArchiveSection confirm pattern; do not duplicate delete API logic.

- [ ] **Step 3: vitest PASS; commit**

```bash
git commit -m "$(cat <<'EOF'
feat: surface Remove archive on Peek and bookmark menus

EOF
)"
```

---

### Task 2: Pinned section reorder audit

**Context:** `PinnedBody.tsx` already implements dnd-kit reorder in Edit layout; `DashboardBoardEditor` wires `onMovePin`. Spec matches existing behavior (hand-picked / `kind === 'pinned'` only, edit mode only).

**Files:**
- Read: `PinnedBody.tsx`, `useDashboardEdit.ts` (`movePin`), `DashboardBoardEditor.test.tsx`
- Modify: add or extend tests that drag/keyboard reorder updates `bookmark_ids` order and save payload
- Modify: UX only if discoverability is weak (e.g. visible grip already present — keep; ensure section settings copy mentions drag order)

- [ ] **Step 1:** Write a failing test if reorder persistence is untested.

- [ ] **Step 2:** Fix any bug found (order not saved, handles missing outside editor, etc.). If already correct, keep the new test as regression coverage.

- [ ] **Step 3: Commit**

```bash
git commit -m "$(cat <<'EOF'
test: cover pinned section bookmark reorder in edit layout

EOF
)"
```

(Use `fix:` if a real bug was fixed.)

---

### Task 3: Admin User management states

**Files:**
- Modify: `BannedUsersPanel.tsx` — today returns `null` when empty and has no loading/error UI
- Verify: `AdminUsersPanel.tsx`, `AdminInvitesPanel.tsx`, `AdminReportsPanel.tsx` already have loading/empty/error; fill any gap (e.g. users empty when filter matches nothing vs no users at all — keep clear copy)
- Tests: `BannedUsersPanel.test.tsx` — loading skeleton/loader; empty “No banned users”; error + retry

Target shape for bans (match Invites):

```tsx
if (bans.isError) {
  return (
    <Paper p="xl" withBorder>
      <QueryErrorAlert error={bans.error} onRetry={() => void bans.refetch()} />
    </Paper>
  )
}
if (bans.isLoading) {
  return (
    <Paper p="xl" withBorder>
      <SettingsSkeleton />
    </Paper>
  )
}
if (rows.length === 0) {
  return (
    <Paper p="xl" withBorder>
      <Text fw={500}>Banned users</Text>
      <Text size="sm" c="dimmed">
        No banned users.
      </Text>
    </Paper>
  )
}
// existing list UI
```

Import `QueryErrorAlert` / `SettingsSkeleton` the same way Invites does.

- [ ] **TDD → implement → commit**

```bash
git commit -m "$(cat <<'EOF'
fix: loading empty and error states for admin bans tab

EOF
)"
```

---

### Task 4: Re-index search plain copy

**Files:**
- Modify: `apps/web/src/pages/admin/AdminPlatformSettings.tsx` (`AdminSearchIndexPanel`)
- Modify: `AdminPlatformSettings.test.tsx` if it asserts old string

Replace the dimmed paragraph with spec meaning (Admin voice OK):

```tsx
<Text size="sm" c="dimmed">
  Rebuilds the search index from your library so titles, notes, and archived page text stay
  findable. Safe to run; it can take a few minutes on a large library.
</Text>
```

Drop “Meilisearch” / “Postgres” from the admin button blurb unless another ops doc needs the jargon (ops guides can stay technical).

- [ ] **Commit**

```bash
git commit -m "$(cat <<'EOF'
docs(ui): plain-language admin re-index search explanation

EOF
)"
```

---

### Task 5: Focus first field on open forms

**Files:**
- Modify: `BookmarkDrawer.tsx` — add `data-autofocus` to the URL `TextInput` (new bookmark and edit — first field is URL)
- Audit: `rg -n "Drawer|Modal" apps/web/src --glob '*.tsx'` vs `data-autofocus`; add to any opening form with a text field that lacks it (create flows especially)
- Tests: `BookmarkDrawer.test.tsx` — assert URL input is focused when opened (or has `data-autofocus` if jsdom focus is flaky — prefer real focus check if the suite already does)

Mantine FocusTrap uses `data-autofocus` on the first focusable — match `CategoryDrawer` / `EditCategoryDrawer`.

- [ ] **Commit**

```bash
git commit -m "$(cat <<'EOF'
fix: focus the first field when bookmark and other forms open

EOF
)"
```

---

### Task 6: Docs + QA checklist

**Files:**
- `docs/product/features.md`, `docs/CHANGELOG.md`
- `linkdean-infra/docs/ops/v1-qa-feedback.md` — mark completed items `[x]` in a separate infra PR/commit if that repo’s workflow allows

- [ ] Grep stale “Delete archive” user-facing docs if product docs used that phrase; align to Remove archive where user-facing
- [ ] `graphify update .` in linkdean
- [ ] Open polish PR

---

## Polish wave done when

- Remove archive on Peek + menus + drawer section; confirm then deletes copies.
- Pinned reorder covered by tests; edit-layout D&D still works.
- All four User management tabs show loading, empty, and error.
- Re-index blurb is plain language.
- New bookmark drawer focuses URL; other audited forms focus first field.
