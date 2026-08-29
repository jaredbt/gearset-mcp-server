# Senior Software Engineer / Developer Review

Focus: correctness, error handling, testing, maintainability, and developer experience.
Overall the codebase is small, consistent, and easy to read. The issues below are about
robustness and about documentation/tests overstating what the code actually does.

---

## Correctness & robustness

### DEV-1 (Medium) — Errors don't signal failure to the MCP client
Every tool `catch` returns a normal text result:

```ts
return { content: [{ type: 'text', text: `Error getting CI job status: ${errorMessage}` }] };
```

MCP result objects support `isError: true`. Without it, an agent sees a *successful* tool result
whose text happens to describe a failure — it may proceed as if the job started, retry
incorrectly, or report success to the user. **Set `isError: true` on all failure returns.**

### DEV-2 (Medium) — Double-wrapped, noisy error messages
The client wraps once (`throw new Error(\`Failed to get CI job status: ${error}\`)`), the interceptor
already wrapped the axios error (`Gearset API error (500): …`), and `index.ts` wraps a third time.
A user sees:
`Error getting CI job status: Error: Failed to get CI job status: Error: Gearset API error (404): Resource not found…`
Collapse to a single layer: let the interceptor produce the user-facing message and have the tool
surface `error.message` directly. The inner `try/catch` in every client method adds nothing but a
prefix and should be removed or made meaningful.

### DEV-3 (Medium) — `listCIJobs` is a registered tool that always throws
`list_ci_jobs` is advertised in the tool list and README, but `listCIJobs()` unconditionally throws
"List CI jobs endpoint not yet implemented." Exposing a guaranteed-to-fail tool wastes agent turns
and misleads users. Either implement it, remove it, or mark it clearly unsupported (and annotate).

### DEV-4 (Low) — Array query params may not match the API's expected format
`Exclude`, `OptionalParameters`, and `GroupBy` arrays are handed to axios `params`. Axios's default
serializer emits repeated keys (`?Exclude=A&Exclude=B`). If Gearset expects comma-separated values
(`?Exclude=A,B`) these calls silently return unfiltered data. Verify against the spec and set an
explicit `paramsSerializer` if needed. (See Gearset Developer review, GS-3.)

### DEV-5 (Low) — `get_audit_events` is inefficient and semantically narrow
It fetches **all** deployments for a fixed 30-day window, maps them, then filters client-side by
`resourceId` against `DeploymentId` only. Large estates pull a lot of data to discard most of it,
the 30-day window is undocumented and unconfigurable, and "audit events" is really
"deployments-as-events." Consider server-side filtering, a configurable window, and a clearer name.

### DEV-6 (Low) — No retry/backoff despite README guidance
`README.md` tells users to "implement exponential backoff," and the client's own docstring says it
"Implements rate limiting," but neither retry nor rate limiting exists (verified). A single 429 just
throws. Either implement a bounded retry with backoff on 429/503 or stop claiming it.

### DEV-7 (Low) — Only `SIGINT` handled; no `SIGTERM`
Process managers send `SIGTERM`; the graceful `server.close()` path won't run. Add a `SIGTERM`
handler mirroring `SIGINT`.

---

## Testing

### DEV-8 (Medium) — Tests are largely vacuous and don't exercise real code
`__tests__/server-v2.test.ts` mostly tests the **Zod library** and includes placeholders like
`expect(true).toBe(true)` and `toBeDefined()` on mocks. The "23 tools" test counts entries in a
**hardcoded array in the test file**, not the tools the server actually registers — it cannot catch
a missing or misnamed registration. `gearset-client.test.ts` only asserts that methods exist.

None of the genuinely bug-prone logic is covered: URL construction, the error interceptor's
status→message mapping, query-param assembly, or the audit-events transformation. A real regression
(e.g. a broken endpoint path or the SEC-2 path-injection) would pass CI green.

**Fix:** add tests with an HTTP mock (`nock`, `axios-mock-adapter`, or MSW) that assert the exact
URL, headers, and params for representative calls, plus interceptor behavior for 401/404/429/500.
Register a coverage threshold in `jest.config.cjs` so coverage can't silently regress.

### DEV-9 (Low) — `--coverage` collected but no threshold enforced
Coverage is generated and uploaded to Codecov (v3 action — deprecated, prefer v4/v5) but nothing
fails the build on low coverage. Add `coverageThreshold`.

---

## Documentation accuracy (code vs. docs drift)

### DEV-10 (Medium) — `.env.example` documents variables the code never reads
`DEBUG`, `API_TIMEOUT`, and `GEARSET_API_BASE_URL` are all present in `.env.example` but **no code
reads them** (verified: only `GEARSET_API_TOKEN` is read). Users will set `API_TIMEOUT`/`DEBUG` and
see no effect. Either implement them or remove them from the example.

### DEV-11 (Low) — `docs/development/audit-api-fixes.md` describes code that isn't here
That doc claims Zod ISO-8601 **date validation refinements** were added to schemas such as
`GetDeploymentAuditSchema`, and references tools `get_ci_job_runs_audit` / `get_manual_ci_job_runs`.
None of these exist in the current source — dates are plain `z.string()` and the tool names differ.
The doc is stale relative to the v2.0 rewrite and should be updated or removed. (The missing date
validation is itself worth adding — a malformed date currently reaches the API unchecked.)

### DEV-12 (Low) — README/CHANGELOG inconsistencies
README dates v2.0.0 "2025-01-07" while CHANGELOG says "2025-01-17." README mentions a
`get_ci_job_run_status` alias that isn't separately registered. Minor, but these erode trust.

---

## Maintainability & tooling

- **`@typescript-eslint/no-explicit-any` is only `warn`**, and tests use `any` freely
  (`mockGearsetClient: any`). Consider `error` in non-test code.
- **`tsconfig` `include: ["*.ts", "src/**/*"]`** references a `src/` dir that doesn't exist (code is
  in `lib/` and root). Harmless, but tidy it to match reality.
- **`strict: true`** is on — good. `no-floating-promises: error` — good.
- **Type surface is excellent**: the API response interfaces in `gearset-client.ts` are thorough and
  self-documenting. This is the strongest part of the codebase.
- **Repetition**: all 23 tool handlers share an identical try/catch/format shape. A small
  `wrapTool(fn, label)` helper would remove ~600 lines of boilerplate and make the `isError`/encoding
  fixes one-line changes applied everywhere.

---

## What's done well
- Clear separation of transport (`index.ts`) from API client (`lib/`).
- Strong TypeScript types for every API shape.
- Correct stdio hygiene (diagnostics to stderr).
- Sensible ESLint/Prettier setup and a multi-Node CI matrix.
- Fail-fast on missing token at startup.
