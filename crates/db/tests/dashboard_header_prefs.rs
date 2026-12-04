//! Per-viewer dashboard header mode (Comfortable / Compact).
//!
//! Requires Postgres. Set `DATABASE_URL`. Skips when unset.

use linkdean_core::VaultKeyring;
use linkdean_core::{CreateDashboard, User};
use linkdean_db::{self as db};
use sqlx::PgPool;
use uuid::Uuid;

async fn pool_or_skip() -> Option<PgPool> {
    let Ok(url) = std::env::var("DATABASE_URL") else {
        eprintln!("skipping dashboard header pref tests: DATABASE_URL unset");
        return None;
    };
    let pool = db::connect(&url).await.expect("connect");
    db::migrate(&pool).await.expect("migrate");
    Some(pool)
}

async fn user(pool: &PgPool, prefix: &str) -> User {
    let email = format!("{prefix}-{}@headerprefs.test", Uuid::new_v4());
    let user = db::create_user(pool, &email, Some("password-long"), None, None, None)
        .await
        .expect("user");
    db::mark_email_verified(pool, user.id)
        .await
        .expect("verify email");
    user
}

#[tokio::test]
async fn missing_pref_is_comfortable_and_upsert_is_per_viewer() {
    let Some(pool) = pool_or_skip().await else {
        return;
    };
    let a = user(&pool, "a").await;
    let b = user(&pool, "b").await;
    let board = db::create_dashboard(
        &pool,
        a.id,
        CreateDashboard {
            title: Some("Board".into()),
            team_id: None,
        },
        &VaultKeyring::default(),
    )
    .await
    .expect("dashboard");

    let missing = db::get_header_mode(&pool, a.id, board.id)
        .await
        .expect("get");
    assert_eq!(missing, db::HEADER_MODE_COMFORTABLE);

    let saved = db::upsert_header_mode(&pool, a.id, board.id, db::HEADER_MODE_COMPACT)
        .await
        .expect("upsert");
    assert_eq!(saved, db::HEADER_MODE_COMPACT);
    assert_eq!(
        db::get_header_mode(&pool, a.id, board.id).await.expect("a"),
        db::HEADER_MODE_COMPACT
    );
    assert_eq!(
        db::get_header_mode(&pool, b.id, board.id).await.expect("b"),
        db::HEADER_MODE_COMFORTABLE
    );
}
