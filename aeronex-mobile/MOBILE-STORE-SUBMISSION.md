# App Store + Play Store Submission Checklist

Financial apps go through **enhanced review**. Plan ~2-4 weeks per store, sometimes longer if the reviewer requests changes.

## Apple App Store (iOS)

### Apple Developer Program
- [ ] Enroll the legal entity (Rahmah Box LLC or whichever umbrella) at https://developer.apple.com — $99/year
- [ ] D-U-N-S number for organization enrollment (takes 1-2 weeks if you don't have one)
- [ ] Two-factor auth on the team's Apple ID

### Provisioning + signing
- [ ] Create iOS Distribution Certificate
- [ ] Create App ID `com.aeronextech.client`
- [ ] Enable capabilities: Push Notifications, Associated Domains, Sign In with Apple (optional)
- [ ] Provisioning profile for App Store distribution
- [ ] EAS Build handles signing automatically — run `eas credentials` to import or generate

### App Store Connect setup
- [ ] Create new app: name "AeroNex Trader", bundle ID `com.aeronextech.client`
- [ ] Primary category: Finance
- [ ] Subcategory: Investing
- [ ] Languages: English, Arabic
- [ ] Privacy policy URL: must be accessible from the listing AND in-app
- [ ] App Privacy questionnaire (every data category)
- [ ] App review information: demo account, contact, notes for reviewer

### Demo account for reviewer
**Critical:** App Store reviewers cannot sign up; you must give them a working account. Create:
- Email: `apple-reviewer@aeronextech.com` (alias forwards to ops)
- Pre-approved KYC (BASIC tier)
- $10,000 demo balance
- Sample positions visible

Include in App Review Information:
```
Demo credentials:
  Email: apple-reviewer@aeronextech.com
  Password: <provide securely via App Store Connect, not chat>

Notes:
  - This is a regulated financial trading platform
  - The reviewer account is a demo with no real money risk
  - All real customers complete KYC; the reviewer account is pre-approved
  - SMS/email 2FA may trigger; codes deliverable to support@aeronextech.com
```

### Screenshots (required sizes)
- [ ] 6.7" iPhone — 1290×2796 (iPhone 15 Pro Max)
- [ ] 6.5" iPhone — 1284×2778 (iPhone 11 Pro Max)
- [ ] 5.5" iPhone — 1242×2208 (iPhone 8 Plus)
- [ ] iPad 12.9" — 2048×2732 (if iPad supported — currently not)
- 5 screenshots minimum per size, 10 maximum

### App Store metadata
- [ ] Promotional text (max 170 chars, updateable without re-review)
- [ ] Description (max 4000 chars)
- [ ] Keywords (max 100 chars, comma-separated)
- [ ] Support URL
- [ ] Marketing URL
- [ ] Copyright text
- [ ] Age rating questionnaire (likely 17+ for financial trading)

### Compliance declarations
- [ ] Export Compliance: app uses encryption only via Apple/standard libs → exempt
- [ ] Content Rights: confirm we own or have license for all content
- [ ] Advertising Identifier (IDFA): we don't use it
- [ ] Sign in with Apple: REQUIRED if any other social login is offered (currently only email/password — exempt for now; add Apple Sign In if we add Google login later)
- [ ] Financial services compliance: provide regulatory licenses if asked (broker license from relevant jurisdiction)

### Submission
- [ ] EAS Build production profile builds the IPA
- [ ] EAS Submit uploads to App Store Connect
- [ ] In App Store Connect, set version to "Ready for Review"
- [ ] Submit

### Common rejection reasons (avoid)
1. **Demo creds don't work** — test them right before submit
2. **No privacy policy URL** — must be a real, accessible page
3. **Missing in-app KYC explanation** — reviewers reject if camera permission is requested without explaining KYC need
4. **Web-wrapper detection** — financial app reviewers reject web wrappers; ours is native React Native so OK
5. **External payment links** — Apple takes 30% of in-app purchases; financial transfers (deposits/withdrawals) are EXEMPT under guideline 3.1.5(a) for "real-world" services. Reference this guideline if challenged.

---

## Google Play Store (Android)

### Play Console
- [ ] Pay $25 one-time developer registration
- [ ] Identity verification (D-U-N-S number again, can use the same one as Apple)
- [ ] Set up Merchant Account (only required if charging — we're not)

### App signing
- [ ] Enable Play App Signing (Google manages the upload key)
- [ ] EAS Build handles key generation and uploads via EAS Submit

### Play Console listing
- [ ] App name: "AeroNex Trader"
- [ ] Default language: English (US)
- [ ] Add Arabic (Saudi Arabia or UAE region) translation
- [ ] Category: Finance
- [ ] Tags: Investing, Trading
- [ ] Privacy policy URL: same as iOS
- [ ] Data safety form — declare every data type collected:
  - Personal info: email, name, phone
  - Financial info: account balance, transactions
  - KYC documents (sensitive!)
  - Device IDs (push tokens)
- [ ] Permissions justification: USE_BIOMETRIC, CAMERA, etc.

### Screenshots (required sizes)
- [ ] Phone — 1080×1920 minimum, 16:9 or 9:16 ratio (use same captures as 6.5" iPhone scaled)
- [ ] 7-inch tablet — 1024×600 minimum (currently not optimized but Play wants them)
- [ ] 10-inch tablet — 1280×800 minimum
- [ ] Feature graphic — 1024×500
- [ ] Hi-res icon — 512×512

### Testing tracks
- [ ] Internal Testing — for the 20 beta testers (no review needed)
- [ ] Closed Testing — broader beta with up to 200 testers (review takes 1-3 days)
- [ ] Open Testing — public beta if desired
- [ ] Production — final release

### Content rating
- [ ] Complete IARC questionnaire — Trading app likely rates "Everyone" or "Teen" depending on real-money disclosure

### Demo account
- [ ] Same as iOS but a different email: `google-reviewer@aeronextech.com`
- [ ] Include in "Testing instructions" in Play Console

### Financial services policy
- Google's policy for financial apps requires:
  - Working consumer support contact
  - Adequate disclosure of fees + risks
  - Compliance with relevant local laws (Dubai SCA, etc.)
- [ ] Have your legal team review the listing copy against Google's [Financial Services policy](https://support.google.com/googleplay/android-developer/answer/9876821)

### Submission
- [ ] `eas submit --platform android --profile production`
- [ ] Play Console → Production → Create new release → upload AAB (or trust EAS Submit)
- [ ] Review the release notes
- [ ] Roll out to 5% first (staged rollout), then 25%, then 50%, then 100% over 2 weeks
- [ ] Monitor Vitals dashboard (ANR rate, crashes, install/uninstall ratio)

---

## Post-launch

### Crash + ANR monitoring
- Sentry dashboards for both platforms
- Set alert: crash-free sessions < 99.0% triggers Slack ping

### User reviews
- Respond to every 1-star review within 24h
- Common pattern: users assume the app is broken when the actual problem is their broker account is restricted

### Version management
- Bug fixes ship via EAS Update (OTA, no review)
- Native code changes require new EAS Build + store submission
- Cadence: monthly minor version (1.1, 1.2), quarterly major (2.0)

### Compliance
- Keep regulatory licenses up to date — store reviewers may re-check
- If we add a new tenant (broker), update store listing to reflect new licensing if cross-jurisdictional
