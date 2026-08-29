# Consolidated Findings Register

All findings across the four perspectives, prioritized. Severity reflects impact **for the intended
use** (a privileged, token-holding MCP server driving Salesforce CI/CD via an AI agent).

Legend: **Sec** = Security, **Dev** = Senior Engineer, **GS** = Gearset Developer, **PM** = Product.

> **Status update (2026-08-29):** the three **High**-severity findings (SEC-1, SEC-2, SEC-3) have
> been **fixed** on branch `claude/security-code-review-a51csp`. See rows below and
> `git log` for details.

| ID | Sev | Area | Finding | Suggested fix |
|----|-----|------|---------|---------------|
| SEC-1 | High ✅ Fixed | Deps | Vulnerable `axios` / `@modelcontextprotocol/sdk` (+ `ajv`, `@babel/core`) pinned in lockfile; `npm audit` fails | **Done:** bumped axios→^1.20.0, sdk→^1.30.0, zod→^3.25.76, ran `npm audit fix`. `npm audit` now reports 0 vulnerabilities. |
| SEC-2 | High ✅ Fixed | Input | Path params interpolated into URLs with no validation/`encodeURIComponent` (path injection / request redirection) | **Done:** added `encodePathSegment()` guard in `gearset-client.ts` that rejects empty values, path separators, and `..` traversal, and `encodeURIComponent`-encodes every path segment. Covered by new tests. |
| SEC-3 / PM-3 | High ✅ Fixed | MCP design | No tool annotations; destructive tools (start/cancel/create/update) ungated — agent can trigger prod deploys | **Done:** added `readOnlyHint`/`destructiveHint`/`openWorldHint` annotations to all 23 tools. Read-only-by-default mode + host confirmation remain recommended follow-ups. |
| DEV-1 | Med | Errors | Failure results lack `isError: true` — agent can't tell success from failure | Set `isError: true` on all catch returns |
| DEV-2 | Med | Errors | Triple-wrapped error messages | Single-layer messaging; drop redundant inner try/catch |
| DEV-8 | Med | Tests | Tests are vacuous (`expect(true)`, mock existence, hardcoded tool count) — real bugs pass CI | HTTP-mock tests for URLs/params/interceptor; coverage threshold |
| DEV-10 | Med | Docs | `.env.example` documents `DEBUG`/`API_TIMEOUT`/`GEARSET_API_BASE_URL` that code never reads | Implement or remove |
| SEC-5 / PM-4 / GS-9 | Med | Privacy | Apex source, debug logs, emails, PR content stringified into LLM context wholesale | Minimize by default; opt-in flag for sensitive fields; document egress |
| SEC-6 / PM-5 | Med | CI / policy | No Dependabot config or SAST despite SECURITY.md claim; actions pinned to tags; audit gate currently failing | Add `dependabot.yml` + CodeQL; pin actions to SHAs; fix SEC-1 |
| GS-2 | Med | API | Reporting POSTs send filters as query params — verify they actually apply | Confirm vs spec; integration test on sandbox |
| GS-3 / DEV-4 | Med | API | Array params (`Exclude`, `OptionalParameters`) serialization may not match Gearset's expected format | Explicit `paramsSerializer`; test |
| GS-4 / DEV-6 | Med | API | Docstring/README claim rate limiting + backoff; none implemented | Client-side limiter + backoff honoring `Retry-After`, or drop the claim |
| SEC-4 | Med | Logging | Raw error objects (may carry `Authorization`) logged; scripts print token prefix | Log `error.message` only; strip auth header; remove token print |
| DEV-3 / GS-5 | Med | Feature | `list_ci_jobs` advertised but always throws (no such Gearset endpoint) | Remove or clearly mark unsupported + annotate |
| PM-1 | Med | Brand | Third-party use of "Gearset" name/keywords | Keep disclaimer prominent; confirm trademark alignment |
| DEV-11 | Low | Docs | `docs/development/audit-api-fixes.md` references tools/schemas (date validation) not in code | Update/remove; add the missing ISO-8601 date validation |
| PM-5 | Low | Docs | SECURITY.md version table omits 2.x (lists only 1.0/1.1) | Correct supported-versions table |
| GS-7 | Low | API | External-test-run writes unguarded; `resultsUrl` unvalidated | Annotate destructive; `z.string().url()`, length/format checks |
| GS-8 / DEV | Low | Input | No format validation on IDs/dates | `z.string().uuid()` where apt; ISO-8601 refinement |
| DEV-5 | Low | Perf | `get_audit_events` fetches all deployments (fixed 30-day window) then filters client-side | Server-side filter; configurable window; clearer name |
| SEC-7 / GS-6 | Low | Robustness | `healthCheck()` hits non-existent `/health`; no response-size cap | Remove/repoint; cap oversized responses |
| DEV-7 | Low | Lifecycle | Only `SIGINT` handled, not `SIGTERM` | Add `SIGTERM` handler |
| DEV-9 | Low | CI | Coverage collected but no threshold; Codecov action v3 deprecated | Add `coverageThreshold`; upgrade action |
| DEV-12 | Low | Docs | README vs CHANGELOG date mismatch; `get_ci_job_run_status` alias not registered | Reconcile |
| DEV | Low | Maint | ~600 lines of duplicated tool boilerplate; `tsconfig` includes nonexistent `src/` | Extract `wrapTool()` helper; fix include globs |
| PM-2 | Low | Provenance | Muddy maintainership/provenance for a token-holding tool | Document canonical upstream; signed releases |

---

## Suggested remediation order

**Phase 1 — before any production/agent use (do first):**
1. SEC-1 dependency bumps (fast, unblocks the failing audit gate).
2. SEC-2 path encoding + ID validation.
3. SEC-3 tool annotations + read-only-by-default.
4. DEV-1 `isError: true` on failures.

**Phase 2 — trust & correctness:**
5. Fix inaccurate docs/policy (DEV-10, DEV-11, PM-5) and remove/repair non-functional features
   (DEV-3/GS-5, `healthCheck`).
6. Sensitive-data minimization (SEC-5/PM-4/GS-9).
7. Real tests (DEV-8) + CI hardening (SEC-6).

**Phase 3 — operational polish:**
8. Rate limiting/backoff (GS-4), param-serialization verification (GS-2/GS-3), error-message
   cleanup (DEV-2), `wrapTool` refactor, `SIGTERM`, coverage thresholds.

---

## Things done well (keep)
- Clean transport/client separation and excellent TypeScript type modeling.
- Correct stdio hygiene (diagnostics on stderr), fail-fast on missing token, HTTPS + timeouts.
- Prominent unofficial/unaffiliated disclaimers and a sensible, well-scoped support model.
- Thorough README (per-tool params, async pattern, rate-limit guidance) and a multi-Node CI matrix
  with lint + typecheck + tests + `npm audit` already wired in.
