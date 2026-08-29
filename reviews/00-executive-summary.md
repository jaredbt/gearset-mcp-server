# Multi-Perspective Review — Executive Summary

**Repository:** `gearset-mcp-server` (unofficial third-party MCP server for Gearset)
**Reviewed version:** 2.0.0
**Review date:** 2026-08-29
**Perspectives:** Security Engineer, Senior Software Engineer, Gearset Developer, Gearset Product Manager

---

## What this repository is

A [Model Context Protocol](https://modelcontextprotocol.io/) server, written in TypeScript, that
exposes **23 tools** letting an AI assistant (Claude Desktop, Warp, etc.) drive Gearset's public
CI/CD, Reporting, and Audit APIs. It authenticates with a single `GEARSET_API_TOKEN`, runs over
stdio, and forwards tool calls to `https://api.gearset.com/public/*` via `axios`.

Architecture is small and clean: one entrypoint (`index.ts`, tool registration) and one client
(`lib/gearset-client.ts`, HTTP + types). There is no server, database, or persisted state.

## Overall assessment

The project is **well-organized and readable**, but I would **not recommend adopting it as-is**
for anything touching a production Salesforce org without addressing the items below. The
concerns are not exotic — they are the standard MCP + supply-chain + input-handling issues, plus
several places where the documentation claims protections the code does not implement.

**Bottom line:** usable for read-only experimentation in a trusted, non-production environment;
**needs hardening before it is pointed at production pipelines or given to an autonomous agent.**

## Highest-priority issues (fix before production use)

| # | Severity | Issue | Perspective |
|---|----------|-------|-------------|
| 1 | **High** | Known-vulnerable dependencies pinned in the lockfile (`axios` SSRF/prototype-pollution, `@modelcontextprotocol/sdk` cross-client data leak/DNS-rebinding/ReDoS). `npm audit` fails today. | Security |
| 2 | **High** | Path parameters (`jobId`, `pipelineId`, `environmentId`, `operationId`, `ciRunId`, …) are interpolated into request URLs with **no validation and no `encodeURIComponent`** — path-traversal / request-redirection risk from an LLM-supplied or malicious value. | Security / Senior Dev |
| 3 | **High** | **No MCP tool annotations.** State-changing tools (`start_ci_job`, `cancel_ci_job`, `cancel_unit_test_job`, `create/update_external_test_run`) are indistinguishable from read-only ones, so clients cannot gate destructive actions. An agent can trigger a production deployment with no guardrail. | Security / Gearset Dev |
| 4 | **Medium** | Errors are returned as normal text content **without `isError: true`**, and are double-wrapped (`Failed to X: Error: Gearset API error…`). Clients/agents cannot reliably tell success from failure. | Senior Dev |
| 5 | **Medium** | Docs claim protections that do not exist: "Implements rate limiting" (none), Zod ISO-date validation (none), Dependabot scanning (no `dependabot.yml`), and `.env.example` documents env vars the code never reads. | Senior Dev / PM |
| 6 | **Medium** | Sensitive audit payloads (anonymous **Apex source**, **debug logs**, user emails) are `JSON.stringify`'d wholesale into the model context with no minimization or opt-in. | Security / PM |

## Quick wins (low effort, high value)

- `npm audit fix` / bump `axios` ≥1.20.0 and `@modelcontextprotocol/sdk` ≥1.30.0.
- Wrap every path segment in `encodeURIComponent` and add a Zod format/`.min(1)` on ID inputs.
- Add tool annotations (`readOnlyHint`, `destructiveHint`) and set `isError: true` on failures.
- Fix the false/stale documentation (SECURITY.md version table lists 1.0.x/1.1.x but not 2.0.0;
  `.env.example`; `docs/development/audit-api-fixes.md` references tools/schemas that don't exist).
- Add `.github/dependabot.yml` and a SAST job (CodeQL) to CI; pin GitHub Actions to SHAs.
- Replace the vacuous tests with real HTTP-mocked tests of URL construction and error handling.

## Document index

- `01-security-engineer.md` — vulnerabilities, exploits, and fixes
- `02-senior-software-engineer.md` — code quality, correctness, testing, maintainability
- `03-gearset-developer.md` — API-integration correctness and Gearset-specific concerns
- `04-gearset-product-manager.md` — product, brand, compliance, and adoption concerns
- `05-findings-register.md` — consolidated, prioritized findings table with suggested fixes
