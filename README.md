<p align="center">
  <img src="docs/media/the-link-dean.png" alt="The Link Dean, Linkdean mascot" width="280" />
</p>

<h1 align="center">Linkdean</h1>

<p align="center">
  <strong>Self-hostable bookmark manager.</strong><br />
  Nested folders, vault, search, import/export, optional OIDC, and same-instance sharing.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-PolyForm%20NC-8458B3?style=flat-square" alt="PolyForm Noncommercial License" /></a>
  <a href="https://www.rust-lang.org/"><img src="https://img.shields.io/badge/backend-Rust%20%2B%20axum-dea584?style=flat-square&logo=rust&logoColor=white" alt="Rust" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" /></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/db-Postgres-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="Postgres" /></a>
  <a href="https://www.meilisearch.com/"><img src="https://img.shields.io/badge/search-Meilisearch-FF5CAA?style=flat-square" alt="Meilisearch" /></a>
  <a href="deploy/docker/docker-compose.yml"><img src="https://img.shields.io/badge/deploy-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
  <a href="https://github.com/arsamsarabi/linkdean/pkgs/container/linkdean"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fghcr-badge.elias.eu.org%2Fapi%2Farsamsarabi%2Flinkdean%2Flinkdean&query=downloadCount&label=GHCR%20pulls&style=flat-square&logo=docker&logoColor=white&color=2496ED" alt="GHCR pulls" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/arsamsarabi/linkdean"><img src="https://api.scorecard.dev/projects/github.com/arsamsarabi/linkdean/badge" alt="OpenSSF Scorecard" /></a>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#configuration">Config</a> ·
  <a href="#development">Dev</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#docs">Docs</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <a href="docs/media/linkdean-promo.mp4"><img src="docs/media/linkdean-promo-preview.webp" alt="Linkdean in 28 seconds: the library, search, filing Unsorted bookmarks, Explorer, shared folders, vaults, and light and dark themes" width="900" /></a>
  <br />
  <sub>▶ <a href="docs/media/linkdean-promo.mp4">Watch the video</a> · Try it free during the public beta at <a href="https://linkdean.app">linkdean.app</a> · <a href="https://docs.linkdean.app/docs/getting-started">Getting started</a></sub>
</p>

<details>
<summary><strong>AI-assisted development</strong></summary>

<br />

Development used AI tooling under staff-engineer supervision (~20 years experience, 13 commercial). Architecture, logic, CI/CD, tests, and coverage were reviewed by the maintainer. AI accelerated implementation; technical decisions and review remained human-owned.

</details>

---

## Overview

Linkdean is a small, self-hosted bookmarks server: Postgres, optional Meilisearch, Docker Compose, env-based secrets, no proprietary control plane.

- **Data locality:** Postgres and optional Meilisearch on the operator's infrastructure
- **Organization:** nested categories, tags, hidden folders, grid and explorer views
- **Vault:** passphrase-protected categories (Argon2id + AES-GCM)
- **Import / export:** Netscape HTML, Pocket CSV, Raindrop CSV, Linkdean JSON
- **Auth:** local accounts and optional OIDC
- **Sharing:** invite same-instance users to a folder (read-only or read-write)

---

## Features

| Area | Capability |
| --- | --- |
| **Library** | Nested categories, tags, grid + explorer, bulk edit, flags, trash |
| **Dashboards** | Multi-board glance home; shareable layouts |
| **Search** | Meilisearch full-text for non-vault bookmarks |
| **Vault** | Passphrase-protected categories; plaintext never indexed |
| **Sharing** | Same-instance folder / dashboard ACL; invite and notification emails; likes, comments, ratings |
| **Auth** | Local password, password reset, email verification, optional OIDC with account linking, admin accounts, API keys |
| **Import / export** | Netscape, JSON, Pocket, Raindrop |
| **Ops** | Compose healthchecks, ready probe, backup recipe, admin reindex, optional SMTP email |

Full list: [docs/product/features.md](docs/product/features.md).

---

## Quick start

### Released image (recommended)

Run a published image from the GitHub Container Registry with a Compose file you write yourself, no checkout or build needed. [docs/self-hosting/quick-start.md](docs/self-hosting/quick-start.md) has the Compose file and optional Chrome screenshots; [docs/self-hosting/environment.md](docs/self-hosting/environment.md) lists every environment variable.

### Build from source with Docker Compose

```bash
git clone https://github.com/arsamsarabi/linkdean.git
cd linkdean
printf 'POSTGRES_PASSWORD=%s\nMEILI_MASTER_KEY=%s\nSESSION_SECRET=%s\n' \
  "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > deploy/docker/.env

docker compose --env-file deploy/docker/.env -f deploy/docker/docker-compose.yml up -d --build
```

Open **http://localhost:8080**. The first registered user becomes admin. On a server others can reach before you, set `BOOTSTRAP_TOKEN` so only you can create that account.

Production Compose refuses to start without `POSTGRES_PASSWORD`, `MEILI_MASTER_KEY` and `SESSION_SECRET`, and the API refuses the default values published in this repo. Behind a reverse proxy, also set `TRUST_FORWARDED_FOR=true`. Required secrets, proxy setup, limits and upgrade steps: [docs/self-hosting/operations.md](docs/self-hosting/operations.md#production-deployment).

Probes: [`/api/health`](http://localhost:8080/api/health) (liveness) · [`/api/ready`](http://localhost:8080/api/ready) (Postgres + Meili). Backup recipe in [docs/self-hosting/operations.md](docs/self-hosting/operations.md).

### Stack services

| Service | Role | Default port |
| --- | --- | --- |
| `api` | Linkdean API + static SPA | `8080` |
| `db` | Postgres 16 | Internal only (dev: host `5433`) |
| `meilisearch` | Search index | Internal only (dev: `7700`) |
| `chrome` | Optional CDP for page previews. Sandboxed, non-root, off the data network | Internal only (dev: `127.0.0.1:9222`) |
| `mailpit` | Dev only: catches outgoing email | Dev: `127.0.0.1:8025` |

See [docs/self-hosting/operations.md](docs/self-hosting/operations.md).

---

## Configuration

Runtime configuration is environment variables only. The full reference, with defaults and required ones marked, is in [docs/self-hosting/quick-start.md](docs/self-hosting/environment.md); local development uses [`.env.example`](.env.example).

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string |
| `SESSION_SECRET` | yes | Long random secret. Published defaults are refused |
| `POSTGRES_PASSWORD` | Compose | Database password, used by the `db` and `api` services. The `linkdean:linkdean` login is refused |
| `ALLOW_DEFAULT_SECRETS` | | Development only. Without it, the API refuses to start on a well-known secret. Never set in production |
| `APP_URL` | yes | Public base URL (e.g. `http://localhost:8080`) |
| `BIND` | | Listen address (default `0.0.0.0:8080`) |
| `MEILI_URL` / `MEILI_MASTER_KEY` | Compose (key) | Meilisearch endpoint + key. Published default key is refused |
| `STATIC_DIR` | | Built SPA directory (Compose sets this) |
| `AVATAR_DIR` / `PREVIEW_DIR` | | Avatar uploads; screenshots + favicon/OG cache |
| `SESSION_DAYS` | | Session lifetime (default `30`) |
| `CORS_ORIGINS` | | Comma-separated origins; default = `APP_URL` |
| `TRUST_FORWARDED_FOR` | Behind a proxy | Set `true` behind a reverse proxy, else all clients share one address for login limits. Leave unset when the API is reachable directly |
| `HSTS_MAX_AGE` | | Seconds for `Strict-Transport-Security`. Unset on plain HTTP |
| `BROWSER_WS_URL` | | Chrome CDP URL for screenshots |
| `BROWSER_PROXY_BIND` | With Chrome | Where the API serves the egress proxy Chrome must use (`0.0.0.0:3128`). Chrome's network has no other route out |
| `BOOTSTRAP_TOKEN` | | When set, the first account (the admin) must enter it on the setup page, and that account must use a password, not OIDC. Unset, whoever registers first becomes admin. Ignored once any account exists |
| `SMTP_HOST` | | Mail server. Mail is on when this and `MAIL_FROM` are set; unset, nothing is emailed. See [Email](docs/self-hosting/operations.md#email) |
| `SMTP_PORT` | | Default `587`, or `465` with `SMTP_TLS=tls` |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | | Set both or neither |
| `SMTP_TLS` | | `starttls` (default), `tls`, or `none` (local servers only) |
| `MAIL_FROM` | | Sender, e.g. `Linkdean <no-reply@example.com>` |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | | Optional Cloudflare Turnstile on password registration. Set both or neither |
| `REQUIRE_VERIFIED_EMAIL` | | When `true` and mail is on, unverified non-admins are gated even if the admin toggle is off |
| `BLOCK_DISPOSABLE_EMAILS` | | When `true`, registration and email-change refuse known throwaway domains |
| `METRICS_TOKEN` | | Turns on `GET /api/metrics`, which then needs `Authorization: Bearer <token>`. Unset, the route returns `404` |
| `OIDC_ISSUER` / `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` | | Optional OIDC. `OIDC_ISSUER` must match the issuer in the provider's discovery document exactly, trailing slash included. New identities get an account only while registration is open |

**OIDC callback:** `{APP_URL}/api/auth/oidc/callback`

---

## Development

### With live reload (recommended)

```bash
make dev
```

Same as `docker compose -f deploy/docker/docker-compose.dev.yml up --build`. Other helpers: `make down`, `make logs`, `make dev-d` (detached), `make db` (Postgres + Meili only).

Open **http://localhost:5173**. The dev stack uses well-known secrets and sets `ALLOW_DEFAULT_SECRETS=true`, so it needs no `.env`. Its ports bind to `127.0.0.1` only, so other machines on the network cannot reach them. Web changes appear through Vite hot reload, and the API rebuilds and restarts when `crates/` or `migrations/` change. The first run compiles the API, so it takes a few minutes. `docker-compose.dev.yml` shares its project name and data volumes with `docker-compose.yml`, so run one at a time.

### On the host

**Prerequisites:** Rust (edition 2021), Node 20+, `pnpm`, Docker (Postgres / Meili).

```bash
# Infra only
make db

cp .env.example .env   # keeps ALLOW_DEFAULT_SECRETS=true for the dev secrets
# Host → Compose Postgres is mapped to 5433:
# DATABASE_URL=postgres://linkdean:linkdean@127.0.0.1:5433/linkdean

# API (runs migrations on boot)
cargo run -p linkdean-api

# Web (Vite proxies /api → :8080)
cd apps/web && pnpm install && pnpm dev
```

Checks:

```bash
cargo test --workspace
cargo nextest run --workspace              # faster: parallel across test binaries, as CI runs it
cargo test -p linkdean-db --test authz   # needs DATABASE_URL
cd apps/web && pnpm lint:all && pnpm test
```

---

## Architecture

```text
Browser ──► Vite (dev) or static SPA
              │
              ▼ /api
         linkdean-api (axum)
              ├── Postgres
              ├── Meilisearch
              └── worker tasks (title / favicon / preview)
```

| Layer | Crate / app |
| --- | --- |
| HTTP | `crates/api` |
| Domain / crypto / import | `crates/core` |
| SQL + migrations | `crates/db` + `migrations/` |
| Search | `crates/search` |
| Email (templates + SMTP) | `crates/mail` |
| Enrichment | `crates/worker` |
| SPA | `apps/web` |

Full write-up: [docs/product/architecture.md](docs/product/architecture.md).

---

## Security notes

- Sessions are opaque tokens; mutating routes require auth
- Owner and share ACL filter every category / bookmark query; client-supplied owner ids are ignored
- Vault payloads encrypted at rest; vault content is **not** sent to Meilisearch
- Export never dumps vault bookmarks as plaintext
- Import files should be treated as untrusted input

Vulnerability reports: prefer a private report to the maintainers before a public issue.

---

## Docs

Published site: [docs.linkdean.app](https://docs.linkdean.app), built from the files below at each release.

| Doc | Contents |
| --- | --- |
| [Docs index](docs/README.md) | Map of the docs tree |
| [Quick start](docs/self-hosting/quick-start.md) | Released image and Compose |
| [Environment](docs/self-hosting/environment.md) | Environment variable reference |
| [Operations](docs/self-hosting/operations.md) | Secrets, proxy, limits, upgrades, backup, development |
| [Features](docs/product/features.md) | What the app can do today |
| [Fast capture](docs/guides/fast-capture.md) | Extension, bookmarklet, share, Shortcuts |
| [Architecture](docs/product/architecture.md) | Stack, domain model, auth, vault vs hidden |
| [Roadmap](docs/product/roadmap.md) | Planned milestones / backlog |

---

## Screenshots

From a demo library of public sites. Each image follows your GitHub theme, light or dark.

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/library-grid-dark.webp" />
        <img src="docs/media/screenshots/library-grid-light.webp" alt="Library: Grid view with page previews, folders, tags and pins" />
      </picture>
      <p><strong>Library</strong><br /><sub>Grid view with page previews, folders, tags and pins</sub></p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/explorer-folders-dark.webp" />
        <img src="docs/media/screenshots/explorer-folders-light.webp" alt="Explorer: Folder tiles with live counts, and folders shared with you" />
      </picture>
      <p><strong>Explorer</strong><br /><sub>Folder tiles with live counts, and folders shared with you</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/filing-dark.webp" />
        <img src="docs/media/screenshots/filing-light.webp" alt="File one by one: Folders and tags suggested from the same site" />
      </picture>
      <p><strong>File one by one</strong><br /><sub>Folders and tags suggested from the same site</sub></p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/search-results-dark.webp" />
        <img src="docs/media/screenshots/search-results-light.webp" alt="Search: Titles, addresses, notes and tags as you type" />
      </picture>
      <p><strong>Search</strong><br /><sub>Titles, addresses, notes and tags as you type</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/dashboard-dark.webp" />
        <img src="docs/media/screenshots/dashboard-light.webp" alt="Dashboard: Sections of the bookmarks you open most" />
      </picture>
      <p><strong>Dashboard</strong><br /><sub>Sections of the bookmarks you open most</sub></p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/vault-dark.webp" />
        <img src="docs/media/screenshots/vault-light.webp" alt="Vaults: Encrypted folders with their own passphrase" />
      </picture>
      <p><strong>Vaults</strong><br /><sub>Encrypted folders with their own passphrase</sub></p>
    </td>
  </tr>
</table>

More in the [Getting started](https://docs.linkdean.app/docs/getting-started) guide.

---

## Roadmap

**Where we are:** the public beta is live at [app.linkdean.app](https://app.linkdean.app), with docs at [docs.linkdean.app](https://docs.linkdean.app) and the browser extension on the [Chrome Web Store](https://chromewebstore.google.com/detail/ielbdodidimpcolkjhkjdaifpfibolhf) and [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/linkdean/). What comes next, in plain language: the [public roadmap](https://docs.linkdean.app/docs/roadmap). Bugs and ideas: [issues](https://github.com/arsamsarabi/linkdean/issues/new/choose) and [discussions](https://github.com/arsamsarabi/linkdean/discussions).

- Capabilities: [docs/product/features.md](docs/product/features.md)
- Plan: [docs/product/roadmap.md](docs/product/roadmap.md)

---

## Contributing

Pull requests should stay focused:

1. Follow crate / frontend playbooks (`crates/AGENTS.md`, `apps/web/AGENTS.md`)
2. Preserve authz and vault invariants; extend tests when changing access paths
3. Schema changes go through `migrations/` only
4. Prefer small, reviewable PRs

---

## Also by Arsam

Other self-hostable apps by the same author.

<table>
  <tr>
    <td width="460" valign="top">
      <a href="https://github.com/arsamsarabi/homa">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/arsamsarabi/homa/main/docs/media/screenshots/week-dark.webp" />
          <img src="https://raw.githubusercontent.com/arsamsarabi/homa/main/docs/media/screenshots/week-light.webp" alt="Homa week view" width="460" />
        </picture>
      </a>
      <h3><a href="https://github.com/arsamsarabi/homa"><img src="https://raw.githubusercontent.com/arsamsarabi/homa/main/apps/web/public/icon-192.png" alt="" width="32" height="32" align="absmiddle" /></a>&nbsp;<a href="https://github.com/arsamsarabi/homa">Homa</a></h3>
      <p>A self-hostable calendar that puts every calendar you use on one timeline. Two-way sync with CalDAV, Google and Microsoft, reminders, tasks, a Jalali second calendar, and English and Farsi.</p>
      <p><a href="https://homa.day">homa.day</a> · <a href="https://github.com/arsamsarabi/homa">GitHub</a></p>
    </td>
    <td width="460" valign="top">
      <a href="https://github.com/arsamsarabi/tanoor">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/arsamsarabi/tanoor/main/docs/media/screenshots/recipes-dark.webp" />
          <img src="https://raw.githubusercontent.com/arsamsarabi/tanoor/main/docs/media/screenshots/recipes-light.webp" alt="Tanoor recipe library" width="460" />
        </picture>
      </a>
      <h3><a href="https://github.com/arsamsarabi/tanoor"><img src="https://raw.githubusercontent.com/arsamsarabi/tanoor/main/apps/web/public/images/light/icons/bg/icon-192.png" alt="" width="32" height="32" align="absmiddle" /></a>&nbsp;<a href="https://github.com/arsamsarabi/tanoor">Tanoor</a></h3>
      <p>Early-stage self-hostable recipe book. Accounts and a personal library are in place; the UI is still rough while the product takes shape.</p>
      <p><a href="https://tanoor.app">tanoor.app</a> · <a href="https://github.com/arsamsarabi/tanoor">GitHub</a></p>
    </td>
  </tr>
</table>

---

## License

[PolyForm Noncommercial License 1.0.0](LICENSE) © Arsam Sarabi.

Non-commercial use, modification, and redistribution (including forks) are allowed under that license. Commercial use — including selling Linkdean or derivatives — requires a separate license: **arsamsarabi@me.com**.

Prior MIT-tagged releases remain MIT for those trees; current `main` is PolyForm Noncommercial.

<p align="center">
  <img src="docs/media/linkdean-symbol-color-256.png" alt="Linkdean symbol" width="64" />
  <br />
  <sub>Your corner of the internet, organised.</sub>
</p>
