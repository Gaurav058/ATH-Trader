# VS Code Agent Prompt — AeroNex Search Bar & Settings Button Fix

Copy-paste into your VS Code Copilot agent. Restart the InfraOS portal and verify.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory.

## What Changed

### Bug 1: Search Bar Was Disconnected from Command Palette

**Root cause:** The search bar in the utility header called `setCmdOpen(true)` on the shell context, but the `CommandPalette` component had its own local `useState(false)` for `open`. The palette only responded to the ⌘K keyboard shortcut — clicking the search bar did nothing.

**Fix:** `command-palette.tsx` now reads `cmdOpen` / `setCmdOpen` from the shell context instead of local state. This means:
- Clicking the search bar → `setCmdOpen(true)` → palette opens
- Pressing ⌘K → `setCmdOpen(!cmdOpen)` → palette toggles
- Edit menu → Find Tenant → `setCmdOpen(true)` → palette opens
- Tools menu → Command Palette / Global Search → `setCmdOpen(true)` → palette opens
- All routes to open the palette now work through the same shared state.

**File: `aeronex-infraos/src/components/shell/command-palette.tsx`**
- Replaced local `open`/`setOpen` with `cmdOpen`/`setCmdOpen` from `useShell()`
- Added import for `useShell` from shell-context
- All internal references (`open` → `cmdOpen`, `setOpen` → `setCmdOpen`)

### Bug 2: Settings (Cog) Button Had No Navigation

**Root cause:** The Cog icon button in the utility header ran an async `apiGet("/api/services")` call to show diagnostics in a toast, but the user expected it to navigate to the Settings page. The async API call may also have been failing silently.

**Fix:** Changed the Cog button to navigate to `/config/system` (Configuration System page) on click. Diagnostics are still available via Control Panel → System Diagnostics in the command menu.

**File: `aeronex-infraos/src/components/shell/utility-header.tsx`**
- Cog onClick: `router.push("/config/system")` instead of async API call
- Removed unused `apiGet` import and toast state

## Your Tasks

### Step 1: Restart InfraOS portal
```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4102 -ErrorAction SilentlyContinue | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force -ErrorAction SilentlyContinue
cd aeronex-infraos
npm run dev
```
Wait for "Ready on http://localhost:4102"

### Step 2: Check for TypeScript compilation errors
Watch terminal output. The `useShell()` import in command-palette.tsx must resolve correctly.

### Step 3: Visual verification
Open http://localhost:4102 and log in (admin@aeronex.io / aeronex123).

#### Search Bar Tests:
1. **Click the search bar** in the top center of the header → Command Palette should open with search input focused
2. **Type "BRK"** → Should show tenant search results with Building icon
3. **Click a result** → Should navigate to `/tenants/BRK-xxxx`
4. **Press ESC** → Palette closes
5. **Press ⌘K (Ctrl+K)** → Palette opens again
6. **Edit menu → Find Tenant** → Palette opens
7. **Tools menu → Command Palette** → Palette opens
8. **Tools menu → Global Search** → Palette opens

#### Settings Button Tests:
9. **Click the Cog icon** (first icon on right side of header) → Should navigate to `/config/system` (Configuration System page with tier table)
10. **Verify the page loads** with "Configuration System" title and the 6-tier table

#### Other Toolbar Buttons (should still work):
11. **LifeBuoy icon** → navigates to /tenants/support
12. **Bell icon** → navigates to /operations/notifications
13. **Shield icon** → navigates to /security/cybersecurity
14. **N. Osei dropdown** → opens profile menu with My Account, System Config, Access Control, Sign Out

## Login Credentials
| Portal | URL | Email | Password |
|--------|-----|-------|----------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 |

## Troubleshooting
- If clicking search bar does nothing: InfraOS didn't restart / hot reload didn't pick up changes. Kill port 4102 and restart.
- If palette opens but search returns errors: API server (4103) must be running.
- If Cog button does nothing: Check browser console for navigation errors.
```

---

Do NOT modify any source files. All changes are already in place. Just restart the InfraOS portal and verify.
