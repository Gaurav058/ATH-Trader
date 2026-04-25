# SURGICAL FIXES APPLIED
Series: FINAL_ZERO_ERROR_VALIDATION_2026-04-24

Total edits: 3 line-level changes across 2 files in `aeronex-api/scripts/`.
Application source code touched: 0.
Runtime behaviour affected: 0.

---

## Fix 1 — `aeronex-api/scripts/clean-host-staging-probe.ts` (add module marker)

### Failing check
```
tsc --noEmit → TS2393: Duplicate function implementation at line 29.
```

### Root cause
File had no top-level `import`/`export`; TypeScript treated it as a global script under the `**/*.ts` include. The top-level `async function run()` collided with the identical identifier in `twelve-only-negative-test.ts`.

### File / module
`aeronex-api/scripts/clean-host-staging-probe.ts`

### Fix
Inserted `export {};` directly after the file header to mark the file as an ES module, giving it an isolated scope.

```diff
  * Run from aeronex-api/ with tsx.
  */
+export {};
 const env = process.env as Record<string, string | undefined>;
```

### Revalidation
`npx tsc --noEmit` on aeronex-api → exit 0. `npx tsx scripts/clean-host-staging-probe.ts` continues to run (no behavioural change).

---

## Fix 2 — `aeronex-api/scripts/clean-host-staging-probe.ts` (property path drift)

### Failing check
```
TS2339: Property 'providerKey' does not exist on type
  '{ adapter: MarketDataProviderAdapter; runtime: MarketDataProviderRuntimeContext; fallback: boolean; configuredProvider: FeedProviderRecord | null; }'
TS2339: Property 'credentialValue' does not exist on the same type.
```

### Root cause
`resolveConfiguredMarketDataRuntime` was refactored to return `{ adapter, runtime, fallback, configuredProvider }`. The script was still reading `rt.providerKey` / `rt.credentialValue` from the old flat shape. Those two fields now live on `rt.runtime`.

### File / module
`aeronex-api/scripts/clean-host-staging-probe.ts`, line 63.

### Fix
```diff
-    console.log(JSON.stringify({ test: "BRK-1001 PROD runtime resolves", providerKey: rt.providerKey, credentialResolved: !!rt.credentialValue }));
+    console.log(JSON.stringify({ test: "BRK-1001 PROD runtime resolves", providerKey: rt.runtime.providerKey, credentialResolved: !!rt.runtime.credentialValue }));
```

Functionally equivalent — still logs the same two facts, just reading from the correct nested path.

### Revalidation
`npx tsc --noEmit` on aeronex-api → exit 0.

---

## Fix 3 — `aeronex-api/scripts/twelve-only-negative-test.ts` (add module marker)

### Failing check
```
TS2393: Duplicate function implementation at line 29.
```

### Root cause
Same as Fix 1 — no top-level `import`/`export`, sharing global scope with clean-host-staging-probe.

### File / module
`aeronex-api/scripts/twelve-only-negative-test.ts`

### Fix
```diff
  * Run from aeronex-api/ with tsx.
  */
+export {};
 (process.env as Record<string, string>).NODE_ENV = "production";
```

### Revalidation
`npx tsc --noEmit` on aeronex-api → exit 0.
`npx tsx scripts/twelve-only-negative-test.ts` → 5/5 tests still pass:

```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```

---

## Why no application code was touched
All three errors originated in `aeronex-api/scripts/`, which is a tooling folder — not shipped to Next.js runtime, not imported by any app route. Application code (`aeronex-api/src/**`, the three terminal `src/**` trees) was entirely clean of type errors before any intervention this pass. The fixes were strictly for the strict `tsc --noEmit` zero-error gate.

## Runtime impact
Zero. PM2 ↺=1 unchanged. No app restart was needed.

## Rules respected
- Did not redesign architecture ✓
- Did not add new features ✓
- Did not modify runtime code ✓
- Preserved Twelve-only policy ✓
- Preserved no-seed / no-mock policy ✓
- Preserved Broker OS / InfraOS boundaries ✓
- Fixed only the exact failing points ✓
- Revalidated after every fix ✓
