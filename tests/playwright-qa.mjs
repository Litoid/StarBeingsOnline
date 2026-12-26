// made by alienGraphs | tests/playwright-qa.mjs
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';

async function assertCanvasRendered(page, label) {
  const nonEmpty = await page.evaluate(() => {
    const c = document.getElementById('game-canvas');
    if (!(c instanceof HTMLCanvasElement) || c.width === 0 || c.height === 0) return false;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    const data = ctx.getImageData(Math.floor(c.width * 0.5), Math.floor(c.height * 0.5), 1, 1).data;
    return (data[0] ?? 0) + (data[1] ?? 0) + (data[2] ?? 0) > 0;
  });
  if (!nonEmpty) throw new Error(`[QA:${label}] Game canvas rendered blank pixel at center`);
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
  await page.waitForTimeout(500);
  await assertCanvasRendered(page, 'portrait-live');

  // Exercise attack stick tap & spell orb drag-aim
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

  if (errors.length > 0) {
    throw new Error(`[QA:portrait-live] Console/Page errors:\n${errors.join('\n')}`);
  }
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
  await page.waitForTimeout(500);
  await assertCanvasRendered(page, 'landscape-qa');
  await page.screenshot({ path: 'qa-landscape.png' });
  await ctx.close();

  if (errors.length > 0) {
    throw new Error(`[QA:landscape-qa] Console/Page errors:\n${errors.join('\n')}`);
  }
  console.log('[QA] Landscape ?qa=1 loopback check PASSED');
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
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
