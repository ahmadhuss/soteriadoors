# Atome Manufacturing

Atome takes a manufacturing project from specification to quotation:

**Project → Specification review → Human approval → Door & hardware schedule → Drawing revisions → Preliminary BOM & costing → Draft quotation (Odoo)**

Atome owns the review and design workflow. Odoo 19 Community remains the system of record for customers, products, formal sales orders, inventory, purchasing and manufacturing. Nothing in Atome confirms an Odoo order, reserves stock or creates a manufacturing order.

## Stack

- Next.js (App Router, Cache Components), React, TypeScript, CSS Modules (no CSS framework)
- PostgreSQL + Prisma ORM (migrations + idempotent seed)
- REST API under `/api/v1` with a single response envelope; client data layer = axios services + TanStack Query hooks
- Session auth (signed httpOnly cookie, bcrypt) with `Admin` and `Reviewer` roles enforced server-side
- Server-only Odoo 19 JSON-2 adapter and an optional AI adapter (function calling)

## Prerequisites

- Node.js 20+ and npm
- PostgreSQL 13+ running locally or reachable over the network

## Setup

```bash
npm install
cp .env.example .env        # then edit the values below
```

1. **Database** – create an empty database and set `DATABASE_URL` in `.env`:
   ```sql
   CREATE DATABASE atome;
   ```
2. **Auth secret** – set `AUTH_SECRET` (32+ chars):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
3. **Migrate and seed**:
   ```bash
   npm run db:deploy     # apply migrations
   npm run db:seed       # sample projects, doors, drawings and users (safe to re-run)
   ```
4. **Run**:
   ```bash
   npm run dev           # http://localhost:3000
   ```

### Seeded accounts

| Role     | Email                | Password            | Can do                                           |
| -------- | -------------------- | ------------------- | ------------------------------------------------ |
| Reviewer | `reviewer@atome.test` | `Atome-Local-2026!` | Edit, review, approve, reject, release           |
| Admin    | `admin@atome.test`    | `Atome-Local-2026!` | Edit and configure integrations; cannot approve  |

These are local development credentials created by the seed. Change them (or remove the seed users) before exposing an instance to anyone else.

## Scripts

| Script                | Purpose                                         |
| --------------------- | ----------------------------------------------- |
| `npm run dev`         | Start the dev server                            |
| `npm run build`       | Production build                                |
| `npm run lint`        | ESLint                                          |
| `npm run typecheck`   | TypeScript check                                |
| `npm test`            | Unit tests (Vitest)                             |
| `npm run db:migrate`  | Create/apply a migration in development         |
| `npm run db:deploy`   | Apply existing migrations                       |
| `npm run db:seed`     | Idempotent seed                                 |
| `npm run db:reset`    | Rebuild the database (accounts + sample projects) |
| `npm run db:reset:empty` | Rebuild with only the two accounts, no projects |
| `npm run check`       | Typecheck + lint + tests + build                |

## Configuration

Copy `.env.example` to `.env`. Only two variables are required; everything else is optional. Secrets are read on the server only and are never sent to the browser or shown in the UI.

| Variable | Required | Purpose |
| -------- | -------- | ------- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `AUTH_SECRET` | yes | Signs the session cookie (32+ characters) |
| `DEEPSEEK_API_KEY` | no | Enables AI-assisted extraction (leave empty for rule-based only) |
| `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`, `DEEPSEEK_FALLBACK_MODEL`, `DEEPSEEK_PRIMARY_TIMEOUT_MS`, `DEEPSEEK_TIMEOUT_MS` | no | AI tuning; defaults are shown in `.env.example` |
| `ODOO_BASE_URL`, `ODOO_API_KEY` (+ `ODOO_DATABASE`) | no | Connects to Odoo. Leave empty and quotations are saved in Atome only |

Amounts are in US dollars (USD).

### Specification extraction

Each extraction uses the method you choose on the Specifications screen:

- **Rule-based** (always available): a deterministic, offline extractor. No network call and no AI model.
- **AI-assisted** (when `DEEPSEEK_API_KEY` is set): the text is sent from the server to the AI provider using **function calling**. The model is given one tool, `extract_door_schedule`, whose JSON schema is the structure Atome stores; the tool-call arguments are parsed and validated with zod before anything is saved. A primary model (`DEEPSEEK_MODEL`) is tried with a short timeout and, on a timeout, connection error, 429 or 5xx, the fallback model (`DEEPSEEK_FALLBACK_MODEL`) is tried with the remaining time. If the model does not call the tool (the text has no door schedule) the request is rejected with a fixed message. The model that produced a draft is recorded with it.

Either way the result is a **draft that needs human review**. Atome never approves automatically and never claims compliance or certification. Do not send confidential client documents to the AI provider unless your organisation has approved it.

### Odoo

- **Not connected** (default): draft quotations are saved in Atome as `QT-…` records and stay **not synced**. No Odoo identifier is ever invented.
- **Live**: set `ODOO_BASE_URL` and `ODOO_API_KEY` (and `ODOO_DATABASE`). Then an Admin chooses the Odoo product to use for each door category on the **Integrations** page; the products are searched live in Odoo and the choices are stored in Atome's database. A draft `sale.order` is created through the JSON-2 API (`POST /json/2/<model>/<method>`, bearer key, `X-Odoo-Database`). Use a dedicated least-privilege integration user and reach Odoo over a secured tunnel; never expose an unauthenticated database manager.
- Each JSON-2 call is its own transaction, so multi-call flows are not atomic. If the outcome of a submission is uncertain (timeout, 5xx) the quotation moves to **needs reconciliation** instead of being retried blindly.
- Submitting the same quotation twice never creates a duplicate (deterministic idempotency key + unique constraint).
- No custom Odoo module is required for this integration. A small add-on would only be needed for atomic multi-step operations or custom fields in Odoo.

## API

All JSON endpoints use one envelope and real HTTP status codes:

```json
{
  "http_status_code": 422,
  "status_code": 422,
  "status": "UNPROCESSABLE_ENTITY",
  "status_message": "error",
  "message": "Validation failed",
  "code": "VALIDATION_FAILED",
  "requestId": "req_ab12cd34ef56ab78",
  "data": { "fields": { "email": ["Enter a valid email address"] } }
}
```

`data` is omitted when there is no payload; a paginated list returns `{ items, pagination: { nextCursor, hasMore } }`; the `X-Request-Id` header matches `requestId`; stack traces and secrets are never returned. Implementation: `src/lib/api/envelope.ts` and `src/lib/api/route.ts`.

Examples: `GET /api/v1/projects`, `POST /api/v1/projects`, `GET /api/v1/projects/:id`, `POST /api/v1/specifications/extract`, `GET /api/v1/odoo/status`, `POST /api/v1/odoo/quotations`, `GET /api/v1/health`.

## Project structure

```
prisma/                 schema, migrations, seed
src/app/                routes (UI pages and /api/v1 handlers)
src/components/         UI components (CSS Modules) and feature views
src/services/           axios services — one file per resource (see its README)
src/hooks/              TanStack Query hooks
src/contracts/          DTO types shared by API and client
src/lib/server/         server-side domain services (Prisma)
src/lib/                pure domain logic: costing, extraction, drawings, quotations, Odoo
tests/                  Vitest unit tests
```

## Sample files

`samples/` contains specification texts, drawings (PDF, PNG, JPEG) and files that should be rejected, with a guide to using them: see [samples/README.md](samples/README.md).

## Walkthrough

1. Sign in as the Reviewer and open **Projects → PRJ-1001**.
2. **Specifications**: load a file from `samples/specifications` (or paste your own text) and choose **Extract Requirements**. Review the flagged items beside the original text, edit values, then **Approve Reviewed Schedule**.
3. **Doors & hardware**: edit the schedule and approve any draft door lines.
4. **Drawings**: view Rev A and Rev B. Rev B cannot be released until it is approved; earlier revisions stay downloadable. Upload a new revision to create Rev C.
5. **Costing**: change quantities and component costs and watch the totals update; save.
6. **Quotation**: review the lines and choose **Prepare Quotation**, then **Create Draft Quotation**. In local mode it stays *not synced*.
7. **Integrations**: view the AI and Odoo status. As Admin, use **Test Odoo Connection** once live mode is configured.

## Tests

`npm test` covers extraction output and missing-detail flags, that nothing is auto-approved, immutable drawing revisions and the release guard, decimal-safe costing, local quotation behaviour and idempotency, the Odoo adapter's failure handling, and the API envelope.
