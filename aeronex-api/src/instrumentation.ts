import { validateEnvironment } from "@/lib/env-guard";

export function register() {
  // Run environment validation on server startup
  validateEnvironment();
}
