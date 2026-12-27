import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Use an already installed browser and Node's WebSocket; no test dependencies.
export async function launchBrowser({ nativeZoom = false, visible = false } = {}) {
  const executable = [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(candidate => candidate && existsSync(candidate));
  if (!executable) throw new Error('Set CHROME_PATH to an installed Chromium browser.');
  const temporaryRoot = await realpath(tmpdir());
  const profile = await mkdtemp(path.join(temporaryRoot, 'anaya-responsive-'));
  const zoomExtension = path.join(profile, 'test-zoom');
  if (nativeZoom) {
    // Test-only extension in this disposable profile. This invokes actual tab
    // zoom; CDP pageScaleFactor would test pinch magnification instead.
    await mkdir(zoomExtension);
    await writeFile(path.join(zoomExtension, 'manifest.json'), JSON.stringify({
      manifest_version: 3, name: 'Storefront isolated zoom test', version: '1.0.0',
      permissions: ['fontSettings'],
      background: { service_worker: 'background.js' },
      content_scripts: [{ matches: ['http://127.0.0.1/*', 'http://localhost/*'], js: ['content.js'] }],
    }));
    await writeFile(path.join(zoomExtension, 'background.js'), `
      chrome.runtime.onMessage.addListener((message, sender, respond) => {
        if (message.type !== 'storefront-test-setting' || !sender.tab) return;
        if (message.setting === 'font') {
          chrome.fontSettings.setDefaultFontSize({pixelSize:message.value}, () => {
            if (chrome.runtime.lastError) return respond({error:chrome.runtime.lastError.message});
            chrome.fontSettings.getDefaultFontSize({}, result => respond({value:result.pixelSize}));
          });
        } else {
          chrome.tabs.setZoom(sender.tab.id, message.value)
            .then(() => chrome.tabs.getZoom(sender.tab.id))
            .then(zoom => respond({ value:zoom }), error => respond({ error:error.message }));
        }
        return true;
      });
    `);
    await writeFile(path.join(zoomExtension, 'content.js'), `
      window.addEventListener('message', async event => {
        if (event.source !== window || event.data?.type !== 'storefront-test-setting-request') return;
        const result = await chrome.runtime.sendMessage({ type: 'storefront-test-setting', setting:event.data.setting, value:event.data.value });
        window.postMessage({ type: 'storefront-test-setting-result', ...result }, location.origin);
      });
    `);
  }
  const processHandle = spawn(executable, [...(visible ? ['--start-maximized'] : ['--headless=new']), '--remote-debugging-port=0',
    ...(nativeZoom ? [`--load-extension=${zoomExtension}`, `--disable-extensions-except=${zoomExtension}`] : []),
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { processHandle.kill(); reject(new Error('Browser startup timed out')); }, 60000);
    processHandle.on('error', reject);
    processHandle.stderr.on('data', chunk => {
      const match = String(chunk).match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let sequence = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      clearTimeout(entry.timer); pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    } else for (const callback of listeners.get(message.method) ?? []) callback(message.params);
  };
  let sessionId;
  const send = (method, params = {}, browser = false) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 30000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params, ...(!browser && sessionId ? { sessionId } : {}) }));
  });
  const { targetId } = visible
    ? (await send('Target.getTargets', {}, true)).targetInfos.find(t => t.type === 'page')
    : await send('Target.createTarget', { url: 'about:blank' }, true);
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }, true));
  try { await send('Page.enable'); await send('Runtime.enable'); }
  catch (error) {
    await send('Browser.close', {}, true).catch(() => {});
    socket.close(); processHandle.kill(); throw error;
  }
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ': ' + result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  const changeBrowserSetting = (setting, value) => {
      if (!nativeZoom) throw new Error('Launch with nativeZoom enabled to test browser zoom.');
      return evaluate(`new Promise((resolve, reject) => {
        const timer = setTimeout(() => { window.removeEventListener('message', receive); reject(new Error('Native zoom extension did not respond')); }, 5000);
        function receive(event) {
          if (event.source !== window || event.data?.type !== 'storefront-test-setting-result') return;
          clearTimeout(timer); window.removeEventListener('message', receive);
          if (event.data.error) reject(new Error(event.data.error)); else resolve(event.data.value);
        }
        window.addEventListener('message', receive);
        window.postMessage({ type: 'storefront-test-setting-request', setting:${JSON.stringify(setting)}, value:${JSON.stringify(value)} }, location.origin);
      })`);
  };
  return {
    send, evaluate,
    closed: new Promise(resolve => socket.addEventListener('close',resolve)),
    async mobileViewport(width,height) {
      // Use the host display scale for cross-site frames (Chromium 590532657).
      const scale = Math.min(1, await evaluate('innerHeight') / height);
      await send('Emulation.setDeviceMetricsOverride', {
        width,height,mobile:true,deviceScaleFactor:0,screenWidth:width,screenHeight:height,scale,
      });
      await send('Emulation.setTouchEmulationEnabled',{enabled:true});
      const version = (await send('Browser.getVersion',{},true)).product.split('/')[1];
      await send('Emulation.setUserAgentOverride',{
        userAgent:'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+version+' Mobile Safari/537.36',
        platform:'Android',
      });
    },
    setBrowserZoom: factor => changeBrowserSetting('zoom',factor),
    setDefaultFontSize: size => changeBrowserSetting('font',size),
    on(method, callback) { listeners.set(method, [...listeners.get(method) ?? [], callback]); },
    async viewport(width, height = 900, touch = false) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setTouchEmulationEnabled', { enabled: touch });
      await new Promise(resolve => setTimeout(resolve, 100));
    },
    async waitFor(expression, timeout = 30000) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await evaluate(`Boolean(${expression})`)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw new Error(`Condition timed out: ${expression}`);
    },
    async screenshot(file) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(file, Buffer.from(data, 'base64'));
    },
    async close() {
      if (socket.readyState === WebSocket.OPEN) await send('Browser.close', {}, true).catch(() => {});
      socket.close();
      await new Promise(resolve => setTimeout(resolve, 500));
      const resolvedProfile = await realpath(profile);
      if (!resolvedProfile.startsWith(temporaryRoot + path.sep) || !path.basename(resolvedProfile).startsWith('anaya-responsive-')) {
        throw new Error('Refusing to remove a browser profile outside the task temporary directory');
      }
      await rm(resolvedProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    },
  };
}
