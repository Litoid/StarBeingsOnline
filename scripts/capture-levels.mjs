// made by alienGraphs | scripts/capture-levels.mjs
// Headless Chrome CDP visual proof harness: captures frozen LEVEL frames, telemetry, and asserts 0 errors.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ===== CONFIGURATION =====
const PORT = Number(process.env.CAPTURE_PORT || 8189);
const DEBUG_PORT = Number(process.env.CDP_PORT || 9229);
const BASE_URL = process.env.CAPTURE_URL || `http://127.0.0.1:${PORT}`;
const OUT_DIR = process.env.CAPTURE_OUT_DIR || '/tmp/sbo-capture';
const CHROME_BIN = process.env.CHROME_BIN || '/usr/bin/google-chrome';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* waiting */
    }
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

// ===== MINIMAL ZERO-DEP CDP CLIENT =====
class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const txt = msg.params?.exceptionDetails?.text || 'Uncaught exception';
        this.errors.push(`pageerror: ${txt}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        this.errors.push(`console.error: ${args}`);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(`Eval failed: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

// ===== CAPTURE ONE VIEWPORT SCENARIO =====
async function captureShot(cdp, shot) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: shot.width,
    height: shot.height,
    deviceScaleFactor: 1,
    mobile: shot.mobile,
  });
  await cdp.send('Page.navigate', { url: shot.url });
  await sleep(1600);

  const ready = await cdp.evalJs(`(async () => {
    for (let i = 0; i < 40; i++) {
      if (window.__sboScene && document.getElementById('game-canvas')) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  })()`);
  if (!ready) throw new Error(`Scene did not boot for ${shot.name}`);

  if (shot.script) {
    await cdp.evalJs(shot.script);
    await sleep(450);
  }

  const telemetry = await cdp.evalJs('window.__sboScene.getTelemetry()');
  const shotData = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const outPath = join(OUT_DIR, `${shot.name}.png`);
  writeFileSync(outPath, Buffer.from(shotData.data, 'base64'));
  return { name: shot.name, width: shot.width, height: shot.height, path: outPath, telemetry };
}

// ===== MAIN ENTRY =====
async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const serverProc = process.env.CAPTURE_URL
    ? null
    : spawn('node', ['server/dist/index.js'], {
        env: { ...process.env, PORT: String(PORT) },
        stdio: 'ignore',
      });

  const chromeProc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      `--remote-debugging-port=${DEBUG_PORT}`,
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--window-size=1280,720',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  try {
    await waitForHttp(`${BASE_URL}/healthz`);
    await waitForHttp(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
    const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error('No debuggable Chrome page target found');

    const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const baseQuery = 'qa=1&capture=1&freeze=1.5&seed=1337';
    const snapPlaza = 'window.__sboScene.snapCamera(64, 61);';
    const shots = [
      { name: 'desktop-starhaven-l3-day', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=0&level=3&mood=day`, script: snapPlaza },
      { name: 'desktop-starhaven-l4-day', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=0&level=4&mood=day`, script: snapPlaza },
      { name: 'desktop-starhaven-l5-day', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=0&level=5&mood=day`, script: snapPlaza },
      { name: 'desktop-starhaven-l6-day', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=0&level=6&mood=day`, script: snapPlaza },
      { name: 'desktop-starhaven-l6-evening', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=0&level=6&mood=evening`, script: snapPlaza },
      { name: 'desktop-starhaven-l6-night', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=0&level=6&mood=night`, script: snapPlaza },
      { name: 'mobile-starhaven-l6-day', width: 390, height: 844, mobile: true, url: `${BASE_URL}/?${baseQuery}&map=0&level=6&mood=day`, script: snapPlaza },
      { name: 'desktop-nebula-l6-day', width: 1280, height: 720, mobile: false, url: `${BASE_URL}/?${baseQuery}&map=1&level=6&mood=day`, script: snapPlaza },
      {
        name: 'desktop-starhaven-l6-combat',
        width: 1280,
        height: 720,
        mobile: false,
        url: `${BASE_URL}/?qa=1&capture=1&seed=1337&map=0&level=6&mood=evening`,
        script: 'window.__sboScene.snapCamera(64, 62); window.__sboScene.demoCombatEffects();',
      },
    ];

    const results = [];
    for (const shot of shots) {
      results.push(await captureShot(cdp, shot));
    }
    const errors = [...cdp.errors];
    cdp.close();

    writeFileSync(join(OUT_DIR, 'capture-report.json'), JSON.stringify({ results, errors }, null, 2));
    for (const r of results) {
      const t = r.telemetry || {};
      console.log(
        `[CAPTURE] ${r.name} (${r.width}x${r.height}) | L${t.level} mood=${t.mood} hero=${t.heroMode} hdr=${t.hdrActive} bloom=${t.bloomActive} calls=${t.calls} tris=${t.triangles} fps=${t.fps}`,
      );
    }
    if (errors.length > 0) {
      console.error('[CAPTURE] Errors detected:\n' + errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log(`[CAPTURE] PASS (0 console/page errors) -> ${OUT_DIR}`);
    }
  } finally {
    chromeProc.kill('SIGTERM');
    serverProc?.kill('SIGTERM');
  }
}

void main();
