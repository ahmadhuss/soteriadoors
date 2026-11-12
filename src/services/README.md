# Services

All HTTP calls to the app's REST API (`/api/v1`) live here. Components and hooks never call `axios`
or `fetch` directly; they use a function from a service file, via a TanStack Query hook in
`src/hooks` (`queryFn` / `mutationFn`). This is the same structure as the MFO web app.

| File                        | Covers                                                                |
| --------------------------- | --------------------------------------------------------------------- |
| `api-response.ts`           | Shared helpers: base URL, `ApiError`, `unwrapResponse`, `normalizeApiError` |
| `auth.service.ts`           | Session, sign in, sign out                                            |
| `dashboard.service.ts`      | Dashboard counts, activity, upcoming dates                            |
| `projects.service.ts`       | Project list (cursor pagination), details, create, update             |
| `specifications.service.ts` | Latest draft, extract, save draft, approve, return for changes        |
| `doors.service.ts`          | Door & hardware schedule CRUD, door approval                          |
| `drawings.service.ts`       | Drawings + revisions, upload with progress, submit/approve/reject/release |
| `costing.service.ts`        | Preliminary BOM and cost estimate inputs                              |
| `quotations.service.ts`     | Quotation review, create draft (local/Odoo), list, reconcile           |
| `integrations.service.ts`   | AI provider + Odoo state, Odoo connection test                        |

## Conventions

- **One function per endpoint**, named after what it does (`getDoors`, `approveSpecification`).
- Each function calls `axios.get/post/put/patch/delete(endpoint(path), …)` inside `try/catch`:

  ```ts
  export async function getDoors(projectId: string, signal?: AbortSignal) {
    try {
      return unwrapResponse(
        await axios.get<ApiEnvelope<DoorDto[]>>(endpoint(`/projects/${projectId}/doors`), { ...credentialsConfig, signal }),
      );
    } catch (error) {
      throw normalizeApiError(error, "Could not load the door schedule.");
    }
  }
  ```

- Every endpoint answers with the standard response envelope (7 mandatory fields + optional `data`,
  see `src/lib/api/envelope.ts`). `unwrapResponse` returns `data`; `normalizeApiError` always throws an
  `ApiError` (`status` 0 = unreachable) carrying `code`, `requestId` and field-level `fields` for 422s.
- Pass an `AbortSignal` to cancellable reads so TanStack Query can cancel them.
- Add new endpoints to the file that owns that part of the API; don't create one-off helpers in components.
- Shared DTO types live in `src/contracts`.
