# Dashboard header mode

**Status:** Shipped with the V1 QA visual wave.

## Intent

Recover vertical space above dashboard sections without dropping useful glance counts. Each viewer picks density per dashboard.

## Modes

| Mode | At rest | On scroll | Default |
| --- | --- | --- | --- |
| Comfortable | Date, greeting, title/actions, one-line stats, filter | Title/actions + filter | Yes |
| Compact | Title/actions + filter | Stays Compact | Opt-in |

Stored in `dashboard_header_prefs` (`user_id`, `dashboard_id`, `mode`). Missing row = Comfortable. `PUT /dashboards/{id}/header-mode` for readers of that board.
