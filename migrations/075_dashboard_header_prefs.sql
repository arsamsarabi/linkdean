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
