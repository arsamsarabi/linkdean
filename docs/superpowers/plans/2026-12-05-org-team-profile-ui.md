# Org & team profile UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners/admins edit org profile (name, description, icon), create/edit/delete teams (with soft-delete vs move-to-General), and share one IconPicker with categories.

**Architecture:** Migration adds `description`/`icon` on `organizations` and `teams`. API gains PATCH org, PATCH team, extended create team, and DELETE disposition. Web extracts `IconPicker`, adds Organization settings **General** tab and richer **Teams** tab (drawer + delete dialog). Soft-delete behavior stays; `move_to_default` reassigns content then soft-deletes the empty team.

**Tech Stack:** Rust (axum, sqlx), Postgres migrations, React + Mantine + TanStack Query, Zod schemas, Vitest + cargo tests.

**Spec:** `docs/superpowers/specs/2026-12-05-org-team-profile-ui-design.md`

**Worktree:** Prefer a fresh branch/worktree from `origin/main` (do not stack on unrelated icon-allowlist work unless that PR already merged).

---

## File map

| Path | Role |
| --- | --- |
| `migrations/076_org_team_profile.sql` | Columns on orgs + teams |
| `crates/core/src/models/organizations.rs` | Models + Patch/Create bodies |
| `crates/db/src/repo/organizations.rs` | CRUD, move_to_default, list include_deleted |
| `crates/db/src/repo/categories.rs` | Reuse/share icon normalize (or call from orgs) |
| `crates/db/tests/org_lifecycle.rs` / new tests | move_to_default + patch |
| `crates/api/src/routes/organizations/mod.rs` | Routes |
| `apps/web/src/components/icon-picker/` | Shared IconPicker |
| `apps/web/src/components/category/CategoryIconPicker.tsx` | Thin re-export / wrapper |
| `apps/web/src/schemas/organizations/organizations.ts` | Zod fields |
| `apps/web/src/api/api.ts` | Client methods |
| `apps/web/src/hooks/organizations/useOrganizations.ts` | Mutations |
| `apps/web/src/pages/organizations/OrganizationSettingsPage.tsx` | Wire General + Teams |
| `apps/web/src/pages/organizations/OrganizationGeneralPanel.tsx` | New General UI |
| `apps/web/src/pages/organizations/OrganizationTeamsPanel.tsx` | New Teams UI |
| `apps/web/src/pages/organizations/TeamDrawer.tsx` | Create/edit drawer |
| `apps/web/src/pages/organizations/DeleteTeamModal.tsx` | Disposition confirm |
| `docs/design/organizations-and-teams.md`, `docs/product/features.md`, `docs/CHANGELOG.md` | Docs |

---

### Task 1: Migration + core models

**Files:**
- Create: `migrations/076_org_team_profile.sql`
- Modify: `crates/core/src/models/organizations.rs`

- [ ] **Step 1: Add migration**

```sql
-- migrations/076_org_team_profile.sql
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS icon TEXT;

ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS icon TEXT;
```

- [ ] **Step 2: Extend structs**

On `Organization`, `Team`, `OrganizationWorkspace`, `TeamView` add:

```rust
#[serde(default, skip_serializing_if = "Option::is_none")]
pub description: Option<String>,
#[serde(default, skip_serializing_if = "Option::is_none")]
pub icon: Option<String>,
```

(For sqlx `FromRow` on `Organization`/`Team`, columns are required as `Option<String>`.)

Add:

```rust
#[derive(Debug, Clone, Deserialize, utoipa::ToSchema)]
pub struct PatchOrganization {
    #[serde(default)]
    pub name: Option<String>,
    /// Omit = leave; `Some("")` / explicit null via `Option<Option<…>>` or a clear sentinel — use triple-option or separate `clear_icon` only if needed.
    /// Prefer: `description: Option<Option<String>>` with serde double-option, or patch fields as `Option<String>` where `None` means omit and empty string clears description; `icon` empty clears.
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Deserialize, utoipa::ToSchema)]
pub struct PatchTeam {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
}
```

Extend `CreateTeam`:

```rust
pub struct CreateTeam {
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
}
```

Semantics for PATCH: missing JSON key = leave unchanged; present `null` or `""` for `description`/`icon` = clear; present string = set. Implement with `#[serde(default)]` on `Option<Option<String>>` **or** document that the web always sends all three keys on Save (simplest for this plan): **web always sends full profile on Save**, so server can treat PATCH body as full replace of the three fields (name required non-empty). Prefer that for YAGNI:

```rust
pub struct PatchOrganization {
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
}
```

Same pattern for `PatchTeam` (name required).

Add:

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum TeamDeleteDisposition {
    SoftDelete,
    MoveToDefault,
}
```

- [ ] **Step 3: Commit**

```bash
git add migrations/076_org_team_profile.sql crates/core/src/models/organizations.rs
git commit -m "feat: org/team description and icon columns."
```

---

### Task 2: DB helpers — normalize description/icon; update SELECTs

**Files:**
- Modify: `crates/db/src/repo/organizations.rs`
- Modify: every `RETURNING` / `SELECT` for organizations/teams in this file to include `description, icon`

- [ ] **Step 1: Helpers next to `normalize_name`**

```rust
const MAX_DESCRIPTION: usize = 500;

fn normalize_description(raw: Option<String>) -> Result<Option<String>> {
    let Some(s) = raw else { return Ok(None) };
    let t = s.trim().to_string();
    if t.is_empty() {
        return Ok(None);
    }
    if t.len() > MAX_DESCRIPTION {
        return Err(Error::BadRequest(format!(
            "description max {MAX_DESCRIPTION} chars"
        )));
    }
    Ok(Some(t))
}

fn normalize_org_team_icon(icon: Option<String>) -> Result<Option<String>> {
    // Reuse category allowlist: either `pub(crate) use` a shared fn from categories,
    // or call `crate::repo::categories::normalize_category_icon` if made pub(crate).
    super::categories::normalize_category_icon(icon)
}
```

Make `normalize_category_icon` `pub(crate)` in `categories.rs` (already `Result<Option<String>>`).

- [ ] **Step 2: Fix all Organization/Team query_as RETURNING lists**

Include `description, icon` everywhere `Organization` or `Team` is loaded/updated so sqlx FromRow succeeds. Grep `RETURNING id, name` / `RETURNING id, organization_id, name` in this file and update.

- [ ] **Step 3: Extend `team_to_view` and workspace mapping** to pass description/icon.

- [ ] **Step 4: `cargo test -p linkdean-db -j 2 --lib` (unit) / fix compile; commit**

```bash
git add crates/db/src/repo/organizations.rs crates/db/src/repo/categories.rs
git commit -m "feat: load org/team profile fields in db queries."
```

---

### Task 3: `patch_organization` + extend `create_team` + `patch_team`

**Files:**
- Modify: `crates/db/src/repo/organizations.rs`
- Modify: `crates/api/src/routes/organizations/mod.rs`
- Test: extend `crates/db/tests/organizations.rs` or `org_lifecycle.rs`

- [ ] **Step 1: Failing DB test**

```rust
#[tokio::test]
async fn patch_organization_updates_profile() {
    let Some(pool) = pool_or_skip().await else { return };
    let owner = user(&pool, "patch-org").await;
    let org = db::create_organization(
        &pool,
        &owner,
        CreateOrganization { name: "Patch Co".into() },
    )
    .await
    .unwrap();
    let patched = db::patch_organization(
        &pool,
        owner.id,
        org.id,
        PatchOrganization {
            name: "Patch Co Renamed".into(),
            description: Some("Hello".into()),
            icon: Some("building".into()),
        },
    )
    .await
    .unwrap();
    assert_eq!(patched.name, "Patch Co Renamed");
    assert_eq!(patched.description.as_deref(), Some("Hello"));
    assert_eq!(patched.icon.as_deref(), Some("building"));
}
```

- [ ] **Step 2: Implement `patch_organization`** (Admin+)

Update name/description/icon; audit `organization.updated`; return `OrganizationWorkspace`.

- [ ] **Step 3: Extend `create_team` INSERT** to set description/icon via normalize helpers; audit unchanged.

- [ ] **Step 4: Implement `patch_team`** (Admin+); allow renaming default; refuse if `deleted_at` set; audit `team.updated`.

- [ ] **Step 5: Wire API**

- `PATCH /organizations/{id}` → `patch_organization`
- `PATCH /organizations/{id}/teams/{team_id}` → `patch_team`
- Keep POST create_team (body now richer)

Export new types in utoipa/`openApi` if required by project pattern.

- [ ] **Step 6: Run tests**

```bash
DATABASE_URL=postgres://linkdean:linkdean@localhost:55432/linkdean_test \
  cargo test -j 2 -p linkdean-db --test organizations -- --nocapture
```

- [ ] **Step 7: Commit**

```bash
git commit -m "feat: patch organization and team profile."
```

---

### Task 4: Team delete disposition `move_to_default`

**Files:**
- Modify: `crates/db/src/repo/organizations.rs` (`soft_delete_team` stays; add `delete_team_with_disposition`)
- Modify: `crates/api/src/routes/organizations/mod.rs` (`delete_team` reads query `disposition`)
- Test: `crates/db/tests/org_lifecycle.rs`

- [ ] **Step 1: Failing test**

Create org + team, create a team bookmark (use existing team_spaces helpers if available), call `delete_team_with_disposition(..., MoveToDefault)`, assert bookmark `team_id` is default team and source team `deleted_at` is set; content `deleted_at` is null.

- [ ] **Step 2: Implement move**

In one transaction:

1. Admin+; load team; refuse default / already deleted.  
2. Find default team id for org.  
3. `UPDATE categories SET team_id = $default WHERE team_id = $src AND deleted_at IS NULL`  
4. Same for `bookmarks`, `dashboards`.  
5. Tags: for each live tag on `$src`, if default already has same name, re-point `bookmark_tags` to the default tag and delete/soft-delete the src tag; else `UPDATE tags SET team_id = $default`.  
6. Soft-delete team row only (and clear `team_members` for that team).  
7. Audit payload includes `"disposition": "move_to_default"`.

- [ ] **Step 3: API**

```rust
#[derive(Debug, Deserialize)]
struct DeleteTeamQuery {
    #[serde(default)]
    disposition: Option<TeamDeleteDisposition>,
}
// default SoftDelete → existing soft_delete_team
```

- [ ] **Step 4: Tests green + commit**

```bash
git commit -m "feat: move team content to General on delete."
```

---

### Task 5: List teams including soft-deleted (admin settings)

**Files:**
- Modify: `list_teams_for_member` or add `list_teams_for_admin(pool, actor, org_id, include_deleted: bool)`
- API: `GET /organizations/{id}/teams?include_deleted=true` (Admin+ only when true)

- [ ] **Step 1: When `include_deleted`, return soft-deleted teams** (still in org) so settings can show Restore. Members/switcher keep `include_deleted=false`.

- [ ] **Step 2: Commit**

```bash
git commit -m "feat: list soft-deleted teams for org admins."
```

---

### Task 6: Shared IconPicker (web)

**Files:**
- Create: `apps/web/src/components/icon-picker/IconPicker.tsx`
- Create: `apps/web/src/components/icon-picker/IconPicker.module.css` (move from CategoryIconPicker.module.css)
- Create: `apps/web/src/components/icon-picker/index.ts`
- Modify: `apps/web/src/components/category/CategoryIconPicker.tsx` → re-export
- Modify: `apps/web/src/components/index.ts` export icon-picker
- Test: thin test that CategoryIconPicker still renders / or IconPicker test

- [ ] **Step 1: Move implementation** to `IconPicker` with props `{ value, onChange, label? }` using `CategoryIconKey` (shared key type is fine; rename type later only if needed).

- [ ] **Step 2: `CategoryIconPicker` becomes:**

```tsx
export { IconPicker as CategoryIconPicker } from '../icon-picker'
```

Or wrapper that passes `label="Icon"`.

- [ ] **Step 3: Run existing category icon tests / `pnpm exec vitest run` for touched tests

- [ ] **Step 4: Commit**

```bash
git commit -m "refactor: extract shared IconPicker for categories."
```

---

### Task 7: Web schemas, API client, hooks

**Files:**
- Modify: `apps/web/src/schemas/organizations/organizations.ts`
- Modify: `apps/web/src/api/api.ts`
- Modify: `apps/web/src/hooks/organizations/useOrganizations.ts`

- [ ] **Step 1: Zod** — add `description`/`icon` nullish on `organizationWorkspaceSchema` and `teamViewSchema`.

- [ ] **Step 2: API**

```ts
patchOrganization: (id, body: { name: string; description?: string | null; icon?: string | null }) =>
  req(`/organizations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, organizationWorkspaceSchema),

createOrganizationTeam: (id, body: { name: string; description?: string | null; icon?: string | null }) => ...

patchOrganizationTeam: (id, teamId, body: { name: string; description?: string | null; icon?: string | null }) =>
  req(`/organizations/${id}/teams/${teamId}`, { method: 'PATCH', body: JSON.stringify(body) }, teamViewSchema),

deleteOrganizationTeam: (id, teamId, disposition: 'soft_delete' | 'move_to_default' = 'soft_delete') =>
  req(`/organizations/${id}/teams/${teamId}?disposition=${disposition}`, { method: 'DELETE' }, okSchema),

listOrganizationTeams: (id, opts?: { includeDeleted?: boolean }) =>
  req(`/organizations/${id}/teams${opts?.includeDeleted ? '?include_deleted=true' : ''}`, {}, z.array(teamViewSchema)),
```

- [ ] **Step 3: Hooks** — `usePatchOrganization`, `useCreateOrganizationTeam`, `usePatchOrganizationTeam`; update `useDeleteTeam` to accept disposition; `useOrganizationTeams(id, { includeDeleted: true })` for settings.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: web client for org/team profile APIs."
```

---

### Task 8: Organization General panel

**Files:**
- Create: `apps/web/src/pages/organizations/OrganizationGeneralPanel.tsx`
- Create: `apps/web/src/pages/organizations/OrganizationGeneralPanel.test.tsx`
- Modify: `OrganizationSettingsPage.tsx` — insert `Tabs.Tab value="general"` first; default tab `general`

- [ ] **Step 1: Failing test** — renders Name field and Save; calls patch on save.

- [ ] **Step 2: Implement panel** — full-width: IconPicker left, name + description Textarea right, Save. Use `usePatchOrganization`. Load initial values from `useOrganization(id)`.

- [ ] **Step 3: Wire tab; tests pass; commit**

```bash
git commit -m "feat: organization General settings tab."
```

---

### Task 9: Teams panel, TeamDrawer, DeleteTeamModal

**Files:**
- Create: `TeamDrawer.tsx`, `DeleteTeamModal.tsx`, `OrganizationTeamsPanel.tsx` (+ tests)
- Modify: `OrganizationSettingsPage.tsx` — replace inline Teams panel with `OrganizationTeamsPanel`

- [ ] **Step 1: Tests**

- Owner sees New team; default row has Edit only  
- Delete modal requires choosing disposition before confirm  
- Soft-deleted row shows Restore  

- [ ] **Step 2: Implement**

- List with `includeDeleted: true`  
- Drawer: IconPicker + name + description  
- DeleteTeamModal: radio Move into General / Soft-delete 30 days; copy about members staying and personal libraries untouched  
- Archive/Restore/Delete wiring  

- [ ] **Step 3: Danger zone copy tweak** on same page (members lose workspace after grace; personal libraries stay).

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: teams create/edit/delete UI with disposition."
```

---

### Task 10: Docs + graphify

**Files:**
- Modify: `docs/design/organizations-and-teams.md` (Lifecycle team delete row; Interface General/Teams)
- Modify: `docs/product/features.md` Organizations section
- Modify: `docs/CHANGELOG.md` under `[Unreleased]`

- [ ] **Step 1: Update prose** to match two delete dispositions and profile fields.

- [ ] **Step 2: `graphify update .`** from repo root (do not commit `graphify-out/`).

- [ ] **Step 3: Commit docs only**

```bash
git commit -m "docs: org/team profile and team delete dispositions."
```

- [ ] **Step 4: Open PR** summarizing UI + API + lifecycle.

---

## Self-review (plan vs spec)

| Spec item | Task |
| --- | --- |
| General tab full-width | 8 |
| Teams CRUD + delete choice | 4, 5, 9 |
| Shared IconPicker | 6 |
| description/icon schema | 1–3 |
| move_to_default | 4 |
| soft-delete unchanged | 4 (default) |
| include soft-deleted for Restore | 5, 9 |
| Danger zone copy | 9 |
| Docs | 10 |
| Owners/admins only | existing Admin gates on create/patch/delete |

No TBD placeholders left for implementers; tag name conflicts called out in Task 4.
