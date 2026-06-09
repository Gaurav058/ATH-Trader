# AeroNex Mobile — Preview Workflow

> Live shareable preview of the AeroNex Trader mobile client.
> Anyone with Expo Go installed can open this link on iPhone or Android.
> No App Store install, no LAN, no Mac required.

**Last published:** 2026-06-08 — Phase 6 v2 (all providers + root index redirect)

---

## The live link

**EAS dashboard (humans):**

https://expo.dev/accounts/athbusinesss-organization/projects/ath-client-trader/updates/4fd85c3e-c755-4be0-8659-a1c514f22927

**Direct Expo Go URL (paste into Expo Go on phone):**

```
exp://u.expo.dev/d81a42d1-3219-43f0-837c-cc41446166fc/group/4fd85c3e-c755-4be0-8659-a1c514f22927
```

**Project IDs (don't change between updates):**

- Expo project: `d81a42d1-3219-43f0-837c-cc41446166fc`
- Owner: `athbusinesss-organization`
- Slug: `ath-client-trader`
- Branch: `preview`

---

## 1. How to open it (recipient instructions)

### iPhone

1. App Store → install **Expo Go** (free, ~200 MB).
2. Open Camera app.
3. Scan the QR code at the EAS dashboard link above.
4. Tap the yellow **"Open in Expo Go"** banner.
5. Bundle downloads (~5–15 s on Wi-Fi, longer on cellular).

### Android

1. Play Store → install **Expo Go**.
2. Open Expo Go.
3. Tap **"Enter URL manually"** → paste the direct URL.
4. Tap Connect.

### Works from

- Cellular, public Wi-Fi, hotel, office, anywhere with internet.
- No same-network requirement.
- No iCloud/Apple ID login.
- No App Store submission.

---

## 2. What the recipient should see

| Step | Expected |
|------|----------|
| Expo Go opens | Splash with "ath-client-trader" |
| Bundle loads | Green debug banner at top: "DEBUG: All providers mounted" |
| App mounts | Dark login screen, AeroNex logo, "Sign in to AeroNex Trader", email field, red Continue button |
| Tap email field | iOS keyboard slides up; typing works |
| Tap Continue (with email) | "Network request failed" toast — expected until Phase 1 backend ships (`/api/auth/login-mobile`) |

If the recipient sees the green banner + login screen → **scaffold works end-to-end on their device.**

If they see something else → screenshot it, send to `#aeronex-mobile` Slack, AJ/GS/AJJU triage.

---

## 3. Publishing a new update (developer workflow)

Each time code changes:

```bash
cd /Users/gaurav/Documents/GitHub/ATH-Trader/aeronex-mobile-v2
npx eas-cli update --branch preview --message "describe what changed"
```

Choose `preview` when prompted for environment.

After `✔ Published!`:

1. Copy the new **Update group ID** from the output.
2. Update the **"Last published"** line at the top of this doc.
3. Update both links (dashboard + direct URL) with the new group ID.
4. Post the new direct URL to `#aeronex-mobile` Slack.

Recipients on the old bundle automatically pick up the new bundle on next app open (EAS Update polls `preview` branch and serves the latest).

---

## 4. Internal team distribution

### For AJ / GS / AJJU (backend engineers)

> "I've got the mobile scaffold live on Expo Go. Open this link on your iPhone with Expo Go installed: `[direct URL]`. You'll see the login screen. The Continue button hits `/api/auth/login-mobile` which we haven't shipped yet — that's the next thing. Spec is in `aeronex-mobile/MOBILE-ROADMAP.md` under Phase 1."

### For Rahmah Box stakeholders (broker)

> "Early preview of the AeroNex Trader mobile app. Install Expo Go from the App Store, then scan the QR at this URL: `[dashboard URL]`. The app shows our brand, login screen, and full navigation. We can't actually sign in yet — that's the next phase. The polish and final TestFlight build comes in week 5–6."

### For external partners (procurement, regulators)

> Don't share this link externally yet. Wait until the TestFlight build (Phase 6 of the roadmap, ~3 weeks out). TestFlight gives them a real signed iOS install instead of dev preview.

---

## 5. What's NOT in the preview yet (deliberate gaps)

- **Login actually works** — needs `/api/auth/login-mobile`, `/api/auth/lookup-realm`, `/api/auth/refresh-mobile`, `/api/auth/logout-mobile` on `aeronex-api`. Phase 1 backend.
- **Live quotes** — needs SSE auth working on mobile JWT. Phase 2.
- **Charts** — `lightweight-charts` MVP renders but only after login. TradingView Pro upgrade in Phase 5.
- **Push notifications** — `expo-notifications` initialized but `DevicePushToken` Prisma model + `/api/me/push-token` not built. Phase 4.
- **KYC document upload** — screen stubbed, camera capture wiring pending. Phase 3.
- **Deposits / withdrawals** — UI scaffolded, payment provider integrations pending. Phase 3.
- **Real JetBrainsMono fonts** — currently 0-byte stubs, system font fallback. Phase 5 polish.
- **Arabic RTL** — i18n keys present but Arabic translation file empty. Phase 4.

All gaps tracked in `aeronex-mobile/MOBILE-ROADMAP.md` (12-week phased plan).

---

## 6. Update history

| Date | Group ID | What changed |
|------|----------|--------------|
| 2026-06-08 | `4fd85c3e-c755-4be0-8659-a1c514f22927` | Phase 6 v2: all providers + root index redirect (current) |
| 2026-06-08 | `87eb85a6-630b-4199-a969-33a6264ad9d5` | Fix expo-router theme import for SDK 54 |
| 2026-06-08 | `4fac0a33-cdc0-414c-8a2c-3355ee572ecb` | Plan B SDK 54: fresh tabs scaffold |
| 2026-06-07 | `c7489a66-6ab5-43ca-a059-ab7d8118d902` | Plan B: fresh scaffold baseline (SDK 56 — incompatible) |
| 2026-06-07 | `bb5ddfbf-2570-44f6-a268-38ef9261844e` | Fix white screen: non-blocking fonts + login redirect (v1 scaffold) |
| 2026-06-07 | `4cd2b080-a3b8-407d-909f-db099f36213b` | Initial Phase 0 preview (v1 scaffold) |

---

## 7. Rollback

If a published update breaks something:

```bash
# List recent updates
npx eas-cli update:list --branch preview --limit 5

# Roll back by republishing a known-good commit
git checkout <good-commit-hash>
npx eas-cli update --branch preview --message "Rollback to <good commit>"
git checkout main
```

Or via the Expo dashboard:
- expo.dev → project → Updates → click any past update → "Republish to preview"

---

## 8. Promoting from preview to production

Once the preview is stable AND the TestFlight build ships (Phase 6+):

1. Create `production` branch on EAS:
   ```bash
   npx eas-cli branch:create production
   ```

2. Promote latest preview to production:
   ```bash
   npx eas-cli update --branch production --message "Promote preview -> production"
   ```

3. Production EAS Build (Phase 7):
   ```bash
   npx eas-cli build --platform ios --profile production
   npx eas-cli build --platform android --profile production
   ```

4. Submit to stores:
   ```bash
   npx eas-cli submit --platform ios
   npx eas-cli submit --platform android
   ```

5. After TestFlight + Play Console review (2–4 weeks for financial apps), public release.

---

## 9. Common operator commands

```bash
# Status check
npx eas-cli update:list --branch preview --limit 1

# View the project on Expo dashboard
open https://expo.dev/accounts/athbusinesss-organization/projects/ath-client-trader

# Start LAN dev mode (for debugging — surfaces errors as red overlays)
cd /Users/gaurav/Documents/GitHub/ATH-Trader/aeronex-mobile-v2
npx expo start --clear

# Start tunnel dev mode (for testing on real device not on same network)
npx expo start --tunnel --clear
```

---

## 10. Contact

- Mobile lead: Gaurav (`athbusinesslive@gmail.com`)
- Backend: AJ / GS / AJJU
- Slack channel: `#aeronex-mobile`
- Project ID: `d81a42d1-3219-43f0-837c-cc41446166fc`
