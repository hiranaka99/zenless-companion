# typecheck

Gives every project with a `tsconfig.*.json` a `typecheck` target that checks all of them. `tools/scripts/check-typecheck-coverage.mjs` fails for TypeScript files that none of them include.

Nx schedules projects in parallel. Keep the configs within a project sequential
and use one TypeScript checker per invocation. Running the library and spec
checks together would load much of the same source graph twice at peak.

The project-level `tsconfig.json` references group the configs for editors.
The check itself follows workspace paths into the imported libraries' source
with the consuming project's options. Switching to composite references
would require a declaration build before checking dependent projects and
would change which compiler options apply to imported source.
