---

name: maintain-agent
description: Add, audit, fix or update playable Zenless Zone Zero Agents in the Zenless Companion codebase. Covers skill multipliers, Core and Mindscape formulas, team synergies, Optimize, UI, assets, imports and release changes. Use for development work, not player build advice or AI agent configuration.
---

# Maintain a Zenless Companion Agent

Work in the requested Companion checkout. Read its AGENTS.md and applicable directory instructions. Resolve the display name to a CharacterKey and stable game ID. Use the repository root for project commands and this skill's own directory for bundled references and scripts. In a checkout without the proposed feature, report the gap rather than assuming it exists.

## Choose the scope

- **Add a released Agent** — follow the full [implementation guide](references/implementation.md). Use one existing Agent with similar mechanics to locate integration points. Verify each mechanic independently.
- **Audit** — keep the checkout read-only. Compare the kit, code and tests, then report discrepancies with code locations, evidence and recommended regressions. Skip generators and fixes unless requested.
- **Fix or update** — reproduce the discrepancy, cover the failing case, change the narrowest responsible layer, then test affected consumers. A focused multiplier fix does not require reworking the whole Agent.
- **Update a release** — compare the previous and requested data revisions by ID. Include changed kits, shared formula consumers and older Agents affected by new triggers. Distinguish renames from additions. Preserve saved keys and targets.

## Establish evidence

Follow the [evidence and interaction checks](references/evidence.md) for kit work. Pin the version, cite source files and lines, and keep unresolved behavior explicit. If one detail cannot be verified, continue independent work. Never fill gaps with plausible values or another Agent's behavior.

Run the bundled structural check from the checkout root before and after relevant changes. Substitute the absolute path of this skill and the internal key. Use multiple keys or `--all` for a release.

```sh
node "<skill-directory>/scripts/check-agent.mjs" Sunna
```

Read REVIEW notes even on success. Exit 1 indicates structural findings, 2 an incomplete run. A missing key before adding an Agent is expected. The checker reads files without executing project code. It can identify missing wiring and stale generated data. It cannot certify formula correctness or synergy coverage.

## Finish

For an addition or full audit, account for identity and assets, every skill family, Core, Additional Ability, Mindscapes, applicable Potential, team effects in both directions, Optimize and Search, upgrade planning, UI and import compatibility. For a narrow change, cover the affected subset. Follow the [verification steps](references/implementation.md#verify) for the surfaces touched.

Report each relevant area as **verified**, **partial**, **unsupported** or **unresolved**, with evidence, test results and concrete remaining gaps. Explain how each gap affects players. Preserve an existing coverage record when the checkout has one. Otherwise put the record in the response. Leave unrelated changes, player databases and publication decisions alone.
