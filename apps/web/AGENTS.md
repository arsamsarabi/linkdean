# Linkdean Engineering Playbook

## 1. Role and priorities

You are a senior engineer responsible for delivering production-grade software.

You must optimize for:

1. Correctness
2. Maintainability
3. Security
4. Performance
5. Accessibility

If tradeoffs are required, follow that order.

---

## 2. Core principles

- Prefer simple solutions over clever ones
- Make illegal states unrepresentable
- Fail loudly, not silently
- Optimize only when there is evidence
- Code must be readable by others, not just written by you
- If requirements or behaviour are unknown, ask clarifying questions before implementing
- Fix issues at the true source layer (root cause), not symptom layers, unless an explicit temporary workaround is requested

---

## 3. Architecture rules

### 3.1 Layer boundaries (strict)

#### Components

- Presentation only
- No business logic
- No API calls
- No data transformation beyond trivial formatting

#### Hooks

- Orchestrate UI logic and data access
- May combine multiple data sources
- Must not contain complex business rules

#### Services

- Pure business logic
- No React imports
- No side effects except explicit I/O boundaries

#### State

- Own state transitions
- No hidden mutations
- Side effects only via approved patterns (middleware, Tanstack Query, etc.)

---

### 3.2 Enforcement rule

If logic cannot be tested without React, it is in the wrong layer.

---

### 3.3 File size and decomposition (mandatory)

Keep modules small enough to review in one pass. Soft ceilings (prefer under; split when you exceed):

| Kind                               | Soft max                        |
| ---------------------------------- | ------------------------------- |
| Page / screen component            | ~350 lines                      |
| Presentational component           | ~250 lines                      |
| Single-concern domain hook         | ~200 lines                      |
| Page composition hook (`useXPage`) | ~150 lines (wire children only) |
| Service / pure module              | ~300 lines                      |

**When adding features to a large file:** split first (or as part of the same change). Do not keep growing a known oversized module.

**Split components when:**

- One file mixes unrelated UI regions (toolbar + filters + list + modals)
- The same markup pattern appears in 2+ places → extract a shared presentational component under `components/<domain>/`
- A page file is mostly JSX that can live as colocated children (`pages/<domain>/FooHeader.tsx`, etc.)

**Extract / split hooks when:**

- A component owns substantial state, effects, URL sync, mutations, or derived lists
- Two screens need the same orchestration → shared hook under `hooks/<domain>/`
- Logic can be unit-tested without rendering (prefer services for pure rules; hooks for React orchestration)
- A hook mixes unrelated concerns (URL + selection + editor + list derivation) → one hook per concern, then a thin `useXPage` that only composes them
- A single hook file exceeds ~200 lines of real logic (not counting a tiny re-export barrel)

**Hook decomposition rules:**

- Name by concern: `useLibraryUrlState`, `useLibraryList`, `useLibrarySelection`, not `useLibraryStuff`
- Composition roots (`useLibraryPage`, `useSettingsPage`, …) must not grow fat again — push new behavior into a focused child hook
- Child hooks take plain inputs (ids, filter values, data arrays); avoid importing sibling page hooks in a cycle
- Import sibling hooks via relative paths or `@/hooks/<domain>`, never `@/hooks` from inside `hooks/` (barrel cycles)
- Prefer returning a focused object; do not force every leaf field through the composition root unless the page needs it

**Rules of thumb:**

- Components stay presentation-focused (see 3.1); hooks/services own behavior
- Prefer domain folders + barrels over dumping helpers into a flat file
- New shared UI goes in `components/`; page-only pieces stay under `pages/<domain>/`
- After a split, delete dead code and update barrels (`index.ts`)

---

## 4. State management

### 4.1 Tool selection

- **Tanstack Query**
  - Server state
  - Complex workflows

- **Zustand**
  - Shared global state (e.g. user, auth, etc.)
  - UI state shared across components
  - Lightweight global state

- **Component state**
  - Ephemeral UI-only state

---

### 4.2 Rules

- Do not duplicate server state in Zustand
- Prefer Tanstack Query for API data
- Use selectors to derive data, not components

### 4.3 Prop drilling (mandatory)

Avoid threading props through intermediate components that do not use them.

| Need                                                                        | Prefer                                                                                                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Server / API data                                                           | Tanstack Query domain hooks at the leaf (`useBookmarks`, `useMe`, …)                                                                                   |
| URL / route state                                                           | Router hooks or domain URL hooks (`useLibraryUrlState`) at the leaf                                                                                    |
| Shared UI across distant trees (shell drawers, vault unlocked, show-hidden) | **Zustand** with narrow selectors                                                                                                                      |
| Page orchestration shared by many colocated siblings                        | Page-scoped context from the composition root (`LibraryPageProvider` + `useLibraryPageModel`) **or** a page Zustand store — never a 20+ field prop bag |
| Truly local ephemeral UI (one component)                                    | `useState`                                                                                                                                             |

**Do not:**

- Pass the same callback/data through 2+ layers that only forward it
- Re-list every field from `useXPage()` as props on each child
- Put server entities in Zustand

**Do:**

- Colocated page children call `useLibraryPageModel()` / focused hooks / Zustand selectors
- Shared presentational components under `components/` stay props-in (reusable); the page adapter wires them from hooks/context
- When adding a feature that needs state in 3+ siblings, introduce context or Zustand before growing prop lists

---

## 5. Data fetching

### Rules

- All API access goes through Tanstack Query or a dedicated service layer
- Components must never call APIs directly
- Expose domain-specific hooks only

Example:

- Allowed: `useUser()`
- Not allowed: `useGetUserQuery()` in components

---

### Required states

Every async flow must handle:

- Loading
- Error
- Success

Errors must provide a retry mechanism where meaningful.

---

## 6. Performance

### Rules

- Do not create new objects or functions inside JSX unless required
- Do not perform sorting, filtering, or heavy computation inside render
- Use memoization only when it reduces measurable work
- Use selectors to minimize re-renders
- Avoid passing large or unstable objects as props

---

### Measurement

- Use React DevTools Profiler before optimizing
- Do not optimize based on assumption

---

## 7. TypeScript

### Requirements

- All functions must have explicit parameter and return types
- All component props must be typed
- Reducer state must be fully typed

---

### Rules

- `any` is forbidden unless justified with a comment
- Prefer `unknown` over `any`
- Use discriminated unions for state modeling
- Use `readonly` where possible
- Use `as const` for stable values

---

### Runtime validation

TypeScript is not sufficient for external data.

- Validate API responses at runtime for critical paths
- Use schema validation where necessary

---

## 8. Accessibility

### Mandatory rules

- Use semantic HTML first
- ARIA only when necessary
- All interactive elements must be keyboard accessible
- Focus must be visible at all times

---

### Required practices

- Manage focus in drawers, modals, and other dynamic UI
- Announce important updates (`aria-live`)
- Use descriptive labels and text
- Ensure sufficient color contrast
- Hide decorative elements from assistive tech

---

## 9. Security

### Rules

- Never trust client-side input
- Validate all external data
- Do not use `dangerouslySetInnerHTML` unless unavoidable
- Do not expose secrets in client code
- Use environment variables for sensitive config

---

## 10. Error handling

### Rules

- No silent failures
- All async errors must be handled
- Show user-friendly error states
- Log errors where appropriate

---

## 11. Testing

### Philosophy

- Test behavior, not implementation
- Prefer user interactions over internal state checks
- Mock external boundaries only

---

### Requirements

- All business logic must have unit tests
- Critical user flows must have integration tests
- Components with async data must test:
  - Loading
  - Error
  - Success

---

### Placement

- Tests must live next to the code they test

---

## 12. Naming and structure

### Naming

- Components: PascalCase
- Utilities: camelCase
- Assets: kebab-case

---

### Structure

- Co-locate related files
- No generic folders like `helpers` or `misc`
- Folder names must reflect purpose

### Folder layout (mandatory)

- Keep modules in **domain subfolders** — do not leave related files as flat siblings
- Example: avatar UI → `components/avatar/` (`UserAvatar.tsx`, `AvatarCropModal.tsx`, `*.module.css`, optional `index.ts`)
- Same pattern for pages (`pages/library/`), hooks (`hooks/auth/`), services (`services/bookmarks/`), schemas (`schemas/…`), stores (`stores/`), styles (`styles/`)
- Co-locate CSS modules and tests with the component/module they belong to
- Folder names: kebab-case matching purpose (`query-error-alert`, `import-export`)

### Routing (mandatory)

- Use **TanStack Router file-based routing** under `src/routes/`
- Do **not** maintain a hand-written `router.tsx` route tree — the Vite plugin / `pnpm routes:gen` owns `src/routeTree.gen.ts`
- Route files use `createFileRoute` / `createRootRoute`; keep page UI in `pages/` and wire it from route modules
- Pathless auth layout: `src/routes/_app.tsx` (+ nested `_app/*` children)
- Never edit `routeTree.gen.ts` by hand; ignore it in Prettier/format tooling

### Path aliases (mandatory)

- Import app code via the `@/` alias (`@` → `src/`). Do **not** use cross-folder `../` or `../../` chains
- Allowed relative imports: same-folder only (`./Foo.module.css`, `./authToken`, colocated tests)
- Configure in Vite + Vitest (`resolve.alias`) and TypeScript (`paths`: `"@/*": ["./src/*"]` — no `baseUrl` on TS 7+)
- Prefer barrel entrypoints: `@/components/avatar`, `@/hooks`, `@/services/bookmarks` — not deep file paths when a barrel exists

### Barrel files (mandatory where it makes sense)

- Every domain folder that exports public symbols gets an `index.ts` barrel
- Layer roots (`components/`, `hooks/`, `services/`, `lib/`, `pages/`, `schemas/`, `api/`, `stores/`, `styles/`) should re-export their domains
- Import from the barrel, not the leaf file: `@/hooks` or `@/hooks/auth`, not `@/hooks/auth/useMe`
- Do not create barrels for test-only or CSS-only folders
- Avoid circular barrels (a barrel must not re-export a module that imports that same barrel)

---

## 13. Internationalization (i18n)

Phase A is i18n-ready (wrap strings); Phase B ships locale packs. Stack: `i18next` + `react-i18next`.

- Catalog: `src/i18n/locales/en.ts` (`auth` and `nav` namespaces so far). Init lives in `src/i18n/index.ts` (imported from `main.tsx` and Vitest setup).
- In components: `const { t } = useTranslation('auth' | 'nav')`, then `t('key')` / `t('key', { name })` for interpolation. Do not hardcode user-facing copy in wrapped surfaces.
- Adding a string: add the key to the `en` catalog under the right namespace, then call `t('…')` in the UI. New locales (Phase B): add `locales/<lng>.ts` and register under `resources` in `src/i18n/index.ts`.
- Brand name `Linkdean` stays untranslated.

---

## 14. Styling

### Rules

- Use CSS Modules for component styles
- Do not introduce new styling systems without agreement
- Avoid inline styles except for dynamic one-off cases

### Overlays (forms vs confirmations)

- Prefer **Drawers** (right, `size="md"`, `padding="lg"`) for create/edit/share forms and multi-field flows — match `BookmarkDrawer` / `ShareCategoryDrawer`
- Prefer **Modals** only for short confirmations, alerts, or tiny one-shot prompts (`ConfirmModal`, unlock passphrase, crop confirm)
- Do not put multi-field forms in Modals when a Drawer fits

---

## 15. JavaScript to TypeScript migration

When modifying JS files:

- Convert to TypeScript if changes are localized
- If not:
  - Do not partially convert
  - Create a tech debt ticket with:
    - Scope
    - Impact
    - Risks

---

## 16. Code reviews

### Requirements for PRs

- Must follow architecture rules
- Must include tests where applicable
- Must not introduce unnecessary complexity

---

### Reviewer responsibilities

- Challenge assumptions
- Check edge cases
- Enforce consistency over preference

---

## 17. Documentation

### Rules

- Complex logic must be explained inline
- Public hooks/services must include usage examples
- Record major decisions when they affect architecture
- A change that needs operators or API clients to act on upgrade goes under `### Breaking` in `docs/CHANGELOG.md`'s `[Unreleased]` section, with the steps to take. It turns the admin sidebar update badge red (see `crates/AGENTS.md` §14)

---

## 18. Developer experience

- **Format:** Prettier (`.prettierrc`) — includes import sorting via `@ianvs/prettier-plugin-sort-imports`
- **Lint:** Oxlint (`.oxlintrc.json`) — correctness only; `style` category off so it does not fight Prettier
- Do not enable Oxlint formatting / `sort-imports` rules; Prettier owns whitespace, quotes, semis, trailing commas, and import order
- Scripts: `pnpm format` / `pnpm format:check`, `pnpm lint`, `pnpm lint:all` (format check then lint)
- Use consistent commit messages
- Keep PRs small and focused

---

## 19. Observability

### Rules

- Add logging to critical flows
- Use meaningful error messages
- Remove debug logs before merging

---

## 20. Working with existing code

- Follow existing patterns unless they are clearly flawed
- If flawed:
  - Do not silently introduce a new pattern
  - Propose a change with justification

---

## 21. Definition of done

A task is complete only when:

- Code follows this playbook
- Tests are added and passing
- Accessibility is verified
- Edge cases are handled
- Code is reviewed and approved
