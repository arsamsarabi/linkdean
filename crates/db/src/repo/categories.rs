use chrono::{DateTime, Utc};
use linkdean_core::crypto;
use linkdean_core::VaultKeyring;
use linkdean_core::{
    BookmarkView, Category, CategoryAccess, CategoryPublicLinkView, CategoryRestrictionView,
    CategoryView, CreateBookmark, CreateCategory, Error, ForkCategory, PublicBookmarkView,
    PublicListView, Result, SetCategoryRestriction, TeamRole, UpdateCategory,
};
use sqlx::AssertSqlSafe;
use sqlx::PgPool;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use super::bookmarks::{
    bookmark_to_view, create_bookmark, get_bookmark_raw, tags_for_bookmark, tags_for_bookmarks,
};
use super::shares::{
    bookmark_can_read, category_access, list_shared_categories, owned_shared_out_invitees,
    require_category_owner, require_category_read, require_category_write,
};
use super::users::find_user_by_id;

const PUBLIC_SLUG_PREFIX: &str = "ldl_";

fn public_list_path(slug: &str) -> String {
    format!("/l/{slug}")
}

fn new_public_slug() -> String {
    let secret = hex::encode(crypto::random_bytes(16));
    format!("{PUBLIC_SLUG_PREFIX}{secret}")
}

fn to_public_link_view(slug: Option<&str>) -> CategoryPublicLinkView {
    match slug {
        Some(s) if !s.is_empty() => CategoryPublicLinkView {
            enabled: true,
            slug: Some(s.to_string()),
            path: Some(public_list_path(s)),
        },
        _ => CategoryPublicLinkView {
            enabled: false,
            slug: None,
            path: None,
        },
    }
}

/// Allowlist of category icon keys. Keep in sync with
/// `apps/web/src/lib/categories/categoryIcons.ts` (`CATEGORY_ICON_OPTIONS`).
/// Empty / missing clears the icon; unknown keys are rejected (not silently dropped).
pub(crate) fn normalize_category_icon(icon: Option<String>) -> Result<Option<String>> {
    const ALLOWED: &[&str] = &[
        "abacus",
        "accessible",
        "ad",
        "alien",
        "anchor",
        "api",
        "apple",
        "archive",
        "article",
        "atom",
        "award",
        "baby",
        "backpack",
        "bag",
        "balloon",
        "bank",
        "barbell",
        "basket",
        "basketball",
        "bath",
        "beach",
        "bed",
        "beer",
        "bell",
        "bike",
        "binary",
        "bluetooth",
        "bolt",
        "book",
        "book-alt",
        "bookmark",
        "books",
        "bottle",
        "bottle-baby",
        "box",
        "braces",
        "brackets",
        "bread",
        "briefcase",
        "brush",
        "bug",
        "building",
        "bus",
        "butterfly",
        "cactus",
        "cake",
        "calendar",
        "camera",
        "campfire",
        "car",
        "card",
        "cart",
        "cash",
        "cat",
        "certificate",
        "chart-bar",
        "chart-line",
        "chart-pie",
        "chatbot",
        "cheese",
        "chess",
        "clipboard",
        "clock",
        "cloud",
        "code",
        "code-circle",
        "coffee",
        "coin",
        "command",
        "compass",
        "confetti",
        "cookie",
        "cpu",
        "crown",
        "cup",
        "database",
        "desktop",
        "diamond",
        "dice",
        "disc",
        "dog",
        "dollar",
        "door",
        "drone",
        "droplet",
        "dumbbell",
        "egg",
        "eye",
        "factory",
        "file",
        "fingerprint",
        "first-aid",
        "fish",
        "flag",
        "flame",
        "flask",
        "flower",
        "football",
        "friends",
        "gamepad",
        "gas",
        "ghost",
        "gift",
        "git",
        "glass",
        "globe",
        "golf",
        "hammer",
        "hash",
        "headphones",
        "heart",
        "heartbeat",
        "home",
        "home-heart",
        "horse",
        "hospital",
        "ice-cream",
        "id",
        "inbox",
        "kayak",
        "key",
        "keyboard",
        "knight",
        "language",
        "laptop",
        "layers",
        "leaf",
        "library",
        "link",
        "lock",
        "lock-open",
        "luggage",
        "mail",
        "map",
        "map-pin",
        "math",
        "meat",
        "medal",
        "medical",
        "message",
        "microphone",
        "microscope",
        "mobile",
        "moon",
        "motorbike",
        "mountain",
        "movie",
        "mushroom",
        "music",
        "navigation",
        "news",
        "notebook",
        "notes",
        "package",
        "palette",
        "paw",
        "pencil",
        "phone",
        "photo",
        "piano",
        "piggy",
        "pill",
        "pizza",
        "plane",
        "planet",
        "plant",
        "playlist",
        "plug",
        "presentation",
        "printer",
        "puzzle",
        "quote",
        "radio",
        "rain",
        "receipt",
        "regex",
        "robot",
        "rocket",
        "route",
        "rss",
        "ruler",
        "run",
        "sailboat",
        "salad",
        "satellite",
        "scale",
        "school",
        "scooter",
        "seed",
        "send",
        "server",
        "settings",
        "shield",
        "shield-lock",
        "ship",
        "shirt",
        "signal",
        "skull",
        "smile",
        "snow",
        "sofa",
        "soup",
        "sparkles",
        "speaker",
        "spreadsheet",
        "spy",
        "star",
        "stethoscope",
        "store",
        "sun",
        "sunglasses",
        "sword",
        "tag",
        "tags",
        "target",
        "temperature",
        "tennis",
        "tent",
        "terminal",
        "theater",
        "ticket",
        "tool",
        "tools",
        "train",
        "tree",
        "trees",
        "trophy",
        "truck",
        "tv",
        "ufo",
        "umbrella",
        "usb",
        "user",
        "users",
        "video",
        "walk",
        "wallet",
        "warehouse",
        "wifi",
        "wind",
        "world",
        "writing",
        "yoga",
    ];
    let Some(raw) = icon else {
        return Ok(None);
    };
    let key = raw.trim().to_ascii_lowercase();
    if key.is_empty() {
        return Ok(None);
    }
    if ALLOWED.iter().any(|&a| a == key) {
        Ok(Some(key))
    } else {
        Err(Error::BadRequest(format!("unknown category icon “{key}”")))
    }
}

/// Refuse to put `id` under `new_parent` when `new_parent` is `id` or inside it.
/// The lock lasts until commit, so two opposite moves cannot each pass the check.
async fn refuse_cycle(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: Uuid,
    new_parent: Uuid,
) -> Result<()> {
    sqlx::query("SELECT pg_advisory_xact_lock(hashtext('category_tree'))")
        .execute(&mut **tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;
    let (inside,): (bool,) = sqlx::query_as(
        r#"
        WITH RECURSIVE up AS (
            SELECT id, parent_id FROM categories WHERE id = $1
            UNION
            SELECT c.id, c.parent_id FROM categories c JOIN up ON c.id = up.parent_id
        )
        SELECT EXISTS (SELECT 1 FROM up WHERE id = $2)
        "#,
    )
    .bind(new_parent)
    .bind(id)
    .fetch_one(&mut **tx)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    if inside {
        return Err(Error::BadRequest(
            "a list cannot move under itself or one of its sublists".into(),
        ));
    }
    Ok(())
}

pub async fn get_category_by_id(pool: &PgPool, id: Uuid) -> Result<Category> {
    sqlx::query_as::<_, Category>("SELECT * FROM categories WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|e| Error::msg(e.to_string()))?
        .ok_or(Error::NotFound)
}

pub async fn list_categories(
    pool: &PgPool,
    user_id: Uuid,
    include_hidden: bool,
    unlocked_vaults: &[Uuid],
    include_deleted: bool,
) -> Result<Vec<CategoryView>> {
    let owned = sqlx::query_as::<_, Category>(
        r#"
        SELECT * FROM categories
        WHERE owner_user_id = $1
          AND ($2 OR is_hidden = FALSE)
          AND (is_vault = FALSE OR vault_id = ANY($3))
          AND ($4 OR deleted_at IS NULL)
        ORDER BY position, name
        "#,
    )
    .bind(user_id)
    .bind(include_hidden)
    .bind(unlocked_vaults)
    .bind(include_deleted)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    let shared_out = owned_shared_out_invitees(pool, user_id).await?;

    let mut by_id: HashMap<Uuid, CategoryView> = owned
        .into_iter()
        .map(|c| {
            let id = c.id;
            let mut view = CategoryView::from_category(c, CategoryAccess::Owner);
            if let Some(labels) = shared_out.get(&id) {
                view.shared_out = true;
                view.shared_with = labels.clone();
            }
            (id, view)
        })
        .collect();

    let shared = list_shared_categories(pool, user_id, include_hidden).await?;
    for (cat, access) in shared {
        by_id
            .entry(cat.id)
            .or_insert_with(|| CategoryView::from_category(cat, access));
    }

    let mut out: Vec<CategoryView> = by_id.into_values().collect();
    for view in &mut out {
        if !view.access.is_owner() {
            view.owner_display_name =
                super::users::owner_display_name_for_viewer(pool, view.owner_user_id, user_id)
                    .await?;
        }
    }
    let ids: Vec<Uuid> = out.iter().map(|v| v.id).collect();
    let latest: HashMap<Uuid, DateTime<Utc>> = sqlx::query_as::<_, (Uuid, DateTime<Utc>)>(
        r#"
        SELECT bc.category_id, MAX(b.updated_at)
        FROM bookmark_categories bc
        JOIN bookmarks b ON b.id = bc.bookmark_id
        WHERE bc.category_id = ANY($1) AND b.deleted_at IS NULL
        GROUP BY bc.category_id
        "#,
    )
    .bind(&ids)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?
    .into_iter()
    .collect();
    for view in &mut out {
        view.last_bookmark_at = latest.get(&view.id).copied();
    }
    out.sort_by(|a, b| {
        a.position
            .cmp(&b.position)
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(out)
}

/// Owned categories only (no shares). Used when resolving paths for a bookmark owner.
pub async fn list_owned_categories(
    pool: &PgPool,
    user_id: Uuid,
    include_hidden: bool,
    include_vault: bool,
) -> Result<Vec<Category>> {
    sqlx::query_as::<_, Category>(
        r#"
        SELECT * FROM categories
        WHERE owner_user_id = $1
          AND ($2 OR is_hidden = FALSE)
          AND ($3 OR is_vault = FALSE)
          AND deleted_at IS NULL
        ORDER BY position, name
        "#,
    )
    .bind(user_id)
    .bind(include_hidden)
    .bind(include_vault)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))
}

pub async fn get_category(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<CategoryView> {
    let access = category_access(pool, user_id, id).await?;
    let cat = get_category_by_id(pool, id).await?;
    let mut view = CategoryView::from_category(cat, access);
    if view.access.is_owner() {
        if let Some(labels) = owned_shared_out_invitees(pool, user_id).await?.remove(&id) {
            view.shared_out = true;
            view.shared_with = labels;
        }
    } else {
        view.owner_display_name =
            super::users::owner_display_name_for_viewer(pool, view.owner_user_id, user_id).await?;
    }
    Ok(view)
}

pub async fn create_category(
    pool: &PgPool,
    user_id: Uuid,
    req: CreateCategory,
) -> Result<CategoryView> {
    if req.team_id.is_some() && req.vault_id.is_some() {
        return Err(Error::BadRequest(
            "vault folders cannot live in a team space".into(),
        ));
    }
    if let Some(vault_id) = req.vault_id {
        super::vault::get_user_vault(pool, user_id, vault_id).await?;
    }

    let (owner_user_id, team_id) = if let Some(tid) = req.team_id {
        super::organizations::require_team_writable(
            pool,
            user_id,
            tid,
            linkdean_core::TeamRole::Editor,
        )
        .await?;
        if let Some(pid) = req.parent_id {
            let (parent, _) = require_category_write(pool, user_id, pid).await?;
            if parent.deleted_at.is_some() {
                return Err(Error::BadRequest("that folder is in Trash".into()));
            }
            if parent.team_id != Some(tid) {
                return Err(Error::BadRequest(
                    "parent folder must be in the same team space".into(),
                ));
            }
        }
        (None, Some(tid))
    } else if let Some(pid) = req.parent_id {
        let (parent, access) = require_category_write(pool, user_id, pid).await?;
        if parent.deleted_at.is_some() {
            return Err(Error::BadRequest("that folder is in Trash".into()));
        }
        if parent.vault_id != req.vault_id {
            return Err(Error::BadRequest(
                "a subcategory stays in its parent's vault".into(),
            ));
        }
        if req.vault_id.is_some() && !access.is_owner() {
            return Err(Error::Forbidden);
        }
        if parent.team_id.is_some() {
            // Inherit team space from parent when team_id omitted.
            (None, parent.team_id)
        } else {
            // Child under shared folder stays under folder owner's tree.
            (parent.owner_user_id, None)
        }
    } else {
        (Some(user_id), None)
    };

    let icon = normalize_category_icon(req.icon)?;
    let cat = sqlx::query_as::<_, Category>(
        r#"
        INSERT INTO categories (owner_user_id, team_id, parent_id, name, is_hidden, is_vault, icon, vault_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
        "#,
    )
    .bind(owner_user_id)
    .bind(team_id)
    .bind(req.parent_id)
    .bind(req.name)
    .bind(req.is_hidden)
    .bind(req.vault_id.is_some())
    .bind(icon)
    .bind(req.vault_id)
    .fetch_one(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    let access = category_access(pool, user_id, cat.id).await?;
    let view = CategoryView::from_category(cat, access);
    super::activity::record_activity(
        pool,
        user_id,
        linkdean_core::ActivityAction::Created,
        linkdean_core::ActivitySubjectType::Category,
        view.id,
        &view.name,
    )
    .await;
    Ok(view)
}

/// Folders in a team space (caller must be Viewer+).
/// Restricted folders the caller cannot see are omitted (Maintainers see all).
pub async fn list_team_categories(
    pool: &PgPool,
    user_id: Uuid,
    team_id: Uuid,
    include_hidden: bool,
    include_deleted: bool,
) -> Result<Vec<CategoryView>> {
    let role =
        super::organizations::require_team_role(pool, user_id, team_id, TeamRole::Viewer).await?;
    let access = role.to_category_access();
    let rows = sqlx::query_as::<_, Category>(
        r#"
        SELECT * FROM categories
        WHERE team_id = $1
          AND ($2 OR is_hidden = FALSE)
          AND ($3 OR deleted_at IS NULL)
        ORDER BY position, name
        "#,
    )
    .bind(team_id)
    .bind(include_hidden)
    .bind(include_deleted)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    let maintainer = role.at_least(TeamRole::Maintainer);
    let mut out = Vec::with_capacity(rows.len());
    for c in rows {
        if !maintainer && !user_passes_team_folder_restrictions(pool, user_id, c.id).await? {
            continue;
        }
        out.push(CategoryView::from_category(c, access));
    }
    Ok(out)
}

/// True when every restricted ancestor (including `category_id`) allowlists `user_id`,
/// or there is no restriction on the path. Callers that are Maintainers should skip this.
pub async fn user_passes_team_folder_restrictions(
    pool: &PgPool,
    user_id: Uuid,
    category_id: Uuid,
) -> Result<bool> {
    let mut current = Some(category_id);
    while let Some(id) = current {
        let row: Option<(bool, Option<Uuid>)> = sqlx::query_as(
            r#"
            SELECT is_restricted, parent_id FROM categories WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;
        let Some((is_restricted, parent_id)) = row else {
            return Ok(false);
        };
        if is_restricted {
            let allowed: bool = sqlx::query_scalar(
                r#"
                SELECT EXISTS (
                    SELECT 1 FROM category_restriction_members
                    WHERE category_id = $1 AND user_id = $2
                )
                "#,
            )
            .bind(id)
            .bind(user_id)
            .fetch_one(pool)
            .await
            .map_err(|e| Error::msg(e.to_string()))?;
            if !allowed {
                return Ok(false);
            }
        }
        current = parent_id;
    }
    Ok(true)
}

/// Set or replace the member allowlist; marks the folder restricted.
/// Maintainer+ on the owning team. Members must belong to that team (or be org admin/owner).
pub async fn set_category_restriction(
    pool: &PgPool,
    actor_user_id: Uuid,
    category_id: Uuid,
    req: SetCategoryRestriction,
) -> Result<CategoryRestrictionView> {
    let cat = get_category_by_id(pool, category_id).await?;
    let Some(team_id) = cat.team_id else {
        return Err(Error::BadRequest(
            "only team-space folders can be restricted".into(),
        ));
    };
    super::organizations::require_team_writable(pool, actor_user_id, team_id, TeamRole::Maintainer)
        .await?;

    for uid in &req.member_ids {
        // Allowlist seats are team members (or org admins acting as Maintainers).
        if super::organizations::effective_team_role(pool, *uid, team_id)
            .await
            .is_err()
        {
            return Err(Error::BadRequest(
                "restriction members must have access to this team".into(),
            ));
        }
    }

    let mut tx = pool.begin().await.map_err(|e| Error::msg(e.to_string()))?;
    sqlx::query("UPDATE categories SET is_restricted = TRUE, updated_at = now() WHERE id = $1")
        .bind(category_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;
    sqlx::query("DELETE FROM category_restriction_members WHERE category_id = $1")
        .bind(category_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;
    for uid in &req.member_ids {
        sqlx::query(
            r#"
            INSERT INTO category_restriction_members (category_id, user_id)
            VALUES ($1, $2)
            ON CONFLICT DO NOTHING
            "#,
        )
        .bind(category_id)
        .bind(uid)
        .execute(&mut *tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;
    }

    let organization_id = super::organizations::organization_id_for_team(pool, team_id).await?;
    super::organizations::record_audit(
        &mut tx,
        organization_id,
        Some(actor_user_id),
        "folder.restriction_set",
        serde_json::json!({
            "category_id": category_id,
            "member_ids": req.member_ids,
        }),
    )
    .await?;
    tx.commit().await.map_err(|e| Error::msg(e.to_string()))?;

    get_category_restriction(pool, actor_user_id, category_id).await
}

/// Clear restriction (folder visible to the whole team again).
pub async fn clear_category_restriction(
    pool: &PgPool,
    actor_user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryRestrictionView> {
    let cat = get_category_by_id(pool, category_id).await?;
    let Some(team_id) = cat.team_id else {
        return Err(Error::BadRequest(
            "only team-space folders can be restricted".into(),
        ));
    };
    super::organizations::require_team_writable(pool, actor_user_id, team_id, TeamRole::Maintainer)
        .await?;

    let mut tx = pool.begin().await.map_err(|e| Error::msg(e.to_string()))?;
    sqlx::query("DELETE FROM category_restriction_members WHERE category_id = $1")
        .bind(category_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;
    sqlx::query("UPDATE categories SET is_restricted = FALSE, updated_at = now() WHERE id = $1")
        .bind(category_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;

    let organization_id = super::organizations::organization_id_for_team(pool, team_id).await?;
    super::organizations::record_audit(
        &mut tx,
        organization_id,
        Some(actor_user_id),
        "folder.restriction_cleared",
        serde_json::json!({ "category_id": category_id }),
    )
    .await?;
    tx.commit().await.map_err(|e| Error::msg(e.to_string()))?;

    Ok(CategoryRestrictionView {
        category_id,
        is_restricted: false,
        member_ids: Vec::new(),
    })
}

/// Read the restriction; Maintainer+ or an allowlisted member may see the allowlist.
pub async fn get_category_restriction(
    pool: &PgPool,
    user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryRestrictionView> {
    let (cat, access) = require_category_read(pool, user_id, category_id).await?;
    if cat.team_id.is_none() {
        return Err(Error::BadRequest(
            "only team-space folders can be restricted".into(),
        ));
    }
    // Non-maintainers only learn they are allowlisted via being able to read the folder.
    let _ = access;
    let member_ids: Vec<Uuid> = sqlx::query_scalar(
        r#"
        SELECT user_id FROM category_restriction_members
        WHERE category_id = $1
        ORDER BY user_id
        "#,
    )
    .bind(category_id)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    Ok(CategoryRestrictionView {
        category_id,
        is_restricted: cat.is_restricted,
        member_ids,
    })
}

fn visibility_label(visibility: &str) -> &'static str {
    match visibility {
        "followers" => "Followers",
        "members" => "Members",
        _ => "Only me",
    }
}

/// `VaultLocked` when the category sits in a vault that is not in `unlocked`. Changing a
/// locked vault folder would hand its name back in the response.
pub async fn require_category_unlocked(
    pool: &PgPool,
    user_id: Uuid,
    id: Uuid,
    unlocked: &[Uuid],
) -> Result<()> {
    let (cat, _) = require_category_read(pool, user_id, id).await?;
    match cat.vault_id {
        Some(vault_id) if !unlocked.contains(&vault_id) => Err(Error::VaultLocked),
        _ => Ok(()),
    }
}

pub async fn update_category(
    pool: &PgPool,
    user_id: Uuid,
    id: Uuid,
    req: UpdateCategory,
) -> Result<CategoryView> {
    let (mut cat, access) = require_category_write(pool, user_id, id).await?;
    let before_name = cat.name.clone();
    let before_parent = cat.parent_id;
    let before_hidden = cat.is_hidden;
    let before_visibility = cat.visibility.clone();
    let before_position = cat.position;
    let before_icon = cat.icon.clone();

    if let Some(name) = req.name {
        cat.name = name;
    }
    if let Some(parent) = req.parent_id {
        if let Some(pid) = parent {
            // Moving: need write on new parent; owner-only if leaving owner's tree.
            let (new_parent, _) = require_category_write(pool, user_id, pid).await?;
            if new_parent.deleted_at.is_some() {
                return Err(Error::BadRequest("that folder is in Trash".into()));
            }
            // A folder stays in its owner's tree and its own vault (or outside vaults).
            // Crossing either would let deleting the other tree delete this one with it.
            if new_parent.owner_user_id != cat.owner_user_id || new_parent.team_id != cat.team_id {
                return Err(Error::Forbidden);
            }
            if new_parent.vault_id != cat.vault_id {
                return Err(Error::BadRequest(
                    "a folder can only move within its own vault, or outside vaults".into(),
                ));
            }
        } else if !access.is_owner() {
            // Non-owners cannot promote shared child to root under themselves.
            return Err(Error::Forbidden);
        }
        cat.parent_id = parent;
    }
    if let Some(h) = req.is_hidden {
        if !access.is_owner() {
            return Err(Error::Forbidden);
        }
        cat.is_hidden = h;
    }
    if let Some(visibility) = req.visibility {
        if !access.is_owner() {
            return Err(Error::Forbidden);
        }
        if cat.is_vault && visibility != linkdean_core::CategoryVisibility::Private {
            return Err(Error::BadRequest(
                "vault categories must stay private".into(),
            ));
        }
        cat.visibility = visibility.as_str().to_string();
    }
    if let Some(p) = req.position {
        cat.position = p;
    }
    if let Some(icon) = req.icon {
        cat.icon = normalize_category_icon(icon)?;
    }

    let mut changes: Vec<String> = Vec::new();
    let mut change_keys: Vec<&'static str> = Vec::new();
    if cat.name != before_name {
        changes.push(format!("renamed “{before_name}” → “{}”", cat.name));
        change_keys.push("name");
    }
    if cat.parent_id != before_parent {
        match (before_parent, cat.parent_id) {
            (_, None) => changes.push("moved to root".into()),
            (None, Some(_)) => changes.push("moved under another list".into()),
            _ => changes.push("moved".into()),
        }
        change_keys.push("parent_id");
    }
    if cat.is_hidden != before_hidden {
        changes.push(if cat.is_hidden {
            "hidden".into()
        } else {
            "unhidden".into()
        });
        change_keys.push("is_hidden");
    }
    if cat.visibility != before_visibility {
        changes.push(format!(
            "visibility set to {}",
            visibility_label(&cat.visibility)
        ));
        change_keys.push("visibility");
    }
    if cat.position != before_position {
        changes.push("reordered".into());
        change_keys.push("position");
    }
    if cat.icon != before_icon {
        match cat.icon.as_deref() {
            Some(icon) => changes.push(format!("icon set to {icon}")),
            None => changes.push("icon cleared".into()),
        }
        change_keys.push("icon");
    }

    let mut tx = pool.begin().await.map_err(|e| Error::msg(e.to_string()))?;
    if cat.parent_id != before_parent {
        if let Some(parent_id) = cat.parent_id {
            refuse_cycle(&mut tx, id, parent_id).await?;
        }
    }
    let updated = sqlx::query_as::<_, Category>(
        r#"
        UPDATE categories
        SET name = $1, parent_id = $2, is_hidden = $3, position = $4, icon = $5, visibility = $7, updated_at = now()
        WHERE id = $6
        RETURNING *
        "#,
    )
    .bind(&cat.name)
    .bind(cat.parent_id)
    .bind(cat.is_hidden)
    .bind(cat.position)
    .bind(&cat.icon)
    .bind(id)
    .bind(&cat.visibility)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    tx.commit().await.map_err(|e| Error::msg(e.to_string()))?;

    if !access.is_owner() {
        if let Some(owner_id) = updated.owner_user_id {
            super::notifications::notify_shared_edit(
                pool,
                user_id,
                owner_id,
                linkdean_core::NotificationSubjectType::Category,
                updated.id,
                &updated.name,
            )
            .await;
        }
    }

    let access = category_access(pool, user_id, updated.id).await?;
    let view = CategoryView::from_category(updated, access);
    if !changes.is_empty() {
        let summary = super::activity::update_summary(
            linkdean_core::ActivitySubjectType::Category,
            &view.name,
            &changes,
        );
        super::activity::record_activity_with(
            pool,
            user_id,
            linkdean_core::ActivityAction::Updated,
            super::activity::ActivitySubject {
                subject_type: linkdean_core::ActivitySubjectType::Category,
                subject_id: view.id,
                subject_title: &view.name,
            },
            Some(&summary),
            serde_json::json!({ "changes": change_keys }),
        )
        .await;
    }
    Ok(view)
}

/// Soft-delete category subtree (descendants included). Owner-only.
pub async fn delete_category(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<()> {
    require_category_owner(pool, user_id, id).await?;
    let cat = get_category_by_id(pool, id).await?;
    if cat.deleted_at.is_some() {
        return Ok(());
    }
    let title = cat.name.clone();
    // Collect subtree ids (owned).
    let owned = list_owned_categories(pool, user_id, true, true).await?;
    let mut ids = vec![id];
    let mut changed = true;
    while changed {
        changed = false;
        for c in &owned {
            if let Some(pid) = c.parent_id {
                if ids.contains(&pid) && !ids.contains(&c.id) && c.deleted_at.is_none() {
                    ids.push(c.id);
                    changed = true;
                }
            }
        }
    }
    let res = sqlx::query(
        r#"
        UPDATE categories
        SET deleted_at = now(), updated_at = now()
        WHERE owner_user_id = $1 AND id = ANY($2) AND deleted_at IS NULL
        "#,
    )
    .bind(user_id)
    .bind(&ids)
    .execute(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    if res.rows_affected() == 0 {
        return Err(Error::NotFound);
    }
    super::activity::record_activity(
        pool,
        user_id,
        linkdean_core::ActivityAction::Deleted,
        linkdean_core::ActivitySubjectType::Category,
        id,
        &title,
    )
    .await;
    Ok(())
}

pub async fn restore_category(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<()> {
    require_category_owner(pool, user_id, id).await?;
    // Restore this node + descendants that share the same soft-delete wave
    // (deleted_at not null under this root). Simpler: restore subtree by parent walk among deleted.
    let owned = sqlx::query_as::<_, Category>(
        r#"
        SELECT * FROM categories
        WHERE owner_user_id = $1 AND deleted_at IS NOT NULL
        "#,
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    let title = owned
        .iter()
        .find(|c| c.id == id)
        .map(|c| c.name.clone())
        .ok_or(Error::NotFound)?;
    let mut ids = vec![id];
    let mut changed = true;
    while changed {
        changed = false;
        for c in &owned {
            if let Some(pid) = c.parent_id {
                if ids.contains(&pid) && !ids.contains(&c.id) {
                    ids.push(c.id);
                    changed = true;
                }
            }
        }
    }
    sqlx::query(
        r#"
        UPDATE categories
        SET deleted_at = NULL, updated_at = now()
        WHERE owner_user_id = $1 AND id = ANY($2)
        "#,
    )
    .bind(user_id)
    .bind(&ids)
    .execute(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    // Restored under a folder still in Trash, it moves to the top level, so purging that
    // folder later cannot take it along.
    sqlx::query(
        r#"
        UPDATE categories c
        SET parent_id = NULL, updated_at = now()
        FROM categories p
        WHERE c.id = $1 AND p.id = c.parent_id AND p.deleted_at IS NOT NULL
        "#,
    )
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    super::activity::record_activity(
        pool,
        user_id,
        linkdean_core::ActivityAction::Restored,
        linkdean_core::ActivitySubjectType::Category,
        id,
        &title,
    )
    .await;
    Ok(())
}

/// Delete a category, honouring the owner's choice for vault items.
pub async fn delete_category_by_mode(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<()> {
    let live_vault_row: Option<(bool,)> = sqlx::query_as(
        r#"
        SELECT is_vault AND deleted_at IS NULL FROM categories
        WHERE id = $1 AND owner_user_id = $2
        "#,
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    delete_category(pool, user_id, id).await?;
    if live_vault_row.is_some_and(|r| r.0)
        && super::users::get_user_settings(pool, user_id)
            .await?
            .vault_delete_mode
            == "permanent"
    {
        purge_category(pool, user_id, id).await?;
    }
    Ok(())
}

/// Move live folders out from under the trashed folders `ids` (and their trashed
/// descendants) to the top level, so a purge's cascade cannot delete them.
pub(crate) async fn rescue_live_children<'e, E>(executor: E, ids: &[Uuid]) -> Result<u64>
where
    E: sqlx::PgExecutor<'e>,
{
    let res = sqlx::query(
        r#"
        WITH RECURSIVE doomed AS (
            SELECT id FROM categories WHERE id = ANY($1) AND deleted_at IS NOT NULL
            UNION
            SELECT c.id FROM categories c
            JOIN doomed ON c.parent_id = doomed.id
            WHERE c.deleted_at IS NOT NULL
        )
        UPDATE categories
        SET parent_id = NULL, updated_at = now()
        WHERE deleted_at IS NULL AND parent_id IN (SELECT id FROM doomed)
        "#,
    )
    .bind(ids)
    .execute(executor)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    Ok(res.rows_affected())
}

pub async fn purge_category(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<()> {
    require_category_owner(pool, user_id, id).await?;
    let title = sqlx::query_scalar::<_, String>(
        r#"
        SELECT CASE WHEN is_vault THEN 'Vault folder' ELSE name END FROM categories
        WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NOT NULL
        "#,
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?
    .ok_or(Error::NotFound)?;
    rescue_live_children(pool, &[id]).await?;
    let res = sqlx::query(
        r#"
        DELETE FROM categories
        WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NOT NULL
        "#,
    )
    .bind(id)
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    if res.rows_affected() == 0 {
        return Err(Error::NotFound);
    }
    super::activity::record_activity_with(
        pool,
        user_id,
        linkdean_core::ActivityAction::Deleted,
        super::activity::ActivitySubject {
            subject_type: linkdean_core::ActivitySubjectType::Category,
            subject_id: id,
            subject_title: &title,
        },
        Some(&format!("Permanently deleted list: {title}")),
        serde_json::json!({ "purged": true }),
    )
    .await;
    Ok(())
}

/// Fork a readable non-vault category tree into a new owned root + bookmark copies.
/// Returns `(new_root, copied_bookmarks)`.
pub async fn fork_category(
    pool: &PgPool,
    user_id: Uuid,
    source_id: Uuid,
    req: ForkCategory,
) -> Result<(CategoryView, Vec<BookmarkView>)> {
    let (root, _) = require_category_read(pool, user_id, source_id).await?;
    if root.is_vault {
        return Err(Error::BadRequest("cannot fork vault categories".into()));
    }
    if root.deleted_at.is_some() {
        return Err(Error::NotFound);
    }

    // The copy is built with the ordinary create helpers, which each commit. If any step
    // fails, everything made so far is deleted, so a fork lands whole or not at all.
    let mut made_categories: Vec<Uuid> = Vec::new();
    let mut made_bookmarks: Vec<Uuid> = Vec::new();
    let result = fork_category_inner(
        pool,
        user_id,
        source_id,
        root,
        req,
        &mut made_categories,
        &mut made_bookmarks,
    )
    .await;
    if result.is_err() {
        let undo = async {
            sqlx::query("DELETE FROM bookmarks WHERE id = ANY($1) AND owner_user_id = $2")
                .bind(&made_bookmarks)
                .bind(user_id)
                .execute(pool)
                .await?;
            sqlx::query("DELETE FROM categories WHERE id = ANY($1) AND owner_user_id = $2")
                .bind(&made_categories)
                .bind(user_id)
                .execute(pool)
                .await
        };
        if let Err(e) = undo.await {
            tracing::warn!(%user_id, %source_id, error = %e, "fork cleanup failed");
        }
    }
    result
}

async fn fork_category_inner(
    pool: &PgPool,
    user_id: Uuid,
    source_id: Uuid,
    root: Category,
    req: ForkCategory,
    made_categories: &mut Vec<Uuid>,
    made_bookmarks: &mut Vec<Uuid>,
) -> Result<(CategoryView, Vec<BookmarkView>)> {
    let subtree: Vec<Category> = sqlx::query_as(
        r#"
        WITH RECURSIVE tree AS (
            SELECT * FROM categories WHERE id = $1 AND is_vault = FALSE AND deleted_at IS NULL
            UNION
            SELECT c.* FROM categories c
            JOIN tree ON c.parent_id = tree.id
            WHERE c.is_vault = FALSE AND c.deleted_at IS NULL
        )
        SELECT * FROM tree
        "#,
    )
    .bind(source_id)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    if subtree.is_empty() {
        return Err(Error::NotFound);
    }

    let new_root_name = req
        .name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| format!("{} (copy)", root.name));

    let mut id_map: HashMap<Uuid, Uuid> = HashMap::new();
    let mut remaining = subtree;
    let mut guard = 0;
    while !remaining.is_empty() {
        guard += 1;
        if guard > 10_000 {
            return Err(Error::msg("category fork tree too deep or cyclic"));
        }
        let mut next = Vec::new();
        let mut progressed = false;
        for cat in remaining {
            let new_parent = if cat.id == source_id {
                None
            } else {
                match cat.parent_id.and_then(|pid| id_map.get(&pid).copied()) {
                    Some(mapped) => Some(mapped),
                    None => {
                        next.push(cat);
                        continue;
                    }
                }
            };
            let name = if cat.id == source_id {
                new_root_name.clone()
            } else {
                cat.name.clone()
            };
            let created = create_category(
                pool,
                user_id,
                CreateCategory {
                    name,
                    parent_id: new_parent,
                    is_hidden: cat.is_hidden,
                    vault_id: None,
                    icon: cat.icon.clone(),
                    team_id: None,
                },
            )
            .await?;
            made_categories.push(created.id);
            id_map.insert(cat.id, created.id);
            progressed = true;
        }
        if !progressed {
            return Err(Error::msg("category fork could not resolve parent order"));
        }
        remaining = next;
    }

    let old_ids: Vec<Uuid> = id_map.keys().copied().collect();
    let mut bookmark_ids: HashSet<Uuid> = sqlx::query_scalar(
        r#"
        SELECT DISTINCT bc.bookmark_id FROM bookmark_categories bc
        JOIN bookmarks b ON b.id = bc.bookmark_id
        WHERE bc.category_id = ANY($1) AND b.deleted_at IS NULL
        "#,
    )
    .bind(&old_ids)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?
    .into_iter()
    .collect();

    let legacy_ids: Vec<Uuid> = sqlx::query_scalar(
        r#"
        SELECT id FROM bookmarks
        WHERE is_vault = FALSE AND category_id = ANY($1) AND deleted_at IS NULL
        "#,
    )
    .bind(&old_ids)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    bookmark_ids.extend(legacy_ids);

    let mut copied = Vec::new();
    for bid in bookmark_ids {
        if !bookmark_can_read(pool, user_id, bid).await? {
            continue;
        }
        let raw = match get_bookmark_raw(pool, user_id, bid).await {
            Ok(b) => b,
            Err(_) => continue,
        };
        if raw.is_vault || raw.deleted_at.is_some() {
            continue;
        }
        let Some(view) = bookmark_to_view(pool, raw, &VaultKeyring::default(), user_id).await?
        else {
            continue;
        };
        let mut mapped_cats: Vec<Uuid> = view
            .categories
            .iter()
            .filter_map(|c| id_map.get(&c.id).copied())
            .collect();
        if mapped_cats.is_empty() {
            if let Some(new_root) = id_map.get(&source_id) {
                mapped_cats.push(*new_root);
            } else {
                continue;
            }
        }
        let created = create_bookmark(
            pool,
            user_id,
            CreateBookmark {
                url: view.url,
                title: Some(view.title),
                description: view.description,
                notes: view.notes,
                category_id: mapped_cats.first().copied(),
                category_ids: mapped_cats,
                tags: view.tags,
                ..Default::default()
            },
            &VaultKeyring::default(),
        )
        .await?;
        made_bookmarks.push(created.id);
        copied.push(created);
    }

    let new_root_id = *id_map
        .get(&source_id)
        .ok_or_else(|| Error::msg("fork root missing"))?;
    let view = get_category(pool, user_id, new_root_id).await?;
    Ok((view, copied))
}

/// Owner: current public-link state for a category.
pub async fn get_category_public_link(
    pool: &PgPool,
    owner_user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryPublicLinkView> {
    let cat = require_category_owner(pool, owner_user_id, category_id).await?;
    Ok(to_public_link_view(cat.public_slug.as_deref()))
}

/// Owner: enable public link (idempotent if already enabled).
pub async fn enable_category_public_link(
    pool: &PgPool,
    owner_user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryPublicLinkView> {
    let cat = require_category_owner(pool, owner_user_id, category_id).await?;
    if cat.team_id.is_some() {
        return Err(Error::BadRequest(
            "team-space folders cannot have a public link".into(),
        ));
    }
    if cat.deleted_at.is_some() {
        return Err(Error::NotFound);
    }
    if cat.is_vault {
        return Err(Error::BadRequest(
            "vault categories cannot have a public link".into(),
        ));
    }
    if let Some(slug) = cat.public_slug.as_deref().filter(|s| !s.is_empty()) {
        return Ok(to_public_link_view(Some(slug)));
    }

    // Retry once on rare slug collision.
    for _ in 0..2 {
        let slug = new_public_slug();
        let updated = sqlx::query_as::<_, Category>(
            r#"
            UPDATE categories
            SET public_slug = $1, updated_at = now()
            WHERE id = $2
              AND owner_user_id = $3
              AND is_vault = FALSE
              AND deleted_at IS NULL
              AND public_slug IS NULL
            RETURNING *
            "#,
        )
        .bind(&slug)
        .bind(category_id)
        .bind(owner_user_id)
        .fetch_optional(pool)
        .await
        .map_err(|e| {
            if e.to_string().contains("unique") || e.to_string().contains("duplicate") {
                Error::Conflict("public slug collision".into())
            } else {
                Error::msg(e.to_string())
            }
        })?;

        if let Some(row) = updated {
            return Ok(to_public_link_view(row.public_slug.as_deref()));
        }

        // Lost race: another request enabled first — return current.
        let again = get_category_by_id(pool, category_id).await?;
        if let Some(s) = again.public_slug.as_deref().filter(|s| !s.is_empty()) {
            return Ok(to_public_link_view(Some(s)));
        }
    }

    Err(Error::msg("failed to enable public link"))
}

/// Owner: rotate slug (invalidates old URL). No-op enable if disabled.
pub async fn rotate_category_public_link(
    pool: &PgPool,
    owner_user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryPublicLinkView> {
    let cat = require_category_owner(pool, owner_user_id, category_id).await?;
    if cat.deleted_at.is_some() {
        return Err(Error::NotFound);
    }
    if cat.is_vault {
        return Err(Error::BadRequest(
            "vault categories cannot have a public link".into(),
        ));
    }

    for _ in 0..2 {
        let slug = new_public_slug();
        let updated = sqlx::query_as::<_, Category>(
            r#"
            UPDATE categories
            SET public_slug = $1, updated_at = now()
            WHERE id = $2
              AND owner_user_id = $3
              AND is_vault = FALSE
              AND deleted_at IS NULL
            RETURNING *
            "#,
        )
        .bind(&slug)
        .bind(category_id)
        .bind(owner_user_id)
        .fetch_optional(pool)
        .await
        .map_err(|e| {
            if e.to_string().contains("unique") || e.to_string().contains("duplicate") {
                Error::Conflict("public slug collision".into())
            } else {
                Error::msg(e.to_string())
            }
        })?;

        if let Some(row) = updated {
            return Ok(to_public_link_view(row.public_slug.as_deref()));
        }
    }

    Err(Error::msg("failed to rotate public link"))
}

/// Owner: disable / revoke public link.
pub async fn disable_category_public_link(
    pool: &PgPool,
    owner_user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryPublicLinkView> {
    require_category_owner(pool, owner_user_id, category_id).await?;
    sqlx::query(
        r#"
        UPDATE categories
        SET public_slug = NULL, updated_at = now()
        WHERE id = $1 AND owner_user_id = $2
        "#,
    )
    .bind(category_id)
    .bind(owner_user_id)
    .execute(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    Ok(to_public_link_view(None))
}

/// Anonymous: resolve published list by slug (unlisted).
/// Bookmark fields that are safe to show to people the owner did not share with directly.
pub(super) async fn public_bookmark_view(
    pool: &PgPool,
    b: linkdean_core::Bookmark,
) -> Result<PublicBookmarkView> {
    let tags = tags_for_bookmark(pool, b.id).await?;
    Ok(public_view_with_tags(b, tags))
}

fn public_view_with_tags(b: linkdean_core::Bookmark, tags: Vec<String>) -> PublicBookmarkView {
    PublicBookmarkView {
        id: b.id,
        url: b.url,
        title: b.title,
        description: b.description,
        favicon_url: b.favicon_url,
        preview_image_url: b.preview_image_url,
        has_preview: b.has_preview,
        preview_url: None,
        tags,
    }
}

/// A bookmark is on a public list when it is directly in the list and is not vault,
/// private or trashed. Binds the list's category id as `$1`.
/// A public list shows at most this many bookmarks, newest first.
pub const PUBLIC_LIST_LIMIT: i64 = 500;

const PUBLIC_LIST_BOOKMARK_FILTER: &str = r#"
    b.is_vault = FALSE
    AND b.is_private = FALSE
    AND b.deleted_at IS NULL
    AND (
      b.category_id = $1
      OR EXISTS (
        SELECT 1 FROM bookmark_categories bc
        WHERE bc.bookmark_id = b.id AND bc.category_id = $1
      )
    )
"#;

/// The public list behind `slug`. A banned owner's lists go dark for the ban, and come back
/// on their own when it ends or is lifted.
async fn public_list_category(pool: &PgPool, slug: &str) -> Result<Category> {
    let slug = slug.trim();
    if slug.is_empty() || !slug.starts_with(PUBLIC_SLUG_PREFIX) {
        return Err(Error::NotFound);
    }
    sqlx::query_as::<_, Category>(
        r#"
        SELECT c.* FROM categories c
        WHERE c.public_slug = $1
          AND c.is_vault = FALSE
          AND c.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM user_bans ub
            WHERE ub.user_id = c.owner_user_id
              AND ub.lifted_at IS NULL
              AND (ub.ends_at IS NULL OR ub.ends_at > now())
          )
        "#,
    )
    .bind(slug)
    .fetch_optional(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?
    .ok_or(Error::NotFound)
}

/// Where an anonymous visitor of list `slug` loads a bookmark's stored images.
pub fn public_asset_url(slug: &str, bookmark_id: Uuid, asset: &str) -> String {
    format!("/api/public/lists/{slug}/bookmarks/{bookmark_id}/{asset}")
}

/// Point the bookmark's own `/api/bookmarks/{id}/…` images, which need a session, at the
/// public list's routes.
fn use_public_asset_urls(
    view: &mut PublicBookmarkView,
    slug: &str,
    updated_at: chrono::DateTime<chrono::Utc>,
) {
    let id = view.id;
    for (field, asset) in [
        (&mut view.favicon_url, "favicon"),
        (&mut view.preview_image_url, "og"),
    ] {
        if field.as_deref() == Some(format!("/api/bookmarks/{id}/{asset}").as_str()) {
            *field = Some(public_asset_url(slug, id, asset));
        }
    }
    view.preview_url = view.has_preview.then(|| {
        format!(
            "{}?v={}",
            public_asset_url(slug, id, "preview"),
            updated_at.timestamp_millis()
        )
    });
}

pub async fn get_public_list_by_slug(pool: &PgPool, slug: &str) -> Result<PublicListView> {
    let cat = public_list_category(pool, slug).await?;
    let slug = slug.trim();

    let owner_id = cat.owner_user_id.ok_or(Error::NotFound)?;
    let owner = find_user_by_id(pool, owner_id)
        .await?
        .ok_or(Error::NotFound)?;
    let owner_display_name = super::users::public_user_label(&owner, "Owner");

    let (total,): (i64,) = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT COUNT(*) FROM bookmarks b WHERE {PUBLIC_LIST_BOOKMARK_FILTER}"
    )))
    .bind(cat.id)
    .fetch_one(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    let rows = sqlx::query_as::<_, linkdean_core::Bookmark>(AssertSqlSafe(format!(
        "SELECT b.* FROM bookmarks b WHERE {PUBLIC_LIST_BOOKMARK_FILTER} \
         ORDER BY b.updated_at DESC, b.id LIMIT $2"
    )))
    .bind(cat.id)
    .bind(PUBLIC_LIST_LIMIT)
    .fetch_all(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    let ids: Vec<Uuid> = rows.iter().map(|b| b.id).collect();
    let mut tags = tags_for_bookmarks(pool, &ids).await?;
    let bookmarks = rows
        .into_iter()
        .map(|b| {
            let updated_at = b.updated_at;
            let tags = tags.remove(&b.id).unwrap_or_default();
            let mut view = public_view_with_tags(b, tags);
            use_public_asset_urls(&mut view, slug, updated_at);
            view
        })
        .collect();

    Ok(PublicListView {
        name: cat.name,
        icon: cat.icon,
        owner_display_name,
        bookmarks,
        total,
    })
}

/// The bookmark, when it is on public list `slug`, so its images may be served to anyone.
pub async fn get_public_list_bookmark(
    pool: &PgPool,
    slug: &str,
    bookmark_id: Uuid,
) -> Result<linkdean_core::Bookmark> {
    let cat = public_list_category(pool, slug).await?;
    sqlx::query_as::<_, linkdean_core::Bookmark>(AssertSqlSafe(format!(
        "SELECT b.* FROM bookmarks b WHERE b.id = $2 AND {PUBLIC_LIST_BOOKMARK_FILTER}"
    )))
    .bind(cat.id)
    .bind(bookmark_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?
    .ok_or(Error::NotFound)
}

/// Move a personal folder tree into a team space (organization then owns it).
pub async fn move_category_to_team(
    pool: &PgPool,
    user_id: Uuid,
    category_id: Uuid,
    req: linkdean_core::MoveToTeam,
) -> Result<CategoryView> {
    if !req.acknowledge_org_ownership {
        return Err(Error::BadRequest(
            "acknowledge_org_ownership must be true — the organization will own this content"
                .into(),
        ));
    }
    let cat = require_category_owner(pool, user_id, category_id).await?;
    if cat.team_id.is_some() {
        return Err(Error::BadRequest(
            "that folder is already in a team space".into(),
        ));
    }
    if cat.owner_user_id != Some(user_id) {
        return Err(Error::Forbidden);
    }
    if cat.is_vault || cat.vault_id.is_some() {
        return Err(Error::BadRequest(
            "vault folders cannot move into a team space".into(),
        ));
    }
    super::organizations::require_team_writable(
        pool,
        user_id,
        req.team_id,
        linkdean_core::TeamRole::Editor,
    )
    .await?;

    let mut tx = pool.begin().await.map_err(|e| Error::msg(e.to_string()))?;

    // Whole subtree (including root).
    let subtree: Vec<Uuid> = sqlx::query_scalar(
        r#"
        WITH RECURSIVE tree AS (
            SELECT id FROM categories WHERE id = $1
            UNION ALL
            SELECT c.id FROM categories c JOIN tree ON c.parent_id = tree.id
        )
        SELECT id FROM tree
        "#,
    )
    .bind(category_id)
    .fetch_all(&mut *tx)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    sqlx::query(
        r#"
        UPDATE categories
        SET owner_user_id = NULL, team_id = $2, public_slug = NULL, updated_at = now()
        WHERE id = ANY($1)
        "#,
    )
    .bind(&subtree)
    .bind(req.team_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    sqlx::query(
        r#"
        UPDATE bookmarks
        SET owner_user_id = NULL, team_id = $2, updated_at = now()
        WHERE owner_user_id = $3
          AND (
            id IN (SELECT bookmark_id FROM bookmark_categories WHERE category_id = ANY($1))
            OR category_id = ANY($1)
          )
        "#,
    )
    .bind(&subtree)
    .bind(req.team_id)
    .bind(user_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    // Drop individual shares on the moved tree.
    sqlx::query("DELETE FROM category_shares WHERE category_id = ANY($1)")
        .bind(&subtree)
        .execute(&mut *tx)
        .await
        .map_err(|e| Error::msg(e.to_string()))?;

    let org_id = super::organizations::organization_id_for_team(pool, req.team_id).await?;
    // Use pool for org id already; audit inside tx:
    super::organizations::record_audit(
        &mut tx,
        org_id,
        Some(user_id),
        "content.moved_to_team",
        serde_json::json!({
            "kind": "category",
            "category_id": category_id,
            "team_id": req.team_id,
            "subtree": subtree,
        }),
    )
    .await?;

    tx.commit().await.map_err(|e| Error::msg(e.to_string()))?;
    get_category(pool, user_id, category_id).await
}

/// Copy a team-space folder tree into the caller's personal library (never a move).
pub async fn copy_category_to_personal(
    pool: &PgPool,
    user_id: Uuid,
    category_id: Uuid,
) -> Result<CategoryView> {
    let cat = get_category_by_id(pool, category_id).await?;
    let Some(team_id) = cat.team_id else {
        return Err(Error::BadRequest(
            "only team-space folders can be copied to personal".into(),
        ));
    };
    super::organizations::require_team_role(
        pool,
        user_id,
        team_id,
        linkdean_core::TeamRole::Viewer,
    )
    .await?;
    let (forked, _) = fork_category(
        pool,
        user_id,
        category_id,
        linkdean_core::ForkCategory { name: None },
    )
    .await?;
    let org_id = super::organizations::organization_id_for_team(pool, team_id).await?;
    super::organizations::append_organization_audit(
        pool,
        org_id,
        Some(user_id),
        "content.copied_to_personal",
        serde_json::json!({
            "kind": "category",
            "source_category_id": category_id,
            "personal_category_id": forked.id,
            "team_id": team_id,
        }),
    )
    .await?;
    Ok(forked)
}

#[cfg(test)]
mod category_icon_tests {
    use super::normalize_category_icon;
    use linkdean_core::Error;

    #[test]
    fn accepts_expanded_picker_keys_and_clears_empty() {
        assert_eq!(
            normalize_category_icon(Some("server".into())).unwrap(),
            Some("server".into())
        );
        assert_eq!(
            normalize_category_icon(Some("Star".into())).unwrap(),
            Some("star".into())
        );
        assert_eq!(normalize_category_icon(None).unwrap(), None);
        assert_eq!(normalize_category_icon(Some("  ".into())).unwrap(), None);
    }

    #[test]
    fn rejects_unknown_keys_instead_of_silently_clearing() {
        let err = normalize_category_icon(Some("not-a-real-icon".into())).unwrap_err();
        assert!(matches!(err, Error::BadRequest(_)));
    }

    #[test]
    fn allowlist_covers_every_web_picker_key() {
        let src = include_str!("../../../../apps/web/src/lib/categories/categoryIcons.ts");
        let mut missing = Vec::new();
        for line in src.lines() {
            let t = line.trim();
            let Some(rest) = t.strip_prefix("key: '") else {
                continue;
            };
            let Some(end) = rest.find('\'') else {
                continue;
            };
            let key = &rest[..end];
            if normalize_category_icon(Some(key.to_string()))
                .unwrap()
                .as_deref()
                != Some(key)
            {
                missing.push(key.to_string());
            }
        }
        assert!(
            missing.is_empty(),
            "web picker keys missing from server allowlist: {missing:?}"
        );
    }
}
