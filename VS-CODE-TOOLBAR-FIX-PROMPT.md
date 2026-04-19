# VS Code Agent Prompt — AeroNex Toolbar Button Wiring Fix

Copy-paste into your VS Code Copilot agent. It will restart the InfraOS portal and verify all toolbar buttons work.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory.

## What Changed

### Utility Header Toolbar — All 5 Buttons Wired (aeronex-infraos)

**File: `src/components/shell/utility-header.tsx`**

Previously all 5 toolbar icon buttons and the profile dropdown had no onClick handlers — they were purely decorative. Now they're all functional:

1. **System Diagnostics (Cog icon)** — Calls `GET /api/services`, shows toast with "X/Y services healthy"
2. **Support (LifeBuoy icon)** — Navigates to `/tenants/support`
3. **Notifications (Bell icon)** — Navigates to `/operations/notifications`
4. **Security (ShieldCheck icon)** — Navigates to `/security/cybersecurity`
5. **User Profile (N. Osei dropdown)** — Opens a dropdown menu with:
   - User info header (name, email, role)
   - My Account → `/security/my-account`
   - System Config → `/config/system`
   - Access Control → `/security/access`
   - Sign Out → `/api/auth/signout`

Additional changes:
- Added `useRouter` from Next.js
- Added `apiGet` import for the diagnostics API call
- Added toast state for showing diagnostics results
- Added outside-click handler to close profile dropdown
- ChevronDown rotates 180° when profile menu is open
- New `ProfileItem` component for dropdown menu items
- IconBtn now accepts optional `onClick` prop

## Your Tasks

### Step 1: Restart InfraOS portal
```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4102 -ErrorAction SilentlyContinue | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force -ErrorAction SilentlyContinue
cd aeronex-infraos
npm run dev
```
Wait for "Ready on http://localhost:4102"

### Step 2: Verify InfraOS compiles without errors
Check the terminal for any TypeScript compilation errors after startup.

### Step 3: Visual verification
Open http://localhost:4102 and log in (admin@aeronex.io / aeronex123). Then test each toolbar button:

1. **Cog icon (System Diagnostics)** — Click it → should show a toast at bottom-right like "Diagnostics: 12/13 services healthy"
2. **LifeBuoy icon (Support)** — Click it → should navigate to /tenants/support (Tenant Support page)
3. **Bell icon (Notifications)** — Click it → should navigate to /operations/notifications (Notification Center)
4. **Shield icon (Security)** — Click it → should navigate to /security/cybersecurity (Cybersecurity Layer)
5. **"N. Osei" profile button** — Click it → dropdown should appear with:
   - Name "N. Osei", email "admin@aeronex.io", role displayed
   - "My Account" → navigates to /security/my-account
   - "System Config" → navigates to /config/system
   - "Access Control" → navigates to /security/access
   - "Sign Out" → triggers sign out flow
   - Click outside the dropdown → it closes
   - ChevronDown arrow rotates when open

### Step 4: Also verify previous fixes still work
- **Command Palette (⌘K)** — Type "BRK" → tenant results with correct hrefs
- **Environment Switcher** — Switch to STAGE → tenant registry should filter
- **Tools → Keyboard Shortcuts** — Should open modal
- **Help → InfraOS Docs** — Should navigate to /help/docs

## Login Credentials
| Portal | URL | Email | Password |
|--------|-----|-------|----------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 |

## Troubleshooting
- If toolbar buttons don't respond: InfraOS portal didn't restart. Kill port 4102 and restart.
- If diagnostics toast shows "failed": API server may not be running. Check port 4103.
- If profile dropdown won't close: Click outside the dropdown area, not on another toolbar button.
```

---

Do NOT modify any source files. All changes are already in place. Just restart the InfraOS portal and verify.
