# Security Engineer Review

Scope: `gearset-mcp-server` v2.0.0. Threat model assumes the server runs locally over stdio,
receives tool calls from an LLM/agent (partially untrusted input), holds a privileged Gearset API
token, and can start/cancel CI jobs and read audit data for a customer's Salesforce estate.

---

## SEC-1 (High) — Known-vulnerable dependencies

`npm audit` currently reports **high-severity** advisories against pinned transitive/direct deps:

- **`axios` (range `1.0.0 – 1.17.0`, direct dep `^1.7.7`)** — a large cluster of advisories
  including SSRF via `NO_PROXY` bypass, multiple prototype-pollution gadgets (credential injection,
  response tampering, request hijacking), CRLF/header injection, and several ReDoS/DoS issues.
- **`@modelcontextprotocol/sdk` (`<=1.25.3`, direct dep `^1.19.1`)** — cross-client data leak via
  shared server/transport reuse, DNS-rebinding protection disabled by default, and a ReDoS.
- **`@babel/core`, `ajv`** (dev/transitive) — arbitrary file read via source maps; ReDoS.

**Why it matters here:** this process handles a privileged token and makes outbound HTTPS calls.
An SSRF or prototype-pollution gadget in the HTTP layer is directly on the exploit path.

**Exploit sketch:** a prototype-pollution gadget reachable through crafted response data, or an
SSRF via proxy-handling, can redirect where the token-bearing request is sent or corrupt the
response the agent acts on.

**Fix:**
```bash
npm audit fix        # or bump manually:
# axios ^1.20.0, @modelcontextprotocol/sdk ^1.30.0, zod ^3.25.x
```
Then commit the updated `package-lock.json`. The caret ranges already permit the patched versions —
the lockfile is what is pinning the vulnerable builds, so it must be regenerated.

---

## SEC-2 (High) — Unvalidated, unencoded path parameters (path injection / request redirection)

Every ID is declared as a bare `z.string()` and interpolated straight into the request path with
no encoding — e.g. in `lib/gearset-client.ts`:

```ts
`/continuous-integration-jobs/${jobId}/status`
`/lead-time/${pipelineId}/aggregate`
`/change-failure-rate/${environmentId}`
`/operation/${operationId}/result`
`/continuous-integration-runs/${ciRunId}/external-test-runs/${externalTestRunId}`
```

There is **no `encodeURIComponent` anywhere** in the codebase (verified), and no format constraint
on the inputs.

**Exploit sketch:** a value such as `jobId = "../../operation/<other-op-id>/result"` or one
containing `?`, `#`, `;`, or `%2e%2e` can traverse to a different endpoint, smuggle query
parameters, or alter the intended request. Because inputs originate from an LLM (which can be
prompt-injected via data it reads elsewhere) the "user is trusted" assumption does not hold.

**Fix:**
- Encode every segment: `` `/continuous-integration-jobs/${encodeURIComponent(jobId)}/status` ``.
- Constrain inputs, e.g. `z.string().min(1).max(200).regex(/^[A-Za-z0-9_-]+$/)` for IDs (adjust to
  Gearset's real ID format — they appear to be GUIDs).
- Reject values containing `/`, `..`, or URL control characters before they reach `axios`.

---

## SEC-3 (High) — No tool annotations; destructive actions are ungated

The MCP spec supports tool **annotations** (`readOnlyHint`, `destructiveHint`, `idempotentHint`,
`openWorldHint`) so a host can require confirmation before a mutating action. This server sets
**none** (verified — no `annotations` in `index.ts`). State-changing tools —
`start_ci_job`, `cancel_ci_job`, `cancel_unit_test_job`, `start_unit_test_job`,
`create_external_test_run`, `update_external_test_run` — look identical to read-only ones.

**Impact:** an autonomous agent, or a prompt-injected one, can **start or cancel a production
deployment** or write external test results with no client-side guardrail. For a CI/CD tool wired
to Salesforce, this is the most consequential design gap.

**Fix:**
- Annotate read tools `{ readOnlyHint: true }` and mutating tools `{ destructiveHint: true }`.
- Consider a `GEARSET_MCP_READONLY=1` mode that refuses to register the mutating tools at all, so
  the safe default is observation-only.
- Document that hosts should require human confirmation for destructive tools.

---

## SEC-4 (Medium) — Token / sensitive data exposure via logging and error stringification

- `console.error('[MCP Error]', error)` (`index.ts:1060`) and
  `console.warn('Gearset API health check failed:', error)` (`gearset-client.ts:1191`) log full
  error objects. An `axios` error object can carry `config.headers.Authorization` (the token). Even
  though the interceptor normally converts errors to plain `Error`s first, `onerror` and the health
  check can receive raw errors.
- The helper scripts print `GEARSET_API_TOKEN.substring(0, 8)` to stdout
  (`scripts/test-server.js:21`, `scripts/test-safe-readonly.js:20`). Partial-token disclosure in
  logs/CI output is a minor but avoidable leak.

**Fix:** never log raw error objects from an authenticated client; log `error.message` only, and
add an axios transformer that strips `Authorization` from any logged config. Remove the token
prefix print (or gate it behind an explicit debug flag).

---

## SEC-5 (Medium) — Sensitive audit data forwarded wholesale into the model context

`get_anonymous_apex_audit` returns items containing `ApexCode`, `DebugLog`, and
`SalesforceUsername`; `get_deployment_audit` and others include user emails and PR
descriptions/author info. Every tool does `JSON.stringify(result, null, 2)` of the **entire**
payload into the LLM context.

**Impact:** Apex source and debug logs frequently contain secrets, PII, or org-internal logic, now
copied into an AI conversation (and potentially a third-party model provider) with no minimization,
redaction, or opt-in.

**Fix:** default to returning summaries/counts; require an explicit `includeSensitiveFields` flag to
return `ApexCode`/`DebugLog`; document the data-egress implications for users.

---

## SEC-6 (Medium) — Missing supply-chain / SAST controls in CI

- **No `.github/dependabot.yml`** even though `SECURITY.md` claims "Automated security scanning via
  GitHub Dependabot." (Verified absent.)
- **No SAST** (e.g. CodeQL) job.
- GitHub Actions are pinned to **mutable tags** (`actions/checkout@v4`, `codecov/codecov-action@v3`)
  rather than commit SHAs — a compromised tag re-point would run in CI with repo secrets
  (`CODECOV_TOKEN`).
- The `security` job runs `npm audit --audit-level=moderate`, which **should fail today** given
  SEC-1 — either CI has not run recently or the lockfile drifted.

**Fix:** add `dependabot.yml` (npm + github-actions ecosystems), add a CodeQL workflow, pin actions
to SHAs, and keep the `npm audit` gate (it is a good control — make it pass by fixing SEC-1).

---

## SEC-7 (Low) — Miscellaneous

- **No response-size / content-type guard.** Whatever the API returns is stringified verbatim; a
  large or malformed response becomes an oversized context dump. Consider a size cap.
- **`api-version` hardcoded** — acceptable, but pin intentionally and document.
- **`healthCheck()` hits `/health`**, which is not a documented Gearset endpoint; it will always
  fail and log the error object (see SEC-4). Remove or repoint it.
- **Only `SIGINT` is handled**, not `SIGTERM` — clean shutdown won't run under most process
  managers. Minor availability/hygiene item.

---

## Positive security notes

- Token is read from an environment variable, never hardcoded; `.gitignore` covers `.env*` well.
- Diagnostics correctly go to `stderr` (`console.error`), keeping the stdio JSON-RPC channel clean.
- All API traffic is HTTPS with a 30s timeout.
- A responsible-disclosure `SECURITY.md` exists (contents need correcting — see SEC-6 / PM review).
- Base URLs are hardcoded rather than taken from env, which avoids an obvious SSRF-by-config vector.
