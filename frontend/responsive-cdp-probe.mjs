import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromePath = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'pacs-responsive-cdp-'));
const port = 9347;
const browser = spawn(chromePath, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-extensions',
  '--disable-background-networking', '--no-first-run', `--user-data-dir=${profile}`,
  `--remote-debugging-port=${port}`, 'http://127.0.0.1:5173/responsive-probe.html',
], { stdio: 'ignore' });

try {
  let targets;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      if (targets.some((target) => target.type === 'page')) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const target = targets?.find((candidate) => candidate.type === 'page');
  if (!target) throw new Error('Chrome DevTools page target was not created');

  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');

  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [768, 1024], [390, 844]]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width <= 560,
    });
    await new Promise((resolve) => setTimeout(resolve, 350));
    const expression = `JSON.stringify((() => {
      const main = document.querySelector('.main');
      const panel = document.querySelector('.inventory-panel');
      const tableWrap = document.querySelector('.inventory-table-scroll');
      const table = document.querySelector('.inventory-table');
      const firstRow = document.querySelector('.inventory-table tbody tr');
      const verticalScrollers = [...document.querySelectorAll('*')].filter((el) => {
        const overflowY = getComputedStyle(el).overflowY;
        return ['auto', 'scroll'].includes(overflowY) && el.scrollHeight > el.clientHeight + 1;
      }).map((el) => el.className?.baseVal ?? el.className ?? el.tagName);
      return {
        viewport: [innerWidth, innerHeight],
        document: [document.documentElement.clientWidth, document.documentElement.scrollWidth, document.documentElement.clientHeight, document.documentElement.scrollHeight],
        main: main && [Math.round(main.getBoundingClientRect().left), main.clientWidth, main.scrollWidth],
        panel: panel && [panel.clientWidth, panel.scrollWidth],
        tableWrap: tableWrap && [tableWrap.clientWidth, tableWrap.scrollWidth, getComputedStyle(tableWrap).overflowX, getComputedStyle(tableWrap).overflowY],
        table: table && [table.clientWidth, table.scrollWidth, getComputedStyle(table).display],
        rowHeight: firstRow && Math.round(firstRow.getBoundingClientRect().height),
        responsiveCards: Boolean(table?.matches('.responsive-cards')) && innerWidth <= 1100,
        verticalScrollers,
        menuToggle: document.querySelector('.menu-toggle') && getComputedStyle(document.querySelector('.menu-toggle')).display,
        sidebarClose: document.querySelector('.sidebar-close') && getComputedStyle(document.querySelector('.sidebar-close')).display,
      };
    })())`;
    const evaluation = await send('Runtime.evaluate', { expression, returnByValue: true });
    console.log(`${width} x ${height}: ${evaluation.result.value}`);
    if (width === 1366 || width === 390) {
      if (width === 1366) {
        await send('Runtime.evaluate', { expression: "document.querySelector('.inventory-action-row button')?.click()" });
        await new Promise((resolve) => setTimeout(resolve, 150));
        const details = await send('Runtime.evaluate', {
          expression: "JSON.stringify({expanded: Boolean(document.querySelector('.inventory-details')), documentWidth: [document.documentElement.clientWidth, document.documentElement.scrollWidth], table: [document.querySelector('.inventory-table').clientWidth, document.querySelector('.inventory-table').scrollWidth], detailWidth: document.querySelector('.inventory-details')?.clientWidth, detailFields: [...document.querySelectorAll('.inventory-details .inventory-detail-sort')].map((el) => el.textContent.trim())})",
          returnByValue: true,
        });
        console.log(`1366 x 768 details: ${details.result.value}`);
      }
      const screenshot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await writeFile(join(tmpdir(), `pacs-responsive-${width}.png`), Buffer.from(screenshot.data, 'base64'));
    }
  }
  socket.close();
} finally {
  browser.kill();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 }).catch(() => {});
}
