// made by alienGraphs | tests/playwright-qa.mjs
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';

async function assertCanvasRendered(page, label) {
  const result = await page.evaluate(() => {
    const c = document.getElementById('game-canvas');
    if (!(c instanceof HTMLCanvasElement) || c.width === 0 || c.height === 0) {
      return { ok: false, reason: 'canvas missing or zero size' };
    }
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (gl) {
      const px = new Uint8Array(4);
      let lit = 0;
      const samples = [
        [0.5, 0.5], [0.35, 0.5], [0.65, 0.5], [0.5, 0.35], [0.5, 0.65],
      ];
      for (const [fx, fy] of samples) {
        gl.readPixels(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if ((px[0] ?? 0) + (px[1] ?? 0) + (px[2] ?? 0) > 12) lit += 1;
      }
      return { ok: lit >= 2, reason: `webgl lit=${lit}/5 last=${px[0]},${px[1]},${px[2]}` };
    }
    const ctx = c.getContext('2d');
    if (!ctx) return { ok: false, reason: 'no webgl or 2d context' };
    const data = ctx.getImageData(Math.floor(c.width * 0.5), Math.floor(c.height * 0.5), 1, 1).data;
    const sum = (data[0] ?? 0) + (data[1] ?? 0) + (data[2] ?? 0);
    return { ok: sum > 0, reason: `2d sum=${sum}` };
  });
  if (!result.ok) throw new Error(`[QA:${label}] Game canvas check failed: ${result.reason}`);
}

async function runDesktopCheck(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(`${BASE_URL}/?guest=1`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('#game-canvas', { state: 'visible', timeout: 10000 });
  await page.waitForFunction(
    () => (document.querySelector('.ro-log-body')?.textContent || '').includes('Connected at ('),
    { timeout: 12000 },
  );
  await page.waitForTimeout(600);
  await assertCanvasRendered(page, 'desktop-initial');

  const uiChecks = await page.evaluate(() => {
    const modeDesktop = document.body.classList.contains('mode-desktop');
    const atkStick = document.getElementById('btn-attack-stick');
    const atkHidden = !atkStick || getComputedStyle(atkStick).display === 'none';
    const shieldKey = document.querySelector('#btn-shield-defend .spark-hb-key')?.textContent || '';
    const bar = document.getElementById('ro-skillbar');
    const barRect = bar?.getBoundingClientRect();
    const barCentered = !!barRect && Math.abs((barRect.left + barRect.right) / 2 - window.innerWidth / 2) < 60;
    return { modeDesktop, atkHidden, shieldKey, barCentered };
  });
  if (!uiChecks.modeDesktop) throw new Error('[QA:desktop] Missing body.mode-desktop');
  if (!uiChecks.atkHidden) throw new Error('[QA:desktop] Attack joystick must be hidden on desktop');
  if (uiChecks.shieldKey !== 'Ctrl') throw new Error(`[QA:desktop] Shield key expected Ctrl, got "${uiChecks.shieldKey}"`);
  if (!uiChecks.barCentered) throw new Error('[QA:desktop] Hotbar must be centered at bottom');

  // Double-click ground must not break canvas or rAF loop
  await page.mouse.dblclick(760, 400);
  await page.waitForTimeout(350);
  await assertCanvasRendered(page, 'desktop-after-dblclick');

  // Double-tap D run
  await page.keyboard.press('KeyD');
  await page.waitForTimeout(90);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(350);
  await page.keyboard.up('KeyD');

  // Window shortcuts: K, B, C, T, L, Esc
  const expectOpen = async (key, selector, label) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
    const visible = await page.locator(selector).isVisible();
    if (!visible) throw new Error(`[QA:desktop] Shortcut ${key} did not open ${label} (${selector})`);
  };
  await expectOpen('KeyK', '#ro-spellbook-win', 'Skills (K)');
  await expectOpen('KeyB', '#ro-inventory-win', 'Bag (B)');
  await expectOpen('KeyC', '#ro-stats-win', 'Character (C)');
  await expectOpen('KeyT', '#ro-quests-win', 'Quests (T)');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  await expectOpen('Escape', '#ro-settings-modal', 'Menu (Esc)');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);

  // Emote plays above head, NEVER on portrait
  await expectOpen('KeyL', '#ro-emote-pop', 'Emotes (L)');
  await page.locator('.spark-emote-btn').nth(1).click();
  await page.waitForTimeout(250);
  const portraitBubbles = await page.locator('.spark-portrait-bubble').count();
  if (portraitBubbles > 0) throw new Error(`[QA:desktop] Emote spawned ${portraitBubbles} portrait bubble(s)`);

  await page.screenshot({ path: 'qa-desktop.png' });
  await ctx.close();
  if (errors.length > 0) throw new Error(`[QA:desktop] Console/Page errors:\n${errors.join('\n')}`);
  console.log('[QA] Desktop 1280x720 check PASSED');
}

async function runPortraitLiveWsCheck(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(`${BASE_URL}/?guest=1`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('#game-canvas', { state: 'visible', timeout: 10000 });
  await page.waitForSelector('#ro-skillbar', { state: 'visible', timeout: 10000 });
  await page.waitForSelector('#btn-attack-stick', { state: 'visible', timeout: 10000 });
  await page.waitForSelector('.ro-log-win', { state: 'visible', timeout: 10000 });

  await page.waitForFunction(
    () => (document.querySelector('.ro-log-body')?.textContent || '').includes('Connected at ('),
    { timeout: 12000 },
  );
  await page.waitForTimeout(550);
  await assertCanvasRendered(page, 'portrait-live');

  await page.locator('#btn-attack-stick').click();
  const orb = await page.locator('#btn-skill-slot-1').boundingBox();
  if (orb) {
    await page.mouse.move(orb.x + orb.width / 2, orb.y + orb.height / 2);
    await page.mouse.down();
    await page.mouse.move(orb.x - 40, orb.y - 45, { steps: 6 });
    await page.waitForTimeout(120);
    await page.mouse.up();
  }
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'qa-portrait.png' });
  await ctx.close();

  if (errors.length > 0) throw new Error(`[QA:portrait-live] Console/Page errors:\n${errors.join('\n')}`);
  console.log('[QA] Portrait live WebSocket check PASSED');
}

async function runLandscapeLoopbackCheck(browser) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('#btn-attack-stick', { state: 'visible', timeout: 10000 });
  await page.waitForFunction(
    () => (document.querySelector('.ro-log-body')?.textContent || '').includes('[QA] Local loopback world active'),
    { timeout: 10000 },
  );
  await page.waitForTimeout(550);
  await assertCanvasRendered(page, 'landscape-qa');
  await page.screenshot({ path: 'qa-landscape.png' });
  await ctx.close();

  if (errors.length > 0) throw new Error(`[QA:landscape-qa] Console/Page errors:\n${errors.join('\n')}`);
  console.log('[QA] Landscape ?qa=1 loopback check PASSED');
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    await runDesktopCheck(browser);
    await runPortraitLiveWsCheck(browser);
    await runLandscapeLoopbackCheck(browser);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
