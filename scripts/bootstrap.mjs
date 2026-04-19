#!/usr/bin/env node
/**
 * AeroNex workspace bootstrap.
 *
 * Idempotent — safe to re-run. Re-patches stale .env.local files so the
 * portals always point at the current API port / demo mode defaults.
 *
 *   1. Install deps in all four packages
 *   2. Copy .env.example -> .env where missing (fresh AUTH_SECRET)
 *   3. Copy .env.local.example -> .env.local in each portal and patch
 *      NEXT_PUBLIC_API_URL + NEXT_PUBLIC_DEMO_MODE
 *   4. Start Postgres via docker compose
 *   5. Generate Prisma client, push schema, run seed
 */
import { execSync } from "node:child_process";
import { existsSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const root = process.cwd();
const pkgs = ["aeronex-api", "aeronex-infraos", "aeronex-broker-terminal", "aeronex-client-terminal"];

const API_URL      = "http://localhost:4103";
const PORT_BROKER  = 4100;
const PORT_CLIENT  = 4101;
const PORT_INFRAOS = 4102;
const PORT_API     = 4103;

function run(cmd, cwd = root) {
  console.log(`\n\x1b[36m$ ${cmd}\x1b[0m  (${cwd.replace(root, ".")})`);
  execSync(cmd, { cwd, stdio: "inherit", shell: true });
}

function tryRun(cmd, cwd = root) {
  try { run(cmd, cwd); return true; } catch { return false; }
}

/** Copy {example} -> {target} if missing; then force-patch key=value pairs. */
function ensureEnv(dir, example, target, patches = {}) {
  const src = join(dir, example);
  const dst = join(dir, target);
  if (!existsSync(dst) && existsSync(src)) {
    copyFileSync(src, dst);
    console.log(`  → created ${dir.replace(root, ".")}/${target}`);
  }
  if (existsSync(dst) && Object.keys(patches).length) {
    let contents = readFileSync(dst, "utf8");
    for (const [k, v] of Object.entries(patches)) {
      const re = new RegExp(`^${k}=.*$`, "m");
      if (re.test(contents)) contents = contents.replace(re, `${k}=${v}`);
      else contents += (contents.endsWith("\n") ? "" : "\n") + `${k}=${v}\n`;
    }
    writeFileSync(dst, contents);
  }
}

// 1. Install deps
console.log("\n🛠  Installing dependencies (this can take a minute the first time)…");
for (const p of pkgs) run(`npm install`, join(root, p));
run(`npm install`); // root (concurrently)

// 2. API env — fresh AUTH_SECRET on first run
const apiDir = join(root, "aeronex-api");
const authSecret = randomBytes(32).toString("hex");
const allowedOrigin = `http://localhost:${PORT_BROKER},http://localhost:${PORT_CLIENT},http://localhost:${PORT_INFRAOS}`;
ensureEnv(apiDir, ".env.example", ".env", {
  AUTH_SECRET: `"${authSecret}"`,
  ALLOWED_ORIGIN: `"${allowedOrigin}"`,
});

// 3. Portal envs — patch API URL and DEMO_MODE so stale files from older ports are corrected
for (const portal of ["aeronex-infraos", "aeronex-broker-terminal", "aeronex-client-terminal"]) {
  ensureEnv(join(root, portal), ".env.local.example", ".env.local", {
    NEXT_PUBLIC_API_URL: API_URL,
    NEXT_PUBLIC_DEMO_MODE: "1",
  });
}

// 4. Postgres (best-effort — skip if docker isn't installed, demo mode still works)
console.log("\n🐘 Starting Postgres…");
const dockerOk = tryRun(`docker compose up -d`, apiDir);

if (dockerOk) {
  console.log("⏳ Waiting for Postgres to accept connections…");
  for (let i = 0; i < 30; i++) {
    try { execSync(`docker compose exec -T postgres pg_isready -U aeronex`, { cwd: apiDir, stdio: "ignore" }); break; }
    catch { execSync("node -e \"setTimeout(()=>{},1000)\"", { stdio: "ignore" }); }
  }

  // 5. Prisma push + seed — also best-effort
  tryRun(`npx prisma generate`, apiDir);
  tryRun(`npx prisma db push`, apiDir);
  tryRun(`npm run db:seed`, apiDir);
} else {
  console.log("\n\x1b[33m⚠  Docker not available — skipping Postgres + Prisma. Portals will still run in DEMO mode.\x1b[0m");
}

console.log(`
\x1b[32m✓ Bootstrap complete.\x1b[0m

  Start all four services with:
    \x1b[1mnpm run dev\x1b[0m

  Ports:
    · AeroNex API        http://localhost:${PORT_API}
    · Broker Terminal    http://localhost:${PORT_BROKER}
    · Client Terminal    http://localhost:${PORT_CLIENT}
    · InfraOS            http://localhost:${PORT_INFRAOS}

  Each portal starts in DEMO_MODE (no real login required). To enforce real
  auth against the API, set NEXT_PUBLIC_DEMO_MODE=0 in each portal's
  .env.local and restart.

  Seeded logins (password aeronex123):
    · admin@aeronex.io       → InfraOS
    · admin@halcyonfx.com    → Broker Terminal
    · trader@example.com     → Client Terminal
`);
