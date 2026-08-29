# Gearset Developer Review

Perspective: someone who knows the Gearset public API surface (Automation v1, Reporting v2, Audit
v1) and is assessing whether this server integrates with it correctly and safely.

---

## API integration correctness

### GS-1 (Info) — Auth and versioning look right
- `Authorization: token <apiToken>` matches Gearset's documented scheme. ✅
- `api-version: 1` for Automation/Audit and `api-version: 2` for Reporting, set per-client. ✅
- Three separate base URLs (`/public/automation`, `/public/reporting`, `/public/audit`) are
  correctly separated into three axios instances. ✅

### GS-2 (Medium) — Reporting operations send query params on POST bodies
The reporting "start operation" calls POST with an empty body and pass `StartDate`, `EndDate`,
`Interval`, `GroupBy`, etc. as **query string params**:

```ts
this.reportingClient.post('/deployment-frequency', {}, { params });
```

This may be correct for Gearset, but it's worth confirming against the current spec — some of these
endpoints expect the filter object in the **request body**, not the query string. If the API
ignores unexpected query params, these calls could silently return unfiltered/whole-range data
rather than erroring. Add an integration test against a sandbox to confirm the parameters actually
take effect.

### GS-3 (Medium) — Array parameters (`Exclude`, `OptionalParameters`) serialization
Gearset's spec should be checked for how it expects list-valued query params. Axios defaults to
repeated keys; if Gearset expects CSV, filtering (e.g. excluding PR descriptions/author info from
Lead Time, or requesting Jira/Asana includes on deployments) will not work as intended. Set an
explicit `paramsSerializer` to match the documented format and test both shapes.

### GS-4 (Medium) — Rate limits documented but not enforced
The README accurately lists Gearset's limits (Automation: 100 POST/hr, 5 GET/5s; Reporting/Audit
per-plan). The client, however, does **not** throttle — it only translates a 429 into an error
message after the fact. Under an agent that polls `get_operation_status` in a tight loop, or fans
out status checks, you will hit the 5-GET/5-seconds automation limit quickly. Consider:
- a small client-side limiter/queue per API, and
- backoff on 429 with respect for any `Retry-After` header.
This also protects the customer's shared org-level quota from being exhausted by the agent.

### GS-5 (Medium) — `list_ci_jobs` implies an endpoint Gearset doesn't offer
Gearset's Automation API has no "list all CI jobs" endpoint; the code acknowledges this (throws a
placeholder) but the tool is still advertised. A Gearset user will reasonably expect it to work.
Remove it, or document clearly that job IDs must be copied from the Gearset UI (CI job → Copy Job
ID), which the README does mention but the tool contradicts.

### GS-6 (Low) — `healthCheck()` calls a non-existent `/health` endpoint
There is no documented `/public/automation/health`. This will always 404/throw. If a health probe
is wanted, use a real lightweight authenticated call (e.g. a known job status) or remove the method.

### GS-7 (Low) — External test run write-path is powerful and unguarded
`create_external_test_run` / `update_external_test_run` write results back onto a CI run in the
customer's Gearset account, which can influence pipeline gating/visibility. Combined with the lack
of destructive-action annotations (see Security SEC-3), an agent could post misleading test statuses.
At minimum, annotate these as destructive and validate `resultsUrl` is an `https` URL
(`z.string().url()`), `provider`/`status` lengths, and the UTC timestamp formats.

### GS-8 (Low) — Missing input format validation for Gearset identifiers and dates
Job/pipeline/environment/operation IDs are GUID-shaped in Gearset; dates are ISO-8601 UTC. Both are
accepted as free strings. Adding `z.string().uuid()` (where applicable) and an ISO-8601 refinement
would catch agent mistakes before they cost an API call and would close the path-injection vector
noted in the Security review.

---

## Data-handling concerns specific to Gearset customers

### GS-9 (Medium) — Audit egress includes org-sensitive material
`get_anonymous_apex_audit` surfaces raw **Apex source** and **debug logs**; deployment/lead-time
data surfaces usernames, emails, PR titles/descriptions. For a Gearset customer this is regulated,
org-internal data being pushed into an LLM context. Recommend: opt-in flags for sensitive fields,
and a note in the README about what leaves the customer boundary. (See Security SEC-5, PM-4.)

---

## Summary for a Gearset audience
The endpoint mapping and type modeling are faithful and clearly written — whoever built this
understood the three-API split. The gaps are operational: **no throttling against documented
limits, a couple of param-serialization assumptions to verify, one impossible endpoint
(`list_ci_jobs`), and write/audit tools that need guardrails and data-minimization** before this is
safe to point at a real Gearset account driving production Salesforce pipelines.
