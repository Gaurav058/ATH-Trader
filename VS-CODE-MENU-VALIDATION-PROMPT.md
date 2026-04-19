# VS Code Agent Prompt — AeroNex Menu Bar Complete Validation

Copy-paste into your VS Code Copilot agent. Restart servers and verify every single menu item across all 6 dropdowns works.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory.

## What Changed

6 previously non-functional menu items have been fixed. Every item across all 6 menu dropdowns (File, Edit, View, Control Panel, Tools, Help) now has real functionality.

### Fixes Applied

#### 1. Import Tenant Config (File menu)
**Before:** Toast only — "Import dialog — paste tenant config JSON"
**After:** Opens a real modal dialog with:
- JSON textarea with placeholder showing the expected format
- Validates required fields (id, name, legalEntity, region)
- Calls `POST /api/tenants` to create the tenant
- Shows success/error toast

#### 2. Switch Environment (File menu)
**Before:** BUG — set env to "STAGING" which is not a valid value (PROD/STAGE/DEV)
**After:** Cycles through PROD → STAGE → DEV → PROD correctly

#### 3. Clear Filters (Edit menu)
**Before:** Toast only — "All filters cleared"
**After:** Dispatches `infraos:clear-filters` custom event + clears URL search params + toast

#### 4. Reset Layout (Edit menu)
**Before:** Toast only — "Layout reset to default"
**After:** Removes compact/comfortable CSS classes + closes drawer + unpins ribbon + toast

#### 5. Pin Environment Ribbon (View menu)
**Before:** Toast only — "Environment ribbon pinned"
**After:** Toggles `ribbonPinned` state in shell context. When pinned:
- Environment badge in utility header shows "PROD · pinned" with bold + shadow
- Clicking again unpins ("Environment ribbon unpinned")

#### 6. AI Troubleshooting Assistant (Control Panel menu)
**Before:** Toast only — "AI Troubleshooting Assistant launched"
**After:** Opens a diagnostic panel with:
- Text input for describing the issue
- "Diagnose" button that runs real API calls (GET /api/services + GET /api/tenants)
- Shows service health, feed provider status, LP health
- Detects tenant-specific issues if tenant ID/name is in the query
- Quick-action buttons: "Check All Services", "Feed Status", "LP Health"
- Generates actionable suggestions

### Files Modified
- `aeronex-infraos/src/components/shell/command-menu.tsx` — Added 3 dialog states, fixed switchEnv cycle, wired clearFilters/resetLayout/pinRibbon, added Import/AI modals, added `runAiDiag()` function
- `aeronex-infraos/src/components/shell/shell-context.tsx` — Added `ribbonPinned` / `setRibbonPinned` to shell state
- `aeronex-infraos/src/components/shell/utility-header.tsx` — Reads `ribbonPinned` to show pinned visual state on env badge

## Your Tasks

### Step 1: Restart both servers
```powershell
# Restart API
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4103 -ErrorAction SilentlyContinue | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force -ErrorAction SilentlyContinue
cd aeronex-api
npm run dev

# Restart InfraOS
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4102 -ErrorAction SilentlyContinue | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force -ErrorAction SilentlyContinue
cd aeronex-infraos
npm run dev
```

### Step 2: Check for compilation errors
Watch terminal output for TypeScript errors. The new `ribbonPinned` prop must be available in shell-context.

### Step 3: Validate EVERY menu item
Open http://localhost:4102 and log in (admin@aeronex.io / aeronex123). Test each item:

#### FILE MENU (5 items)
| # | Item | Expected Behavior | How to Verify |
|---|------|-------------------|---------------|
| 1 | New Tenant | Navigate to /tenants/registry | URL changes |
| 2 | Import Tenant Config | Opens import dialog with JSON textarea | Modal appears; paste `{"id":"BRK-9999","name":"Test Import","legalEntity":"Test Corp","region":"EU"}` and click Import → toast shows success |
| 3 | Export Registry | Downloads tenant-registry.json file | JSON file downloads to browser |
| 4 | Switch Environment | Cycles PROD → STAGE → DEV → PROD | Click repeatedly, toast shows correct next env |
| 5 | Sign Out | Triggers sign out flow | Redirects to sign out page |

#### EDIT MENU (4 items)
| # | Item | Expected Behavior | How to Verify |
|---|------|-------------------|---------------|
| 6 | Find Tenant | Opens Command Palette | ⌘K palette appears |
| 7 | Bulk Update | Navigate to /tenants/registry | URL changes |
| 8 | Clear Filters | Clears URL params + shows toast | If on a page with ?params, they're removed |
| 9 | Reset Layout | Resets compact/comfortable + closes drawer | If compact mode was active, text returns to normal size |

#### VIEW MENU (4 items)
| # | Item | Expected Behavior | How to Verify |
|---|------|-------------------|---------------|
| 10 | Pin Environment Ribbon | Toggles pin state | Env badge in header shows "PROD · pinned" with bold text; click again to unpin |
| 11 | Pin Right Drawer | Toggles right drawer | Drawer panel opens/closes on right side |
| 12 | Compact Density | Adds compact CSS class | Text/spacing gets tighter |
| 13 | Comfortable Density | Adds comfortable CSS class | Text/spacing gets wider |

#### CONTROL PANEL MENU (10 items)
| # | Item | Expected Behavior | How to Verify |
|---|------|-------------------|---------------|
| 14 | Tenant State Control | Navigate to /tenants/registry | URL changes |
| 15 | Maintenance Mode | Calls POST /api/actions → toast | Toast: "Tenant BRK-1001 set to RESTRICTED" |
| 16 | Module Enable/Disable | Navigate to /config/flags | URL changes |
| 17 | Feed Failover | Navigate to /trading/feed-bridge | URL changes |
| 18 | Re-sync Jobs | Calls GET /api/services → toast | Toast: "Sync complete — X/Y services running" |
| 19 | Trigger Invoice Run | Navigate to /operations/billing | URL changes |
| 20 | Revalidate Domain/SSL | Navigate to /tenants/domain | URL changes |
| 21 | Security Review | Navigate to /security/cybersecurity | URL changes |
| 22 | System Diagnostics | Calls GET /api/services → toast | Toast: "Diagnostics: X/Y services healthy" |
| 23 | AI Troubleshooting | Opens AI diagnostic panel | Modal with input; type "system health check" → click Diagnose → shows service/feed/LP health |

#### TOOLS MENU (4 items)
| # | Item | Expected Behavior | How to Verify |
|---|------|-------------------|---------------|
| 24 | Command Palette | Opens ⌘K palette | Palette appears with search input |
| 25 | Global Search | Opens ⌘K palette | Same as above |
| 26 | Keyboard Shortcuts | Opens shortcuts modal | Modal with keybinding list appears |
| 27 | Open Terminal Notes | Opens notes modal | Modal with textarea appears; text persists across opens |

#### HELP MENU (4 items)
| # | Item | Expected Behavior | How to Verify |
|---|------|-------------------|---------------|
| 28 | InfraOS Docs | Navigate to /help/docs | Documentation hub page loads |
| 29 | Ecosystem Constitution | Navigate to /help/constitution | 7 principles page loads |
| 30 | Release Notes | Navigate to /help/release-notes | Version history page loads |
| 31 | Contact Engineering | Navigate to /help/contact | Escalation matrix page loads |

### Step 4: Report results
Report which items pass/fail in a summary table. All 31 items should be functional.

## Login Credentials
| Portal | URL | Email | Password |
|--------|-----|-------|----------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 |

## Troubleshooting
- If shell-context TypeScript error about `ribbonPinned`: Server didn't restart. Kill port 4102 and restart.
- If Import dialog POST returns 400: The JSON must include `id` (format BRK-XXXX), `name`, `legalEntity`, `region`.
- If AI Troubleshooting shows "Diagnostics failed": API server (4103) is not running.
- If Switch Environment toast shows "STAGING": Old code cached. Hard-restart the InfraOS server.
```

---

Do NOT modify any source files. All changes are already in place. Just restart servers and verify all 31 items.
