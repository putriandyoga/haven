# Haven architecture

Status: foundation. Everything here was type-checked only partially and unit-tested for the pure `*-core.ts`
modules; run `bun run check` and `bun run build` before relying on it (see "Verification" at the bottom).

## Layers

| Layer | Path | Rule |
| --- | --- | --- |
| Pages / UI | `src/app`, `src/features/*`, `src/shared/*` | May not import `@/db` or `@/server` from `src/shared` (ESLint-enforced). |
| API (REST) | `src/app/api/v1/**/route.ts` | Every handler is wrapped in `defineRoute`. |
| Server actions | `"use server"` files | Every export is `defineAction` / `defineHouseholdAction` (guard test enforces it). |
| Server core | `src/server/*` | auth, tenancy, rate limit, soft delete, purge. `server-only`. |
| Database | `src/db/*`, `src/features/*/schema.ts` | Drizzle schema; migrations in `drizzle/`. |

Pure logic lives in `*-core.ts` files with no framework imports so it can be tested with `node --test`.

## Tenancy: data is shared by household

- `households`, `householdMembers(householdId, userId, role)`; roles `owner > admin > member`.
- Every feature table is built with `householdOwned()` (household FK + createdBy) and `baseColumns()`.
- Every query goes through a `HouseholdContext` ({ userId, householdId, role }); use `forHousehold(table, ctx)`
  from `src/server/soft-delete.ts`, never a bare `where` on a feature table.
- Active household: `x-household-id` header (strict: not a member -> 403) or the HttpOnly `haven_household`
  cookie (lenient: falls back to the oldest membership). Set the cookie with `PUT /api/v1/households/active`.

## IDs and soft delete

- UUID primary keys (`defaultRandom()`).
- `deletedAt` / `deletedBy` on every table. Normal reads use `activeOnly`; "trash" views use `trashOf`.
- Unique constraints must be **partial** (`WHERE deleted_at IS NULL`) so a soft-deleted row never blocks re-creating it.
- Hard delete: `POST /api/v1/households/{id}/purge-deleted` (owner only, irreversible). It deletes soft-deleted rows
  children-before-parents using the registry in `src/server/purge-core.ts`. A row still referenced by a live row
  (FK 23503) is reported as `blocked`, never forced.
- Adding a feature table: add it to the purge registry, otherwise its trash is never purged (a test covers ordering).

## Identity and household tables

Neon Auth owns email and password. Our tables reference its user id as plain `text` (no FK into the
auth schema, which Neon manages).

| Table | Purpose |
| --- | --- |
| `profiles` | `id` = auth user id, `display_name`, `avatar_url`. Created lazily on first `GET /me/profile`. |
| `households` | name, created_by, soft delete. |
| `household_members` | PK (household_id, user_id), `role` owner/admin/member, `joined_at`. |
| `household_invites` | SHA-256 `invite_token_hash` (unique), role granted, `expires_at` (7 days), `accepted_at/by`, `revoked_at`. |
| `user_settings` | theme (system/light/dark), language (en/id), date_format, notifications_enabled. Created lazily. |

## Endpoints

| Method + path | Who |
| --- | --- |
| `GET /me`, `GET/PATCH /me/profile`, `GET/PATCH /me/settings` | signed in |
| `GET/POST /households` | signed in (creator becomes owner) |
| `GET/PATCH/DELETE /households/{id}` | member / admin (rename) / owner (soft delete) |
| `PUT /households/active` | member |
| `GET /households/{id}/members` | member |
| `PATCH/DELETE /households/{id}/members/{userId}` | owner (role) / admin+ (remove), anyone may leave |
| `GET/POST /households/{id}/invites`, `DELETE .../{inviteId}` | admin+ |
| `POST /invitations/accept` `{ token }` | signed in |
| `POST /households/{id}/purge-deleted` | owner |

Rules (tested in `tenancy-core.test.ts`): a household always keeps at least one owner; admins can only remove
members; the invite token is returned once at creation and never stored in plain text.

## Finance module (`src/features/finance`)

Tables (`finance_` prefix, public schema): `accounts`, `pockets`, `categories`, `transactions`, `transfers`, `tags`,
`transaction_tags`, `goals`, `goal_contributions`. Design decisions:

- **Accounts hold money, pockets are budgets.** A transaction hits one account and optionally one pocket.
- **Balances are derived, never stored**: opening balance + income - expense + transfers in - transfers out
  (`accountBalance` in `server/queries.ts`). A stored balance drifts the first time a write half-fails.
- **Money is `numeric(15,2)` carried as a string.** Transactions store a positive amount; `type` is the direction.
- **Transfers are their own table**, not income plus expense, so they never distort totals.
- **Ownership is checked in code** (`require*` helpers): a foreign key proves a row exists, not that it belongs to
  this household. Hardening option later: composite FKs on (household_id, id).
- **In-use rows are not deletable**: an account/pocket/category with transactions answers 409 (archive accounts instead).
- Currency is per account; totals are always grouped per currency; transfers require equal currencies.
- Left out on purpose until needed: recurring transactions (needs a scheduler), transaction audit logs,
  cached monthly summaries (derivable, so they would only go stale), category-level budgets.

Endpoints (household scoped, `x-household-id` header or active-household cookie):
`/finance/accounts`, `/pockets` (`?from&to` adds spent/remaining), `/categories`, `/transactions` (filters + pagination),
`/transfers`, `/summary?from&to`; each with `/{id}` where it makes sense. Tags have a table but no routes yet.

**Savings = goals, not "a pocket tagged saving".** A pocket is a monthly spending budget (resets every month); a goal
is a cumulative target with no reset (target amount, date, progress). Mixing them forces every query to special-case
one kind. A goal's `saved` is the sum of its contributions (negative = withdrawal, never below zero); `remaining` and
`isCompleted` are derived in SQL. Contributions are tracking only: moving the real money between accounts is a normal
transfer. `/finance/goals`, `/goals/{id}`, `/goals/{id}/contributions`, `/goals/{id}/contributions/{contributionId}`.

## Beauty, Food and Life modules

One CRUD factory (`src/server/crud.ts`, `defineCrud`) generates list/create/get/update/soft-delete routes for a
household-owned table; resources with real rules (actions, multi-table writes) have hand-written routes beside it.
All lists accept the household header/cookie, are capped at 500 rows or paginated, and return derived fields from SQL.

| Module | Resource (`/api/v1/...`) | Notes |
| --- | --- | --- |
| Beauty | `beauty/products` (+ `/{id}/use`, `/{id}/refill`) | `status` (in_use / low_stock / backup_ready) and `paoExpiresOn` derived; "use" is one atomic UPDATE |
| | `beauty/wishlist` (+ `/{id}/move-to-shelf`) | move claims the wish atomically, then creates the product |
| | `beauty/stores`, `beauty/categories` | store product counts derived; categories = counts from the shelf |
| Food | `food/logs` (paginated, filters) | rating 1-5, `eatenOn` is the client's local date |
| | `food/places` (+ `/{id}/visit`) | visit flips to visited and writes a log entry; double tap is safe |
| | `food/recipes` (+ `/{id}/send-to-buy-list`) | ingredients replaced atomically; send skips unchecked duplicates |
| Life | `life/tasks` | `done` <-> completedAt/By; `assignedTo` must be a member, null = both |
| | `life/buy-items` (+ `/summary`, `/clear-checked`) | estimated total of unchecked items summed in SQL |
| | `life/events` (`?from&to`), `life/notes`, `life/memories` | memories take an https `coverUrl`; photo upload needs object storage (not set up) |

Conventions enforced by `src/server/conventions.test.ts`: route files export only HTTP handlers, every soft-deletable
feature table is in the purge registry, and schema files used by drizzle-kit use relative imports.

## REST API (`/api/v1`)

Envelope (all responses, including errors):

```json
{ "meta": { "success": true, "code": 200, "message": "OK", "requestId": "...", "errorCode": "optional" },
  "data": {}, "errors": { "fieldErrors": { "name": ["Required"] } } }
```

- Lists: `data: { items, meta: { page, size, total, totalPages } }` (`paginated()` helper).
- `defineRoute({ name, body?, query?, params?, rateLimit?, public? }, handler)` runs: authenticate -> CSRF origin
  check (cookie auth, unsafe methods) -> rate limit -> validate -> handler. Always `cache-control: no-store`.
- No CORS headers are sent. Opening the API to third-party front ends later needs (1) a bearer/API-key
  authenticator (extension point in `route.ts`) and (2) an explicit CORS allow-list. Do not add `*`.
- First-party browser code uses `createCrudService` / `apiFetch`; Server Components query the DB directly.

## Theming

DaisyUI `light` and `dark` themes are overridden in `globals.css`. With no `data-theme`, the OS preference decides.
A manual toggle (Phase B) sets `data-theme` on `<html>` and persists it.

## Verification (not done in the authoring sandbox)

- Done: `node --test "src/**/*.test.ts"` (34 passing), filtered `tsc` (only missing-package noise remained).
- Not done: `bun install`, `next build`, ESLint, `bun audit`, DB migrations, real browser checks.
- New tables require `bun run db:generate` then `bun run db:migrate` (review the SQL first).
