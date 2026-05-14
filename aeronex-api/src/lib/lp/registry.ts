/**
 * LP adapter registry — keyed by `providerKey`.
 *
 * Lifecycle: `ensureLpRegistry()` (in `./runtime`) seeds the built-ins on first
 * call so import-time side effects stay contained. Add new adapters in
 * `./providers/*` and wire them in `ensureLpRegistry`.
 */
import type { LpAdapter } from "@/lib/lp/adapter";

const registry = new Map<string, LpAdapter>();

export function registerLpAdapter(adapter: LpAdapter) {
  registry.set(adapter.key, adapter);
}

export function hasLpAdapter(providerKey: string) {
  return registry.has(providerKey);
}

export function getLpAdapter(providerKey: string): LpAdapter {
  const adapter = registry.get(providerKey);
  if (!adapter) {
    throw new Error(`Unknown LP adapter: ${providerKey}`);
  }
  return adapter;
}

export function listLpAdapters() {
  return [...registry.values()].map((adapter) => adapter.getCapabilities());
}

/** Test-only — never call from runtime code. */
export function _resetLpRegistryForTests() {
  registry.clear();
}
