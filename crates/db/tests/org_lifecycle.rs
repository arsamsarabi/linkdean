//! Org / team lifecycle (archive, soft-delete, audit). Requires Postgres (`DATABASE_URL`).

use linkdean_core::{
    CreateOrganization, CreateTeam, Error, ListOrganizationAuditQuery, OrganizationRole, PatchTeam,
};
use linkdean_db::{self as db};
use uuid::Uuid;

async fn pool_or_skip() -> Option<sqlx::PgPool> {
    let Ok(url) = std::env::var("DATABASE_URL") else {
        eprintln!("skipping org lifecycle tests: DATABASE_URL unset");
        return None;
    };
    let pool = db::connect(&url)
        .await
        .expect("connect postgres for org lifecycle tests");
    db::migrate(&pool)
        .await
        .expect("migrate for org lifecycle tests");
    Some(pool)
}

fn unique_email(prefix: &str) -> String {
    format!("{prefix}-{}@org-life.test", Uuid::new_v4())
}

async fn user(pool: &sqlx::PgPool, prefix: &str) -> linkdean_core::User {
    db::create_user(
        pool,
        &unique_email(prefix),
        Some("password-long-enough"),
        Some(prefix),
        None,
        None,
    )
    .await
    .expect("user")
}

#[tokio::test]
async fn archive_blocks_writes_and_restore_clears() {
    let Some(pool) = pool_or_skip().await else {
        return;
    };
    let owner = user(&pool, "arch-owner").await;
    let org = db::create_organization(
        &pool,
        &owner,
        CreateOrganization {
            name: "Archive Co".into(),
        },
    )
    .await
    .expect("org");
    let team = db::create_team(
        &pool,
        owner.id,
        org.id,
        CreateTeam {
            name: "Squad".into(),
            description: None,
            icon: None,
        },
    )
    .await
    .expect("team");

    let archived = db::archive_team(&pool, owner.id, org.id, team.id)
        .await
        .expect("archive");
    assert!(archived.archived_at.is_some());
    assert!(matches!(
        db::require_team_writable(&pool, owner.id, team.id, linkdean_core::TeamRole::Editor).await,
        Err(Error::BadRequest(_))
    ));

    let restored = db::restore_archived_team(&pool, owner.id, org.id, team.id)
        .await
        .expect("unarchive");
    assert!(restored.archived_at.is_none());
    db::require_team_writable(&pool, owner.id, team.id, linkdean_core::TeamRole::Editor)
        .await
        .expect("writable again");
}

#[tokio::test]
async fn soft_delete_team_hides_from_list_and_restores() {
    let Some(pool) = pool_or_skip().await else {
        return;
    };
    let owner = user(&pool, "del-owner").await;
    let member = user(&pool, "del-member").await;
    let org = db::create_organization(
        &pool,
        &owner,
        CreateOrganization {
            name: "Delete Co".into(),
        },
    )
    .await
    .expect("org");
    db::add_organization_member(&pool, org.id, member.id, OrganizationRole::Member)
        .await
        .expect("add member");
    let team = db::create_team(
        &pool,
        owner.id,
        org.id,
        CreateTeam {
            name: "Temp".into(),
            description: None,
            icon: None,
        },
    )
    .await
    .expect("team");

    let default = db::list_teams_for_member(&pool, owner.id, org.id)
        .await
        .expect("teams")
        .into_iter()
        .find(|t| t.is_default)
        .expect("default");
    assert!(matches!(
        db::soft_delete_team(&pool, owner.id, org.id, default.id).await,
        Err(Error::BadRequest(_))
    ));

    db::soft_delete_team(&pool, owner.id, org.id, team.id)
        .await
        .expect("soft delete");
    assert!(matches!(
        db::patch_team(
            &pool,
            owner.id,
            org.id,
            team.id,
            PatchTeam {
                name: "Still Gone".into(),
                description: None,
                icon: None,
            },
        )
        .await,
        Err(Error::NotFound)
    ));
    let listed = db::list_teams_for_member(&pool, owner.id, org.id)
        .await
        .expect("list");
    assert!(!listed.iter().any(|t| t.id == team.id));
    let listed_for_admin = db::list_teams_for_admin(&pool, owner.id, org.id, true)
        .await
        .expect("admin list including deleted");
    let deleted = listed_for_admin
        .iter()
        .find(|listed_team| listed_team.id == team.id)
        .expect("soft-deleted team");
    assert!(deleted.deleted_at.is_some());
    assert!(!db::list_teams_for_admin(&pool, owner.id, org.id, false)
        .await
        .expect("admin list excluding deleted")
        .iter()
        .any(|listed_team| listed_team.id == team.id));
    assert!(matches!(
        db::list_teams_for_admin(&pool, member.id, org.id, true).await,
        Err(Error::Forbidden)
    ));

    let restored = db::restore_deleted_team(&pool, owner.id, org.id, team.id)
        .await
        .expect("restore");
    assert!(restored.deleted_at.is_none());
    assert!(db::list_teams_for_member(&pool, owner.id, org.id)
        .await
        .expect("list2")
        .iter()
        .any(|t| t.id == team.id));
}

#[tokio::test]
async fn move_to_default_rehomes_live_team_bookmarks() {
    let Some(pool) = pool_or_skip().await else {
        return;
    };
    let owner = user(&pool, "move-owner").await;
    let org = db::create_organization(
        &pool,
        &owner,
        CreateOrganization {
            name: "Move Co".into(),
        },
    )
    .await
    .expect("org");
    let team = db::create_team(
        &pool,
        owner.id,
        org.id,
        CreateTeam {
            name: "Source".into(),
            description: None,
            icon: None,
        },
    )
    .await
    .expect("team");
    let default_team_id = db::list_teams_for_member(&pool, owner.id, org.id)
        .await
        .expect("teams")
        .into_iter()
        .find(|candidate| candidate.is_default)
        .expect("default team")
        .id;
    let bookmark_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO bookmarks (owner_user_id, team_id, url, title)
        VALUES (NULL, $1, 'https://example.com/team', 'Team bookmark')
        RETURNING id
        "#,
    )
    .bind(team.id)
    .fetch_one(&pool)
    .await
    .expect("team bookmark");

    db::delete_team_with_disposition(
        &pool,
        owner.id,
        org.id,
        team.id,
        db::TeamDeleteDisposition::MoveToDefault,
    )
    .await
    .expect("move content and delete team");

    let (bookmark_team_id, bookmark_deleted_at): (Uuid, Option<chrono::DateTime<chrono::Utc>>) =
        sqlx::query_as("SELECT team_id, deleted_at FROM bookmarks WHERE id = $1")
            .bind(bookmark_id)
            .fetch_one(&pool)
            .await
            .expect("moved bookmark");
    assert_eq!(bookmark_team_id, default_team_id);
    assert!(bookmark_deleted_at.is_none());

    let source_deleted_at: Option<chrono::DateTime<chrono::Utc>> =
        sqlx::query_scalar("SELECT deleted_at FROM teams WHERE id = $1")
            .bind(team.id)
            .fetch_one(&pool)
            .await
            .expect("source team");
    assert!(source_deleted_at.is_some());
}

#[tokio::test]
async fn org_soft_delete_grace_and_audit() {
    let Some(pool) = pool_or_skip().await else {
        return;
    };
    let owner = user(&pool, "org-del-owner").await;
    let member = user(&pool, "org-del-member").await;
    let org = db::create_organization(
        &pool,
        &owner,
        CreateOrganization {
            name: "Grace Org".into(),
        },
    )
    .await
    .expect("org");
    db::add_organization_member(&pool, org.id, member.id, OrganizationRole::Member)
        .await
        .expect("add member");

    assert!(matches!(
        db::soft_delete_organization(&pool, owner.id, org.id, "Wrong").await,
        Err(Error::BadRequest(_))
    ));
    assert!(matches!(
        db::soft_delete_organization(&pool, member.id, org.id, "Grace Org").await,
        Err(Error::Forbidden)
    ));

    db::soft_delete_organization(&pool, owner.id, org.id, "Grace Org")
        .await
        .expect("delete");

    let owner_list = db::list_organizations_for_user(&pool, owner.id)
        .await
        .expect("owner list");
    assert!(owner_list
        .iter()
        .any(|o| o.id == org.id && o.deleted_at.is_some()));
    assert!(db::list_organizations_for_user(&pool, member.id)
        .await
        .expect("member list")
        .iter()
        .all(|o| o.id != org.id));

    db::restore_organization(&pool, owner.id, org.id)
        .await
        .expect("restore");
    assert!(db::list_organizations_for_user(&pool, member.id)
        .await
        .expect("member after")
        .iter()
        .any(|o| o.id == org.id && o.deleted_at.is_none()));

    let audit = db::list_organization_audit_events(
        &pool,
        owner.id,
        org.id,
        &ListOrganizationAuditQuery {
            action: Some("organization.deleted".into()),
            limit: Some(10),
            ..Default::default()
        },
    )
    .await
    .expect("audit");
    assert!(!audit.is_empty());
}
