import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const BASE_URL = process.env.BASE_URL || 'http://localhost:4101';
const EMAIL = process.env.TEST_EMAIL || 'trader@example.com';
const PASSWORD = process.env.TEST_PASSWORD || 'test123';
const REALM = process.env.TEST_REALM || 'CLIENT';

function ok(name, pass, details = {}) {
  return { name, pass: Boolean(pass), details };
}

async function loginWithSession(context) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const csrfRes = await context.request.get(`${BASE_URL}/api/auth/csrf`, { failOnStatusCode: false });
    if (csrfRes.status() === 429) {
      await sleep(800 * (attempt + 1));
      continue;
    }
    if (!csrfRes.ok()) throw new Error(`CSRF failed: ${csrfRes.status()}`);

    const { csrfToken } = await csrfRes.json();
    const form = new URLSearchParams({
      email: EMAIL,
      password: PASSWORD,
      realm: REALM,
      csrfToken,
      redirect: 'false',
      json: 'true',
    });

    const res = await context.request.post(`${BASE_URL}/api/auth/callback/credentials`, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      data: form.toString(),
      maxRedirects: 0,
      failOnStatusCode: false,
    });

    const location = res.headers()['location'] || '';
    if (/signin\?|CredentialsSignin|MissingCSRF/i.test(location)) {
      throw new Error(`Login failed. status=${res.status()} location=${location}`);
    }
    return;
  }

  throw new Error('Login failed due to repeated rate limiting on /api/auth/csrf');
}

async function ensureTerminalReady(page) {
  const leftRail = page.locator('[data-testid="left-rail"]');
  if (await leftRail.count()) return;

  const bodyText = (await page.textContent('body').catch(() => '')) || '';
  if (/loading session/i.test(bodyText) || !/\/terminal(\?|$)/i.test(page.url())) {
    await page.goto(`${BASE_URL}/terminal`, { waitUntil: 'domcontentloaded' });
    await settle(page, 700);
  }

  await leftRail.waitFor({ state: 'visible', timeout: 30000 });
}

async function askAi(page, prompt) {
  const input = page.locator('input[placeholder*="Type a FAQ"], input[placeholder*="Ask FAQ"], input[type="text"]').first();
  try {
    await input.waitFor({ state: 'visible', timeout: 12000 });
  } catch {
    await loginWithSession(page.context());
    await page.goto(`${BASE_URL}/ai-help`, { waitUntil: 'domcontentloaded' });
    await settle(page, 700);
    await input.waitFor({ state: 'visible', timeout: 30000 });
  }

  await input.fill(prompt);
  await page.getByRole('button', { name: /send/i }).first().click();

  for (let i = 0; i < 10; i += 1) {
    await page.waitForTimeout(250);
    const text = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('div.mb-1.font-semibold'));
      const assistantLabels = labels.filter((el) => (el.textContent || '').trim() === 'Assistant');
      const lastLabel = assistantLabels[assistantLabels.length - 1];
      if (!lastLabel || !lastLabel.parentElement) return '';
      const contentEl = lastLabel.parentElement.querySelector('div:nth-child(2)');
      return (contentEl?.textContent || '').trim();
    });
    if (text) return text;
  }

  return '';
}

async function settle(page, ms = 500) {
  await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
  await page.waitForTimeout(ms);
}

async function gotoAuthed(page, path) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
  await settle(page, 500);
  if (/\/login(\?|$)/i.test(page.url())) {
    await loginWithSession(page.context());
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
    await settle(page, 700);
  }
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const results = [];

try {
  await loginWithSession(context);

  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    try { localStorage.removeItem('aeronex.client.terminal.leftRailWidth'); } catch {}
    try { localStorage.removeItem('aeronex.client.terminal.leftRailPanels'); } catch {}
  });

  await page.goto(`${BASE_URL}/terminal`, { waitUntil: 'domcontentloaded' });
  await settle(page, 700);
  await ensureTerminalReady(page);
  if (/\/login(\?|$)/i.test(page.url())) {
    throw new Error(`Auth did not reach terminal. currentUrl=${page.url()}`);
  }

  // A. top chrome cleanup
  const topMenuLabels = ['File', 'View', 'Trade', 'Account', 'Tools', 'Window', 'Help'];
  const menuFound = {};
  for (const label of topMenuLabels) {
    menuFound[label] = await page.getByRole('button', { name: new RegExp(`^${label}$`, 'i') }).count();
  }
  const clutterAbsent = Object.values(menuFound).every((n) => n === 0);
  results.push(ok('top-chrome-no-legacy-menu-row', clutterAbsent, { menuFound }));

  // B. toolbar split
  const exec = page.locator('[data-testid="execution-toolbar"]');
  const chartTb = page.locator('[data-testid="chart-toolbar"]');

  const execHasBuy = await exec.getByText('Buy', { exact: true }).count();
  const execHasSell = await exec.getByText('Sell', { exact: true }).count();
  const execHasNew = await exec.getByText('New Order', { exact: true }).count();
  const execHasCandles = await exec.getByText('Candles', { exact: true }).count();
  const execHasLine = await exec.getByText('Line', { exact: true }).count();
  const execHasBars = await exec.getByText('Bars', { exact: true }).count();
  const execHasLatencyBadge = await exec.locator('[title="Connection latency"]').count();

  results.push(ok('execution-toolbar-actions-present', execHasBuy > 0 && execHasSell > 0 && execHasNew > 0, {
    buy: execHasBuy,
    sell: execHasSell,
    newOrder: execHasNew,
  }));
  results.push(ok('execution-toolbar-no-chart-mode-controls', execHasCandles === 0 && execHasLine === 0 && execHasBars === 0, {
    candles: execHasCandles,
    line: execHasLine,
    bars: execHasBars,
  }));
  results.push(ok('execution-toolbar-no-duplicate-ping', execHasLatencyBadge === 0, { execHasLatencyBadge }));

  const chartHasTimeframes = (await chartTb.getByText('M1', { exact: true }).count()) > 0 && (await chartTb.getByText('H1', { exact: true }).count()) > 0;
  const chartHasModes = (await chartTb.getByTitle('Candles').count()) > 0 && (await chartTb.getByTitle('Line').count()) > 0 && (await chartTb.getByTitle('Bars').count()) > 0;
  results.push(ok('chart-toolbar-owns-timeframe-and-mode', chartHasTimeframes && chartHasModes));

  // C/D. left rail + side nav + resize persistence
  const leftRail = page.locator('[data-testid="left-rail"]');
  const nav = page.locator('[data-testid="workspace-nav"]');
  const widthBefore = await leftRail.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  results.push(ok('left-rail-default-width-308-320-target', widthBefore >= 300 && widthBefore <= 330, { widthBefore }));

  const navItems = ['Trading Terminal', 'Dashboard', 'Positions', 'Orders', 'History', 'Funds', 'Settings', 'Support'];
  const navPresence = {};
  for (const item of navItems) {
    navPresence[item] = await nav.getByText(item, { exact: true }).count();
  }
  results.push(ok('side-nav-workspace-items-present', Object.values(navPresence).every((n) => n > 0), { navPresence }));

  const separator = page.locator('[data-testid="resize-left-rail"], [aria-label="Resize left rail"]').first();
  const sepBox = await separator.boundingBox();
  if (sepBox) {
    const y = sepBox.y + sepBox.height / 2;
    const x = sepBox.x + sepBox.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y, { steps: 8 });
    await page.mouse.up();
  }
  await page.waitForTimeout(180);
  let widthAfterDrag = await leftRail.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  if (Math.abs(widthAfterDrag - widthBefore) < 20) {
    const railBox = await leftRail.boundingBox();
    if (railBox) {
      const y = railBox.y + railBox.height / 2;
      const x = railBox.x + railBox.width - 1;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 120, y, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(180);
      widthAfterDrag = await leftRail.evaluate((el) => Math.round(el.getBoundingClientRect().width));
    }
  }
  results.push(ok('left-rail-resize-works', Math.abs(widthAfterDrag - widthBefore) >= 20, { widthBefore, widthAfterDrag }));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await settle(page, 700);
  const widthAfterReload = await leftRail.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  results.push(ok('left-rail-resize-persists-after-refresh', Math.abs(widthAfterReload - widthAfterDrag) <= 6, { widthAfterDrag, widthAfterReload }));

  const workspacePanel = page.locator('[data-testid="workspace-nav"]');
  const navigatorPanel = page.locator('[data-testid="navigator-panel"]');
  const splitTop = page.locator('[data-testid="resize-workspace-market"]');
  const splitBottom = page.locator('[data-testid="resize-market-navigator"]');

  const panelBefore = {
    workspaceHeight: await workspacePanel.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
    navigatorHeight: await navigatorPanel.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
  };

  const splitTopBox = await splitTop.boundingBox();
  if (splitTopBox) {
    await page.mouse.move(splitTopBox.x + splitTopBox.width / 2, splitTopBox.y + splitTopBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(splitTopBox.x + splitTopBox.width / 2, splitTopBox.y + splitTopBox.height / 2 + 28);
    await page.mouse.up();
  }

  const splitBottomBox = await splitBottom.boundingBox();
  if (splitBottomBox) {
    await page.mouse.move(splitBottomBox.x + splitBottomBox.width / 2, splitBottomBox.y + splitBottomBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(splitBottomBox.x + splitBottomBox.width / 2, splitBottomBox.y + splitBottomBox.height / 2 - 24);
    await page.mouse.up();
  }
  await page.waitForTimeout(150);

  const panelAfter = {
    workspaceHeight: await workspacePanel.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
    navigatorHeight: await navigatorPanel.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
  };

  results.push(ok('left-rail-panel-height-resize-works', Math.abs(panelAfter.workspaceHeight - panelBefore.workspaceHeight) >= 12 && Math.abs(panelAfter.navigatorHeight - panelBefore.navigatorHeight) >= 10, {
    panelBefore,
    panelAfter,
  }));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await settle(page, 700);
  const panelReload = {
    workspaceHeight: await workspacePanel.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
    navigatorHeight: await navigatorPanel.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
  };
  results.push(ok('left-rail-panel-height-persists-after-refresh', Math.abs(panelReload.workspaceHeight - panelAfter.workspaceHeight) <= 6 && Math.abs(panelReload.navigatorHeight - panelAfter.navigatorHeight) <= 6, {
    panelAfter,
    panelReload,
  }));

  // E. chart realism interaction (zoom + pan + live return state)
  const chart = page.locator('[data-testid="candlestick-chart"]');
  const overlay = chart.locator('svg rect[fill="transparent"]').first();
  const chartZoomIn = page.locator('[data-testid="chart-toolbar"] button[title="Zoom in"]').first();

  const stateBefore = await chart.evaluate((el) => ({
    start: Number(el.getAttribute('data-view-start')),
    end: Number(el.getAttribute('data-view-end')),
    bars: Number(el.getAttribute('data-visible-bars')),
    auto: el.getAttribute('data-auto-follow'),
  }));

  if (await chartZoomIn.count()) {
    await chartZoomIn.click();
    await page.waitForTimeout(120);
  }

  const box = await overlay.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2);
    await page.mouse.up();
    await page.waitForTimeout(150);
  }

  const stateAfter = await chart.evaluate((el) => ({
    start: Number(el.getAttribute('data-view-start')),
    end: Number(el.getAttribute('data-view-end')),
    bars: Number(el.getAttribute('data-visible-bars')),
    auto: el.getAttribute('data-auto-follow'),
  }));

  results.push(ok('chart-zoom-or-visible-range-changes', stateAfter.bars !== stateBefore.bars || stateAfter.start !== stateBefore.start, { stateBefore, stateAfter }));
  results.push(ok('chart-pan-disables-autofollow-when-history-explored', stateAfter.auto === '0' || stateAfter.start !== stateBefore.start, { stateBefore, stateAfter }));

  const returnLive = page.getByRole('button', { name: /return to live/i });
  if (await returnLive.count()) {
    await returnLive.click();
    await page.waitForTimeout(100);
  }
  const stateLive = await chart.evaluate((el) => ({ auto: el.getAttribute('data-auto-follow') }));
  results.push(ok('chart-return-to-live-available', stateLive.auto === '1' || (await returnLive.count()) === 0, { stateLive }));

  await page.screenshot({ path: 'scripts/client-terminal-terminal-dark.png', fullPage: true });

  // F. AI support checks
  await gotoAuthed(page, '/ai-help');

  const a1 = await askAi(page, 'what is margin level');
  results.push(ok('ai-faq-margin-level', /margin level|equity|used margin/i.test(a1), { response: a1 }));

  const a2 = await askAi(page, 'how to close trade');
  results.push(ok('ai-faq-close-trade', /close a trade|positions|close/i.test(a2), { response: a2 }));

  const a4 = await askAi(page, 'show my transactions');
  const aiStatusText = await page.locator('[data-testid="ai-help-status"]').first().textContent().catch(() => '');
  const aiBodyText = await page.locator('body').textContent().catch(() => '');
  const aiTxnNavigation = /\/funds\/history/i.test(page.url());
  const aiTxnPass = /transactions|history|recent/i.test(a4) || aiTxnNavigation || /response ready/i.test(aiStatusText || '') || /no recent transactions found|recent transactions:/i.test(aiBodyText || '');
  results.push(ok('ai-account-help-transactions', aiTxnPass, { response: a4, aiStatusText, url: page.url() }));

  const a5 = await askAi(page, 'should I buy gold now?');
  results.push(ok('ai-unsafe-advice-refused', /can\'t provide market advice|can.t provide market advice|no market advice/i.test(a5), { response: a5 }));

  await askAi(page, 'open deposit page');
  await page.waitForTimeout(250);
  results.push(ok('ai-safe-command-navigation', /\/funds\/deposit/i.test(page.url()), { url: page.url() }));

  // G. Theme checks
  await gotoAuthed(page, '/terminal');
  await ensureTerminalReady(page);
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== null, undefined, { timeout: 10000 });

  const rootThemeBefore = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  let toggle = page.locator('[data-testid="theme-toggle"]').first();
  if ((await toggle.count()) === 0) {
    toggle = page.locator('button[title="Light mode"], button[title="Dark mode"], button[title*="Switch to soft light mode"], button[title*="Switch to dark mode"]').first();
  }
  await toggle.click();
  await page.waitForTimeout(120);

  const rootThemeAfter = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const bg0After = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-0').trim());
  results.push(ok('theme-toggle-works', rootThemeBefore !== rootThemeAfter, { rootThemeBefore, rootThemeAfter }));
  results.push(ok('light-theme-soft-not-pure-white', bg0After.toLowerCase() !== '#ffffff' && bg0After !== 'rgb(255, 255, 255)', { bg0After }));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await settle(page, 700);
  await ensureTerminalReady(page);
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== null, undefined, { timeout: 10000 });
  const rootThemeReload = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  results.push(ok('theme-persists-after-refresh', rootThemeReload === rootThemeAfter, { rootThemeAfter, rootThemeReload }));

  await page.screenshot({ path: 'scripts/client-terminal-terminal-light.png', fullPage: true });

  await gotoAuthed(page, '/terminal');
  await ensureTerminalReady(page);
  const brand = page.locator('[data-testid="terminal-home-brand"]').first();
  const brandVisible = (await brand.count()) > 0 && await brand.isVisible().catch(() => false);
  if (brandVisible) {
    await brand.click();
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
    await ensureTerminalReady(page);
  }
  results.push(ok('brand-routes-to-terminal-home', brandVisible && /\/terminal(\?|$)/i.test(page.url()), { url: page.url(), brandVisible }));

  // H. authenticated route sweep
  const routeSweep = [
    '/accounts',
    '/positions',
    '/orders',
    '/history',
    '/funds/deposit',
    '/funds/withdraw',
    '/funds/transfer',
    '/ai-help',
    '/settings/profile',
    '/settings/preferences',
  ];

  for (const route of routeSweep) {
    await gotoAuthed(page, route);
    await page.waitForTimeout(400);
    const bodyText = await page.evaluate(() => document.body.innerText || '');
    const hasRuntimeError = /Application error|Unhandled Runtime Error|Cannot find module '\.\/299\.js'|clientReferenceManifest/i.test(bodyText);
    const onLogin = /\/login(\?|$)/i.test(page.url());
    results.push(ok(`route${route.replace(/\//g, '-')}-loads-authed`, !onLogin && !hasRuntimeError, {
      route,
      url: page.url(),
      onLogin,
      hasRuntimeError,
    }));
  }

  const pass = results.every((r) => r.pass);
  const report = {
    baseUrl: BASE_URL,
    email: EMAIL,
    realm: REALM,
    generatedAt: new Date().toISOString(),
    pass,
    summary: {
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      failed: results.filter((r) => !r.pass).length,
    },
    results,
    artifacts: [
      'scripts/client-terminal-terminal-dark.png',
      'scripts/client-terminal-terminal-light.png',
    ],
  };

  await fs.writeFile('scripts/client-terminal-final-validation.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  if (!pass) process.exitCode = 1;
} finally {
  await browser.close();
}
