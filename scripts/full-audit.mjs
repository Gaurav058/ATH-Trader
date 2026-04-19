/**
 * AeroNex Final Deployment-Gate Audit — Phase 3 Runtime Validation
 * Tests every state-changing API endpoint (POST/PATCH/PUT/DELETE)
 * and every critical GET endpoint for each portal realm.
 */
import http from 'http';

const BASE = 'http://localhost:4103';
const results = [];

function req(method, path, body, realm, label) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : '';
    const url = new URL(path, BASE);
    const opts = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Demo-Realm': realm,
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    };
    const r = http.request(opts, (res) => {
      let b = '';
      res.on('data', (c) => b += c);
      res.on('end', () => {
        const isJson = res.headers['content-type']?.includes('application/json');
        const isHtml = res.headers['content-type']?.includes('text/html');
        let parsed = null;
        try { parsed = JSON.parse(b); } catch {}
        const status = res.statusCode;
        const ok = status >= 200 && status < 300;
        const validReject = status === 400 || status === 401 || status === 403 || status === 404;
        const serverCrash = status === 500 && isHtml;
        let verdict;
        if (serverCrash) verdict = 'CRASH';
        else if (ok) verdict = 'PASS';
        else if (validReject) verdict = 'REJECT';
        else verdict = 'FAIL';
        const errMsg = parsed?.error || '';
        const line = `${verdict.padEnd(7)} ${method.padEnd(6)} ${path.padEnd(50)} ${String(status).padEnd(4)} ${realm.padEnd(8)} ${errMsg.substring(0,80)}`;
        console.log(line);
        results.push({ verdict, method, path, status, realm, errMsg, label });
        resolve({ verdict, status, parsed });
      });
    });
    r.on('error', (e) => {
      console.log(`ERROR  ${method.padEnd(6)} ${path.padEnd(50)} timeout ${realm.padEnd(8)}`);
      results.push({ verdict: 'ERROR', method, path, status: 0, realm, errMsg: e.message, label });
      resolve({ verdict: 'ERROR', status: 0 });
    });
    r.setTimeout(10000, () => { r.destroy(); });
    if (data) r.write(data);
    r.end();
  });
}

// Get real IDs from the database first
async function getTestData() {
  const accounts = await req('GET', '/api/accounts', null, 'BROKER', 'get-accounts');
  const clients = await req('GET', '/api/clients', null, 'BROKER', 'get-clients');
  const trades = await req('GET', '/api/trades?status=OPEN', null, 'BROKER', 'get-trades');
  const tickets = await req('GET', '/api/tickets', null, 'BROKER', 'get-tickets');
  const tenants = await req('GET', '/api/tenants', null, 'INFRAOS', 'get-tenants');
  const deposits = await req('GET', '/api/money/deposits', null, 'BROKER', 'get-deposits');
  const withdrawals = await req('GET', '/api/money/withdrawals', null, 'BROKER', 'get-withdrawals');
  const transfers = await req('GET', '/api/money/transfers', null, 'BROKER', 'get-transfers');
  const symbols = await req('GET', '/api/symbols', null, 'INFRAOS', 'get-symbols');
  const notices = await req('GET', '/api/notices', null, 'INFRAOS', 'get-notices');
  const incidents = await req('GET', '/api/incidents', null, 'INFRAOS', 'get-incidents');
  const groups = await req('GET', '/api/account-groups', null, 'BROKER', 'get-groups');
  const quotes = await req('GET', '/api/quotes', null, 'BROKER', 'get-quotes');
  const features = await req('GET', '/api/features', null, 'INFRAOS', 'get-features');
  const lps = await req('GET', '/api/lps', null, 'INFRAOS', 'get-lps');
  const feedProviders = await req('GET', '/api/feed-providers', null, 'INFRAOS', 'get-feed-providers');
  const invoices = await req('GET', '/api/invoices', null, 'INFRAOS', 'get-invoices');
  const users = await req('GET', '/api/users', null, 'INFRAOS', 'get-users');
  const audit = await req('GET', '/api/audit', null, 'INFRAOS', 'get-audit');
  const loginEvents = await req('GET', '/api/login-events', null, 'INFRAOS', 'get-login-events');
  const dashboard = await req('GET', '/api/dashboard', null, 'INFRAOS', 'get-dashboard');
  const services = await req('GET', '/api/services', null, 'INFRAOS', 'get-services');
  const health = await req('GET', '/api/health', null, 'INFRAOS', 'get-health');
  const search = await req('GET', '/api/search?q=test&limit=5', null, 'BROKER', 'get-search');
  
  // Client-realm reads
  const clientAccounts = await req('GET', '/api/accounts', null, 'CLIENT', 'client-get-accounts');
  const clientTrades = await req('GET', '/api/trades?status=OPEN', null, 'CLIENT', 'client-get-trades');
  const clientNotices = await req('GET', '/api/notices', null, 'CLIENT', 'client-get-notices');
  const myFeatures = await req('GET', '/api/me/features', null, 'CLIENT', 'client-get-features');
  const myKyc = await req('GET', '/api/me/kyc', null, 'CLIENT', 'client-get-kyc');
  const myLoginEvents = await req('GET', '/api/me/login-events', null, 'CLIENT', 'client-get-login-events');
  const mySessions = await req('GET', '/api/me/sessions', null, 'CLIENT', 'client-get-sessions');
  const watchlist = await req('GET', '/api/watchlist', null, 'CLIENT', 'client-get-watchlist');
  const ohlc = await req('GET', '/api/ohlc?symbol=EURUSD&tf=1h', null, 'CLIENT', 'client-get-ohlc');
  const floatingPnl = await req('GET', '/api/trades/floating-pnl', null, 'BROKER', 'broker-get-floating-pnl');
  const riskPolicy = await req('GET', '/api/risk/policy', null, 'BROKER', 'broker-get-risk-policy');
  const anomalies = await req('GET', '/api/ai/anomalies', null, 'INFRAOS', 'infraos-get-anomalies');
  const transactions = await req('GET', '/api/transactions', null, 'BROKER', 'broker-get-transactions');

  return {
    accountId: accounts.parsed?.[0]?.id,
    clientId: clients.parsed?.[0]?.id,
    tradeId: trades.parsed?.[0]?.id,
    ticketId: tickets.parsed?.[0]?.id,
    tenantId: tenants.parsed?.[0]?.id,
    depositId: deposits.parsed?.[0]?.id,
    withdrawalId: withdrawals.parsed?.[0]?.id,
    transferId: transfers.parsed?.[0]?.id,
    symbolCode: symbols.parsed?.[0]?.code,
    noticeId: notices.parsed?.[0]?.id,
    incidentId: incidents.parsed?.[0]?.id,
    groupId: groups.parsed?.[0]?.id,
    invoiceId: invoices.parsed?.[0]?.id,
    userId: users.parsed?.[0]?.id,
    auditId: audit.parsed?.[0]?.id,
  };
}

(async () => {
  console.log('='.repeat(120));
  console.log('PHASE 3 — RUNTIME VALIDATION: ALL STATE-CHANGING + READ ENDPOINTS');
  console.log('='.repeat(120));
  console.log('');
  console.log('--- SECTION A: GET ENDPOINTS (all realms) ---');
  const d = await getTestData();
  console.log('');
  console.log(`Test IDs: account=${d.accountId} client=${d.clientId} trade=${d.tradeId} ticket=${d.ticketId} tenant=${d.tenantId}`);
  console.log(`          deposit=${d.depositId} withdrawal=${d.withdrawalId} transfer=${d.transferId} symbol=${d.symbolCode}`);
  console.log(`          notice=${d.noticeId} incident=${d.incidentId} group=${d.groupId} invoice=${d.invoiceId}`);
  console.log('');
  
  // Detail-page GETs 
  console.log('--- SECTION B: DETAIL-PAGE GETs ---');
  if (d.accountId) await req('GET', `/api/accounts/${d.accountId}`, null, 'BROKER', 'detail-account');
  if (d.clientId) await req('GET', `/api/clients/${d.clientId}`, null, 'BROKER', 'detail-client');
  if (d.clientId) await req('GET', `/api/clients/${d.clientId}/kyc`, null, 'BROKER', 'detail-client-kyc');
  if (d.tradeId) await req('GET', `/api/trades/${d.tradeId}`, null, 'BROKER', 'detail-trade');
  if (d.ticketId) await req('GET', `/api/tickets/${d.ticketId}`, null, 'BROKER', 'detail-ticket');
  if (d.tenantId) await req('GET', `/api/tenants/${d.tenantId}`, null, 'INFRAOS', 'detail-tenant');
  if (d.depositId) await req('GET', `/api/money/deposits/${d.depositId}`, null, 'BROKER', 'detail-deposit');
  if (d.withdrawalId) await req('GET', `/api/money/withdrawals/${d.withdrawalId}`, null, 'BROKER', 'detail-withdrawal');
  if (d.transferId) await req('GET', `/api/money/transfers/${d.transferId}`, null, 'BROKER', 'detail-transfer');
  if (d.symbolCode) await req('GET', `/api/symbols/${d.symbolCode}`, null, 'INFRAOS', 'detail-symbol');
  if (d.noticeId) await req('GET', `/api/notices/${d.noticeId}`, null, 'INFRAOS', 'detail-notice');
  if (d.incidentId) await req('GET', `/api/incidents/${d.incidentId}`, null, 'INFRAOS', 'detail-incident');
  if (d.invoiceId) await req('GET', `/api/invoices/${d.invoiceId}`, null, 'INFRAOS', 'detail-invoice');
  if (d.auditId) await req('GET', `/api/audit/${d.auditId}`, null, 'INFRAOS', 'detail-audit');
  if (d.tenantId) await req('GET', `/api/tenants/${d.tenantId}/lp-bindings`, null, 'INFRAOS', 'detail-tenant-lp');
  if (d.tenantId) await req('GET', `/api/tenants/${d.tenantId}/feed-bindings`, null, 'INFRAOS', 'detail-tenant-feed');
  if (d.tenantId) await req('GET', `/api/tenants/${d.tenantId}/features`, null, 'INFRAOS', 'detail-tenant-features');

  console.log('');
  console.log('--- SECTION C: STATE-CHANGING (POST/PATCH/DELETE) ---');
  
  // BROKER write operations
  if (d.accountId) {
    await req('POST', '/api/trades', {accountId:d.accountId,symbol:'EURUSD',side:'BUY',volume:0.01,openPrice:1.085}, 'BROKER', 'create-trade');
  }
  await req('POST', '/api/tickets', {category:'general',module:'support',subject:'Audit test ticket',description:'Testing from audit script',priority:'P3'}, 'BROKER', 'create-ticket');
  if (d.accountId) {
    await req('POST', '/api/money/deposits', {accountId:d.accountId,amount:50,method:'WIRE',currency:'USD'}, 'BROKER', 'create-deposit');
    await req('POST', '/api/money/withdrawals', {accountId:d.accountId,amount:25,method:'WIRE',destination:'BANK-ACCT-12345'}, 'BROKER', 'create-withdrawal');
  }
  
  // Close trade
  if (d.tradeId) {
    await req('POST', `/api/trades/${d.tradeId}/close`, {closePrice:1.086}, 'BROKER', 'close-trade');
  }
  
  // Modify trade SL/TP
  const openTrades = await req('GET', '/api/trades?status=OPEN', null, 'BROKER', 'refresh-open-trades');
  const otId = openTrades.parsed?.[0]?.id;
  if (otId) {
    await req('PATCH', `/api/trades/${otId}`, {sl:1.08,tp:1.09}, 'BROKER', 'modify-sl-tp');
  }
  
  // Bulk close (with valid trade IDs if available)
  if (otId) {
    await req('POST', '/api/trades/bulk-close', {ids:[otId]}, 'BROKER', 'bulk-close');
  } else {
    await req('POST', '/api/trades/bulk-close', {ids:['nonexistent']}, 'BROKER', 'bulk-close');
  }
  
  // Update account
  if (d.accountId) {
    await req('PATCH', `/api/accounts/${d.accountId}`, {leverage:'1:200'}, 'BROKER', 'update-account-leverage');
  }
  
  // Update client
  if (d.clientId) {
    await req('PATCH', `/api/clients/${d.clientId}`, {note:'Audit test note'}, 'BROKER', 'update-client');
  }
  
  // Freeze client (bulk status) — route is POST, not PATCH
  await req('POST', '/api/clients/bulk-status', {ids:['nonexistent'],status:'FROZEN'}, 'BROKER', 'bulk-freeze-nonexist');
  
  // Reset client password
  if (d.clientId) {
    await req('POST', `/api/clients/${d.clientId}/reset-password`, {}, 'BROKER', 'reset-client-password');
  }
  
  // Approve/reject deposit
  if (d.depositId) {
    await req('PATCH', `/api/money/deposits/${d.depositId}`, {action:'approve'}, 'BROKER', 'approve-deposit');
  }
  
  // Approve/reject withdrawal
  if (d.withdrawalId) {
    await req('PATCH', `/api/money/withdrawals/${d.withdrawalId}`, {action:'approve'}, 'BROKER', 'approve-withdrawal');
  }
  
  if (d.transferId) {
    await req('PATCH', `/api/money/transfers/${d.transferId}`, {action:'approve'}, 'BROKER', 'approve-transfer');
  }
  
  // Account group CRUD
  await req('POST', '/api/account-groups', {name:'Audit Test Group '+Date.now(),policy:'TRADE_ENABLED',maxLeverage:'1:500'}, 'BROKER', 'create-group');
  if (d.groupId) {
    await req('PATCH', `/api/account-groups/${d.groupId}`, {name:'Updated Group '+Date.now()}, 'BROKER', 'update-group');
  }
  
  // Credit/bonus
  if (d.accountId) {
    await req('POST', '/api/money/credits', {accountId:d.accountId,amount:10,kind:'BONUS',reason:'Audit test bonus credit'}, 'BROKER', 'issue-credit');
  }
  
  // Internal transfer
  const accts = openTrades.parsed ? null : null; // we already have accountId
  // We need 2 account IDs for a transfer - get them
  const allAccounts = await req('GET', '/api/accounts', null, 'BROKER', 'list-accounts-for-transfer');
  const acc1 = allAccounts.parsed?.[0]?.id;
  const acc2 = allAccounts.parsed?.[1]?.id;
  if (acc1 && acc2) {
    await req('POST', '/api/money/transfers', {fromAccountId:acc1,toAccountId:acc2,amount:5,currency:'USD'}, 'BROKER', 'create-transfer');
  }
  
  // Ticket status change
  if (d.ticketId) {
    await req('PATCH', `/api/tickets/${d.ticketId}`, {status:'IN_PROGRESS'}, 'BROKER', 'update-ticket-status');
  }
  
  // INFRAOS write operations
  await req('POST', '/api/notices', {type:'INFO',title:'Audit Notice',body:'Testing notice creation'}, 'INFRAOS', 'create-notice');
  await req('POST', '/api/symbols', {code:'AUDITX',description:'Audit Test Symbol',group:'FX',pipSize:0.0001,contractSize:100000,digits:5}, 'INFRAOS', 'create-symbol');
  
  // Tenant update
  if (d.tenantId) {
    await req('PATCH', `/api/tenants/${d.tenantId}`, {note:'Audit test note'}, 'INFRAOS', 'update-tenant');
  }
  
  // Incident update
  if (d.incidentId) {
    await req('PATCH', `/api/incidents/${d.incidentId}`, {status:'INVESTIGATING'}, 'INFRAOS', 'update-incident');
  }
  
  // Invoice update
  if (d.invoiceId) {
    await req('PATCH', `/api/invoices/${d.invoiceId}`, {payment:'PAID'}, 'INFRAOS', 'pay-invoice');
  }
  
  // Feature reseed (route is POST only, no PATCH)
  await req('POST', '/api/features', {}, 'INFRAOS', 'reseed-features');
  
  // Actions 
  await req('POST', '/api/actions', {action:'resync',tenantId:'BRK-1001'}, 'INFRAOS', 'action-resync');
  await req('POST', '/api/actions', {action:'refresh-brand',tenantId:'BRK-1001'}, 'INFRAOS', 'action-refresh-brand');
  await req('POST', '/api/actions', {action:'ack-incident',tenantId:'BRK-1001',reason:'Audit test'}, 'INFRAOS', 'action-ack-incident');
  await req('POST', '/api/actions', {action:'enable-tenant',tenantId:'BRK-1001'}, 'INFRAOS', 'action-enable-tenant');
  
  // LP update
  await req('POST', '/api/lps', {id:'LP-AUDIT-'+Date.now(),name:'Audit LP',region:'US-EAST',environment:'PROD',bridge:'FIX_4_4'}, 'INFRAOS', 'upsert-lp');
  
  // Feed provider update
  // User detail (route is GET only, no PATCH)
  if (d.userId) {
    await req('GET', `/api/users/${d.userId}`, null, 'INFRAOS', 'get-user-detail');
  }
  
  // Admin cleanup (small scope)
  await req('POST', '/api/admin/cleanup', {scope:'audit',olderThanDays:9999}, 'INFRAOS', 'admin-cleanup');
  
  // Watchlist
  await req('POST', '/api/watchlist', {symbol:'EURUSD'}, 'CLIENT', 'add-watchlist');
  await req('DELETE', '/api/watchlist/EURUSD', null, 'CLIENT', 'remove-watchlist');
  
  // Session revocation
  const sessions = await req('GET', '/api/me/sessions', null, 'CLIENT', 'list-sessions');
  // Don't delete any real sessions
  await req('DELETE', '/api/me/sessions/nonexistent', null, 'CLIENT', 'revoke-session-nonexist');
  
  // Risk recompute
  await req('POST', '/api/risk/recompute', {tenantId:'BRK-1001'}, 'INFRAOS', 'risk-recompute');
  
  // 2FA endpoints
  await req('GET', '/api/me/2fa', null, 'CLIENT', 'get-2fa-status');
  
  // CSRF token endpoint
  await req('GET', '/api/csrf-token', null, 'BROKER', 'get-csrf-token');

  // CLIENT write operations 
  await req('POST', '/api/tickets', {category:'general',module:'support',subject:'Client test ticket',description:'From client portal',priority:'P3'}, 'CLIENT', 'client-create-ticket');
  if (d.accountId) {
    await req('POST', '/api/money/deposits', {accountId:d.accountId,amount:25,method:'WIRE',currency:'USD'}, 'CLIENT', 'client-create-deposit');
    await req('POST', '/api/money/withdrawals', {accountId:d.accountId,amount:10,method:'WIRE',destination:'BANK-ACCT-99999'}, 'CLIENT', 'client-create-withdrawal');
  }
  
  // Tenant-specific features
  if (d.tenantId) {
    await req('GET', `/api/tenants/${d.tenantId}/features`, null, 'INFRAOS', 'get-tenant-features');
    await req('PATCH', `/api/tenants/${d.tenantId}/features`, {featureId:'copy-trading',state:'ENABLED'}, 'INFRAOS', 'set-tenant-feature');
  }

  console.log('');
  console.log('--- SECTION D: REALM ISOLATION TESTS ---');
  // Client should NOT access infraos endpoints
  await req('GET', '/api/dashboard', null, 'CLIENT', 'client-should-fail-dashboard');
  await req('GET', '/api/tenants', null, 'CLIENT', 'client-should-fail-tenants');
  await req('POST', '/api/symbols', {code:'HACK',description:'hack',group:'FX',pipSize:0.01,contractSize:1,digits:2}, 'CLIENT', 'client-should-fail-create-symbol');
  await req('GET', '/api/dashboard', null, 'BROKER', 'broker-should-fail-dashboard');
  await req('POST', '/api/tenants', {name:'hack',code:'HACK',primaryDomain:'hack.com',plan:'STARTER'}, 'BROKER', 'broker-should-fail-create-tenant');
  
  console.log('');
  console.log('='.repeat(120));
  console.log('SUMMARY');
  console.log('='.repeat(120));
  const counts = { PASS: 0, REJECT: 0, CRASH: 0, FAIL: 0, ERROR: 0 };
  for (const r of results) counts[r.verdict] = (counts[r.verdict] || 0) + 1;
  console.log(`PASS: ${counts.PASS}  REJECT: ${counts.REJECT}  CRASH: ${counts.CRASH}  FAIL: ${counts.FAIL}  ERROR: ${counts.ERROR}`);
  console.log(`TOTAL: ${results.length}`);
  console.log('');
  if (counts.CRASH > 0) {
    console.log('!!! CRITICAL: Server crashes detected (500 + HTML response):');
    for (const r of results.filter(r => r.verdict === 'CRASH')) {
      console.log(`   ${r.method} ${r.path} [${r.realm}] — ${r.label}`);
    }
  }
  if (counts.FAIL > 0) {
    console.log('FAILURES (unexpected non-2xx, non-4xx):');
    for (const r of results.filter(r => r.verdict === 'FAIL')) {
      console.log(`   ${r.status} ${r.method} ${r.path} [${r.realm}] — ${r.errMsg}`);
    }
  }
  console.log('');
  const stateChanging = results.filter(r => ['POST','PATCH','PUT','DELETE'].includes(r.method));
  const scPass = stateChanging.filter(r => r.verdict === 'PASS').length;
  const scCrash = stateChanging.filter(r => r.verdict === 'CRASH').length;
  console.log(`STATE-CHANGING: ${scPass} pass, ${stateChanging.length - scPass - scCrash} rejected, ${scCrash} CRASHED out of ${stateChanging.length} total`);
})();
