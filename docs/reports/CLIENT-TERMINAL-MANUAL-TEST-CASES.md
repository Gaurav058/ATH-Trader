# CLIENT TERMINAL MANUAL QA TEST CASES
**Date**: April 19, 2026  
**Tester Role**: Senior Manual QA Engineer  
**Platform**: Client Terminal (http://localhost:4101)  

---

## PRE-TEST CHECKLIST

- [ ] All services running (Client, API, Broker OS)
- [ ] Test account exists and has trading permissions
- [ ] Chrome DevTools open (F12)
- [ ] Network tab active to monitor API calls
- [ ] Console tab active to check for errors
- [ ] Test database has live quote data
- [ ] Clear localStorage: `localStorage.clear()`
- [ ] Fresh page load: Ctrl+Shift+R (hard reload)

---

## TEST CASE 1: TRADE TICKET SUBMISSION → IMMEDIATE REFRESH

**Objective**: Verify bottom-tabs refresh without manual reload after trade ticket submission

**Setup**:
1. Open Client Terminal
2. Click on "XAUUSD" in Market Watch
3. Verify trade ticket appears with quote (Bid/Ask populated)

**Steps**:
1. Keep Console open, watch for `CustomEvent: trades-created` message
2. Set Volume to `0.10` (or any valid number)
3. Click "BUY" button
4. **Immediately** watch bottom-tabs "Positions" tab
5. Do NOT refresh the page
6. Wait max 3 seconds

**Expected Result**:
- [ ] Trade submits (Network tab shows POST 201)
- [ ] Success toast appears with trade details
- [ ] Trade ticket closes automatically
- [ ] "Positions" tab updates and shows the new trade
- [ ] Trade displays correct symbol (XAUUSD), side (BUY), volume (0.10)
- [ ] No "NaN" appears in any field
- [ ] No console errors

**Fail Condition**:
- Trade doesn't appear in Positions after 5 seconds
- Trade appears but with NaN in any field
- Console shows errors
- Manual reload required to see trade

---

## TEST CASE 2: ONE-CLICK BUY/SELL → IMMEDIATE REFRESH

**Objective**: Verify bottom-tabs refresh after one-click trading button

**Setup**:
1. Go to "View" menu (or shell toolbar)
2. Enable "One-Click Trading" toggle
3. Market Watch now shows BUY/SELL buttons per row

**Steps**:
1. Click "BUY" button on EURUSD row
2. Watch bottom-tabs "Positions" tab (do not refresh page)
3. Wait max 3 seconds
4. Repeat with "SELL" button on different symbol
5. Watch "Positions" tab again

**Expected Result**:
- [ ] First trade created and appears in Positions within 3s
- [ ] Toast confirms "BUY EURUSD · 0.10 lots"
- [ ] Second trade created and appears immediately
- [ ] Both trades visible in same tab
- [ ] No manual reload required
- [ ] No console errors

**Fail Condition**:
- Trade doesn't appear after 5 seconds
- Toast shows but trade missing from tabs
- Duplicate trades appear
- Manual reload required

---

## TEST CASE 3: RELOAD CONFIRMS BACKEND TRUTH

**Objective**: Verify traded data persists through page reload

**Prerequisites**:
- At least one trade visible in Positions tab (from Test Case 1 or 2)

**Steps**:
1. Note the trade ID, symbol, side, volume, openPrice on screen
2. Open browser DevTools → Network tab
3. Press F5 (reload)
4. Wait for page to load and data to fetch
5. Navigate to Positions tab
6. Locate the same trade by ID

**Expected Result**:
- [ ] Page reloads successfully
- [ ] All network requests show 200/201 status
- [ ] GET /api/trades?status=OPEN returns the trade
- [ ] Trade still visible with identical data
- [ ] No "NaN" in any field after reload
- [ ] Trade openPrice matches pre-reload value

**Fail Condition**:
- Trade missing after reload
- Trade data changed (different price, volume, etc.)
- API returns 500 error
- NaN values present after reload

---

## TEST CASE 4: PRICE VALIDATION - MARKET ORDER

**Objective**: Verify price validation prevents NaN submission

**Setup**:
1. Open trade ticket for symbol with live quote
2. Select order type "MARKET"

**Steps**:
1. Leave price field empty (should auto-populate from quote)
2. Set volume to 0.05
3. Verify "Price" field shows the ask/bid quote
4. Submit trade
5. Check DevTools Network → POST /api/trades payload
6. Verify openPrice is a valid number (not null, not string)

**Expected Result**:
- [ ] openPrice auto-populated from quote
- [ ] Payload shows `openPrice: <number>`
- [ ] Trade creates successfully
- [ ] No NaN in response

**Fail Condition**:
- openPrice is null or NaN in payload
- Submit button disabled or throws error
- API returns validation error about price

---

## TEST CASE 5: PRICE VALIDATION - LIMIT ORDER

**Objective**: Verify limit order price validation

**Setup**:
1. Open trade ticket
2. Select order type "LIMIT"
3. Quote should still be visible (reference)

**Steps**:
1. Manually enter price: `1.0850` (or valid number for symbol)
2. Set volume to 0.05
3. Submit trade
4. Check DevTools Network payload
5. Verify openPrice matches entered value

**Expected Result**:
- [ ] Price field accepts manual input
- [ ] Payload shows correct openPrice
- [ ] Trade creates successfully
- [ ] Trade appears in Orders tab (PENDING status)

**Fail Condition**:
- Cannot enter custom price
- NaN in payload
- Trade shows in Positions instead of Orders

---

## TEST CASE 6: SYMBOL SYNC - CHART AND TICKET UPDATE

**Objective**: Verify all areas sync when symbol changes

**Setup**:
1. Client Terminal loaded
2. Chart visible, trade ticket visible, market watch visible

**Steps**:
1. Click "EURUSD" in Market Watch
2. Watch Chart panel update
3. Verify Trade Ticket shows EURUSD quote
4. Verify quote Bid/Ask are different from previous symbol
5. Click "GBPUSD"
6. Verify all three areas update simultaneously

**Expected Result**:
- [ ] Chart immediately shows EURUSD candles
- [ ] Trade Ticket quote updates
- [ ] Market Watch highlights EURUSD row
- [ ] All areas show same symbol
- [ ] Second symbol change works identically
- [ ] No lag or stale data

**Fail Condition**:
- Chart doesn't update
- Ticket still shows old symbol
- Quote values don't change
- Lag > 1 second

---

## TEST CASE 7: RAPID SUCCESSIVE TRADES

**Objective**: Verify bottom-tabs refresh works correctly with rapid trades

**Setup**:
1. One-click trading enabled
2. Multiple symbols visible in Market Watch

**Steps**:
1. Click BUY on GOLD (XAUUSD)
2. Click SELL on SILVER within 1 second
3. Click BUY on EURUSD within 1 second
4. Watch Positions tab
5. Wait 3 seconds

**Expected Result**:
- [ ] All three trades appear in Positions
- [ ] No duplicate trades
- [ ] Each trade has unique ID
- [ ] All prices are valid (no NaN)
- [ ] Correct symbols and sides

**Fail Condition**:
- Any trade missing
- Duplicate entries
- NaN prices
- Only last trade appears
- Manual refresh required

---

## TEST CASE 8: QUOTE UNAVAILABLE SCENARIO

**Objective**: Verify graceful handling when quotes are offline

**Setup**:
1. Optional: Temporarily stop quote data feed (if possible)
2. Or: Trade with a stale quote

**Steps**:
1. Open trade ticket for any symbol
2. If quote fails to load, price field is empty
3. Manually enter price: `1.08`
4. Submit trade
5. Check trade in backend

**Expected Result**:
- [ ] Error message: "Unable to determine market price"
- [ ] OR manual price entry allowed
- [ ] Trade creates with user-entered price
- [ ] No NaN in database

**Fail Condition**:
- NaN submitted to API
- Trade creates with null/NaN price
- No error feedback to user

---

## TEST CASE 9: ACCOUNT SELECTION

**Objective**: Verify trades are created for correct account

**Setup**:
1. Two trading accounts available (if possible)
2. Account selector visible in shell toolbar

**Steps**:
1. Select Account "100234"
2. Create trade (verify it submits with correct account)
3. Switch to Account "100235"
4. Create another trade
5. Check Broker OS → verify both trades are under correct accounts

**Expected Result**:
- [ ] First trade linked to Account 100234
- [ ] Second trade linked to Account 100235
- [ ] Trades don't mix between accounts
- [ ] Account selector updates shell context

**Fail Condition**:
- Both trades under same account
- "No trading account available" error
- TradeID null or missing account field

---

## TEST CASE 10: BROWSER CONSOLE - NO ERRORS

**Objective**: Verify no JavaScript errors occur during trading workflow

**Setup**:
1. Open Chrome DevTools (F12)
2. Go to Console tab
3. Filter to show only errors

**Steps**:
1. Execute Test Cases 1-3 above
2. Check Console for red error messages
3. Note any warnings

**Expected Result**:
- [ ] No red error messages
- [ ] No "undefined is not a function" errors
- [ ] No CORS errors
- [ ] No 4xx/5xx API errors
- [ ] No memory leaks (checked via DevTools → Performance)

**Warnings to Ignore**:
- Deprecation warnings
- Performance timing info
- Analytics messages

**Fail Condition**:
- Any console errors appear
- Application crashes
- DevTools shows memory leak

---

## TEST CASE 11: RESPONSIVE LAYOUT - LAPTOP

**Objective**: Verify trading workflow works on smaller screen

**Setup**:
1. Chrome DevTools → Device Emulation
2. Select "MacBook Air" (1440x900) or similar

**Steps**:
1. Load Client Terminal
2. Verify all critical controls visible:
   - [ ] Market Watch (symbol list)
   - [ ] Chart panel
   - [ ] Trade Ticket
   - [ ] Bottom-tabs (Positions/Orders)
3. Place test trade
4. Verify bottom-tabs visible and updates correctly

**Expected Result**:
- [ ] No horizontal scrolling needed for critical controls
- [ ] Trade ticket is accessible
- [ ] Bottom-tabs don't overlap chart
- [ ] All buttons clickable
- [ ] Trade completes successfully

**Fail Condition**:
- Trade button hidden off-screen
- Bottom-tabs overlap chart
- Cannot see both quote and order form
- Trading impossible due to layout

---

## TEST CASE 12: NETWORK LATENCY - SLOW 3G

**Objective**: Verify acceptable UX even with slow network

**Setup**:
1. Chrome DevTools → Network tab
2. Select throttling: "Slow 3G"
3. Or manually set: 400kbps down, 400kbps up

**Steps**:
1. Place trade with simulated latency
2. Watch for loading indicators in bottom-tabs
3. Wait for refresh to complete
4. Verify trade appears after ~5 seconds

**Expected Result**:
- [ ] Loading spinner appears during API calls
- [ ] Trade eventually appears (even if slow)
- [ ] No timeout errors
- [ ] Acceptable user feedback throughout
- [ ] No "stuck" state

**Fail Condition**:
- No loading indicator shown
- Request times out (> 30s)
- Trade appears but with stale data
- User thinks nothing is happening

---

## TEST CASE 13: CSRF TOKEN - SECURITY CHECK

**Objective**: Verify CSRF protection is active

**Setup**:
1. Chrome DevTools → Network tab
2. Filter to /api/trades POST requests

**Steps**:
1. Place a trade
2. Inspect POST request headers
3. Verify `x-csrf-token` header is present
4. Note the token value
5. (Optional) Try to POST without token (should fail)

**Expected Result**:
- [ ] POST includes `x-csrf-token` header
- [ ] Header value is not empty
- [ ] Request succeeds with token
- [ ] Request would fail without token (don't test if risky)

**Fail Condition**:
- No CSRF token in header
- Token is empty or "null"
- API accepts requests without token

---

## TEST CASE 14: MULTI-TAB REFRESH

**Objective**: Verify data freshness if user opens Client Terminal in two tabs

**Setup**:
1. Open Client Terminal in Tab A
2. Open same URL in Tab B
3. Arrange so both tabs visible

**Steps**:
1. In Tab A: Place a trade
2. Watch Tab B: Does Positions tab show the new trade automatically?
3. Manually refresh Tab B: Does trade appear?

**Expected Result**:
- [ ] Trade created in Tab A
- [ ] Tab B may not auto-update (separate browser context)
- [ ] Manual refresh in Tab B shows trade immediately
- [ ] No conflicts between tabs

**Fail Condition**:
- Trade appears in Tab A but database shows duplicate
- Trades shown in wrong tabs
- Cross-tab communication bugs

---

## TEST CASE 15: CLOSE TRADE - VERIFY BOTTOM-TABS UPDATE

**Objective**: Verify bottom-tabs update after closing a position

**Setup**:
1. Trade exists in Positions tab (from earlier test)
2. Positions tab is visible

**Steps**:
1. Click trade row in Positions tab
2. Select "Close Position" action
3. Confirm close
4. Watch Positions tab
5. Verify trade moves to History tab

**Expected Result**:
- [ ] Trade disappears from Positions
- [ ] Trade appears in History tab within 2s
- [ ] Trade status shows "CLOSED"
- [ ] No manual reload needed
- [ ] closePrice is valid number (not NaN)

**Fail Condition**:
- Trade remains in Positions
- Trade doesn't appear in History
- Manual reload required to update tabs
- NaN in closePrice field

---

## PASS/FAIL SUMMARY

### Minimum Passing Criteria (Must Pass)
- [x] Test 1: Trade Ticket submission → bottom-tabs refresh
- [x] Test 2: One-click trading → bottom-tabs refresh
- [x] Test 3: Reload confirms backend truth
- [x] Test 4: Price validation (MARKET order)
- [x] Test 5: Price validation (LIMIT order)
- [x] Test 10: No console errors

### Secondary Passing Criteria (Should Pass)
- [x] Test 6: Symbol sync
- [x] Test 7: Rapid trades
- [x] Test 8: Quote unavailable fallback
- [x] Test 9: Account selection
- [x] Test 11: Responsive layout
- [x] Test 13: CSRF token present

### Nice-to-Have (Desired)
- [x] Test 12: Slow network handling
- [x] Test 14: Multi-tab isolation
- [x] Test 15: Close trade → refresh

---

## TEST EXECUTION LOG

| Test # | Name | Result | Notes | Tester | Date |
|--------|------|--------|-------|--------|------|
| 1 | Trade Ticket → Refresh | [ ] PASS [ ] FAIL | | | |
| 2 | One-Click → Refresh | [ ] PASS [ ] FAIL | | | |
| 3 | Reload Truth | [ ] PASS [ ] FAIL | | | |
| 4 | Price Validation (MARKET) | [ ] PASS [ ] FAIL | | | |
| 5 | Price Validation (LIMIT) | [ ] PASS [ ] FAIL | | | |
| 6 | Symbol Sync | [ ] PASS [ ] FAIL | | | |
| 7 | Rapid Trades | [ ] PASS [ ] FAIL | | | |
| 8 | Quote Unavailable | [ ] PASS [ ] FAIL | | | |
| 9 | Account Selection | [ ] PASS [ ] FAIL | | | |
| 10 | No Console Errors | [ ] PASS [ ] FAIL | | | |
| 11 | Responsive - Laptop | [ ] PASS [ ] FAIL | | | |
| 12 | Slow Network (3G) | [ ] PASS [ ] FAIL | | | |
| 13 | CSRF Token | [ ] PASS [ ] FAIL | | | |
| 14 | Multi-Tab Isolation | [ ] PASS [ ] FAIL | | | |
| 15 | Close Trade → Refresh | [ ] PASS [ ] FAIL | | | |

---

## FINAL VERDICT

**Overall Result**: [ ] PASS [ ] FAIL [ ] CONDITIONAL

**Blocker Issues Found**:
1. 
2. 
3. 

**Recommendations**:
1. 
2. 
3. 

**Signed Off By**: _____________________ **Date**: __________

**Ready for Go-Live**: [ ] YES [ ] NO

---

**Next Steps**:
- If FAIL: Report to development team with specific test case failures
- If PASS: Proceed to UAT sign-off and production deployment planning
- If CONDITIONAL: Schedule retesting after fixes
