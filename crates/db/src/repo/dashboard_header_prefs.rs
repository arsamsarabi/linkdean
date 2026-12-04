use linkdean_core::{Error, Result};
use sqlx::PgPool;
use uuid::Uuid;

pub const HEADER_MODE_COMFORTABLE: &str = "comfortable";
pub const HEADER_MODE_COMPACT: &str = "compact";

/// Viewer's header mode for a dashboard; missing row means Comfortable.
pub async fn get_header_mode(pool: &PgPool, user_id: Uuid, dashboard_id: Uuid) -> Result<String> {
    let mode: Option<String> = sqlx::query_scalar(
        r#"
        SELECT mode
        FROM dashboard_header_prefs
        WHERE user_id = $1 AND dashboard_id = $2
        "#,
    )
    .bind(user_id)
    .bind(dashboard_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    Ok(mode.unwrap_or_else(|| HEADER_MODE_COMFORTABLE.to_string()))
}

/// Upsert the viewer's header mode. `mode` must be comfortable or compact.
pub async fn upsert_header_mode(
    pool: &PgPool,
    user_id: Uuid,
    dashboard_id: Uuid,
    mode: &str,
) -> Result<String> {
    if mode != HEADER_MODE_COMFORTABLE && mode != HEADER_MODE_COMPACT {
        return Err(Error::msg("header mode must be comfortable or compact"));
    }

    let saved: String = sqlx::query_scalar(
        r#"
        INSERT INTO dashboard_header_prefs (user_id, dashboard_id, mode, updated_at)
        VALUES ($1, $2, $3, now())
        ON CONFLICT (user_id, dashboard_id)
        DO UPDATE SET mode = EXCLUDED.mode, updated_at = now()
        RETURNING mode
        "#,
    )
    .bind(user_id)
    .bind(dashboard_id)
    .bind(mode)
    .fetch_one(pool)
    .await
    .map_err(|e| Error::msg(e.to_string()))?;

    Ok(saved)
}
