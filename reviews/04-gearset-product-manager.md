# Gearset Product Manager Review

Perspective: product, brand, positioning, compliance, and adoption risk — as if evaluating this
community project's impact on Gearset customers and the Gearset brand.

---

## Positioning & brand

### PM-1 (Medium) — Third-party use of the "Gearset" name
The package (`@jaredbt/mcp-server-gearset`), repo, tool names, and keywords (`gearset`,
`salesforce`) all lean on Gearset's brand. The README carries a clear **"unofficial, not affiliated
/ endorsed / supported"** disclaimer, which is the right call and is repeated in `SECURITY.md` and
`CONTRIBUTING.md`. ✅ From a brand standpoint, the remaining risk is that customers may still assume
official support, and that a security incident in this server could be attributed to Gearset.
*Recommendation:* keep the disclaimer prominent; ensure Gearset's own guidance references only
official tooling; confirm the naming aligns with Gearset's trademark policy.

### PM-2 (Low) — Provenance / maintainership signals
`author` is a personal address (`jared@apollo.io`), the homepage points to `github.com/jaredbt`,
yet this copy lives under `bobs-dev-attic`. For anyone adopting it, the chain of custody is muddy.
For a tool that holds a privileged API token, provenance matters. *Recommendation:* document the
canonical upstream, publish signed releases, and state the maintenance status honestly (the README
already says "volunteer basis" — good).

---

## Trust, safety & compliance (customer-facing)

### PM-3 (High, product risk) — Autonomous agents can trigger production deployments
The headline product risk: this server lets an AI assistant **start and cancel CI jobs** and write
test results. Without destructive-action annotations or a read-only mode (see Security SEC-3), a
customer wiring this into an agent could have a hallucinated or prompt-injected instruction kick off
a real deployment to production Salesforce. That is a reputational event for both the project and,
by association, Gearset. *Recommendation:* ship a **read-only-by-default** posture, require explicit
opt-in + host confirmation for mutating tools, and document the risk plainly.

### PM-4 (Medium) — Data governance / privacy of audit egress
Audit and metrics tools push potentially regulated data (Apex source, debug logs, user emails, PR
content) into an LLM — often a third-party model provider. Gearset customers in regulated industries
(finance, health) have contractual data-residency and DLP obligations. *Recommendation:* data
minimization by default, an explicit opt-in for sensitive fields, and a short "what data leaves your
environment" section so customers can complete their own risk assessment. (See Security SEC-5.)

### PM-5 (Medium) — Security policy is inaccurate, which undermines trust
`SECURITY.md` lists supported versions **1.0.x / 1.1.x** and marks 0.1.x unsupported — but the
shipping version is **2.0.0**, which appears **nowhere** in the table. It also claims Dependabot
scanning that isn't configured. A security policy that is visibly wrong reduces confidence in the
project's security posture. *Recommendation:* correct the version table to cover 2.x, and make the
"automated scanning" claim true by adding the config (see Security SEC-6).

### PM-6 (Low) — Support expectations
Support model is clearly stated: issues to GitHub, Gearset product issues to Gearset, best-effort
volunteer maintenance. This is well handled and sets correct expectations. ✅

---

## Adoption & value

### PM-7 (Info) — Clear value proposition, good docs surface
The README is thorough: per-tool parameters, the async operation pattern, setup for Claude Desktop
and Warp, rate-limit guidance, and troubleshooting. For a community project this is above average
and lowers adoption friction. The DORA-metrics framing (deployment frequency, lead time, CFR, MTTR)
is a genuine draw for engineering leaders.

### PM-8 (Low) — Feature gaps that will generate support tickets
- `list_ci_jobs` doesn't work (throws) — users will file "it's broken" issues.
- Documented env vars (`DEBUG`, `API_TIMEOUT`) do nothing — same.
- No throttling means users will hit Gearset rate limits and blame the tool (or Gearset).

Closing these removes the most likely sources of confusion and of misattributed blame to Gearset.

---

## PM summary & recommendation
Strong concept and presentation; the disclaimers and support framing are handled responsibly. The
product-level blockers are **(1) unguarded destructive actions** and **(2) unbounded sensitive-data
egress**, both of which carry brand-adjacent risk for Gearset. Correcting the inaccurate security
policy and the non-functional advertised features would materially improve trust. I would gate any
"recommended for production / customer use" messaging on read-only-by-default, tool annotations, the
dependency fixes, and an honest data-egress statement.
