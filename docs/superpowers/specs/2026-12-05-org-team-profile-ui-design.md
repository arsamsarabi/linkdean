# Org & team profile UI

Agreed 2026-12-05. Extends [organizations and teams](../../design/organizations-and-teams.md). Implementation plan follows after review.

## Goal

Owners and admins can create, edit, and delete teams, and edit organization profile (name, description, icon), from Organization settings. Deleting a team asks whether to soft-delete content or move it into **General**. A shared icon picker powers categories, organizations, and teams.

## Out of scope

- Image/logo uploads for organizations or teams  
- Member-created teams / policy toggles for who may create teams  
- Redesigning settings navigation (keep current tabs)  
- Instance-admin suspend of organizations  

## UI (Approach A)

Keep existing Organization settings tabs. Add **General** first.

### General tab

Full-width layout: icon control on the left; **Name** and **Description** fill the remaining width; **Save** right-aligned.

Fields:

| Field | Rules |
| --- | --- |
| Icon | Optional; same curated Tabler keys as category icons; clearable |
| Name | Required; trimmed; max length matches create-org today |
| Description | Optional plain text; short (suggest ≤500 chars) |

Owners and admins only. Others see read-only profile or no General tab (match other admin-only tabs).

### Teams tab

Header: title + **New team** (owners/admins).

Each row: icon, name, description snippet, badges (`default`, `archived`). Actions:

| Team | Actions |
| --- | --- |
| Default (General) | Edit only |
| Live non-default | Edit, Archive, Delete |
| Archived | Restore, Delete (no edit while archived) |
| Soft-deleted (within grace) | Restore only — admins see these rows via an include-deleted list for this tab |

**New team** / **Edit** open a drawer (same pattern as category edit): icon, name, description; full-width fields. Owners/admins only.

**Delete** opens a confirm with two choices (required):

1. **Move into General** — reassign this team’s folders, bookmarks, and dashboards to the default team, then remove the empty team.  
2. **Soft-delete for 30 days** — existing behavior: stamp `deleted_at` on the team and its live folders/bookmarks/dashboards; hide from switcher; restore undoes the stamp while within retention.

Copy must say personal libraries are untouched and people remain organization members.

### Danger zone

Keep type-name org delete and restore. Clarify in copy: members lose the workspace after grace; personal libraries stay; owners can restore within 30 days.

## Shared IconPicker

Extract the current category icon picker into a reusable control (e.g. `IconPicker`) fed by `CATEGORY_ICON_OPTIONS` / the shared allowlist.

Used by:

- Category create/edit (replace `CategoryIconPicker` wrapper or thin alias)  
- Organization General tab  
- Team create/edit drawer  

Server allowlist stays the single source of truth (already expanded for categories). Org/team icon keys use the same `normalize_category_icon` rules (or a renamed shared helper).

## Data & API

### Schema

- `organizations`: nullable `description` (text), nullable `icon` (text, allowlisted)  
- `teams`: nullable `description` (text), nullable `icon` (text, allowlisted)  

Migration + model/`TeamView`/`Organization` (or workspace) view fields.

### Endpoints

| Action | Notes |
| --- | --- |
| `PATCH /organizations/{id}` | Body: `name?`, `description?`, `icon?` (null clears). Owner/admin. |
| `POST /organizations/{id}/teams` | Already creates by name; accept `description?`, `icon?`. |
| `PATCH /organizations/{id}/teams/{team_id}` | `name?`, `description?`, `icon?`. Owner/admin. Default team may be renamed. |
| `DELETE /organizations/{id}/teams/{team_id}` | Query or body `disposition`: `soft_delete` (default, today’s behavior) or `move_to_default`. Owner/admin. Refuse default team. |

### `move_to_default` behavior

In one transaction:

1. Resolve default team for the org.  
2. Reassign live team-owned rows with `team_id = deleted` → default team id: at least `categories`, `bookmarks`, `dashboards`, and team-scoped `tags` (same ownership model as create/list).  
3. Soft-delete the empty non-default team row only (do **not** stamp `deleted_at` on content that was moved).  
4. Audit: `team.deleted` with `disposition: move_to_default`.

Members of the deleted team: membership rows for that team go away; org membership unchanged. They still have the default team as today.

### Soft-delete (unchanged)

Existing `soft_delete_team` / `restore_deleted_team` / retention purge. UI must pass `disposition=soft_delete` explicitly or rely on default.

## Permissions

| Action | Who |
| --- | --- |
| Edit org profile | Owner, Admin |
| Create / edit / archive / delete teams | Owner, Admin |
| Soft-delete / move-to-default | Owner, Admin (same as delete today) |

## Testing

- Web: General save; IconPicker on category + org + team; Teams create/edit; delete dialog both dispositions; default team cannot delete/archive.  
- DB/API: patch org/team fields; icon allowlist; `move_to_default` moves content and leaves default team intact; soft_delete still hides content with team.  

## Docs

Update `docs/design/organizations-and-teams.md` lifecycle row for team delete (two dispositions), Interface (General + Teams UI), and `features.md` / changelog when shipping.
