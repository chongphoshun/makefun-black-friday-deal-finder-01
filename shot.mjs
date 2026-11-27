// DealHawk screenshot + control test driver (Node 22, stdlib only).
// Serves app/ on :8080 (serve.ts must be running), drives VM Chrome over CDP
// on 127.0.0.1:9222, takes the 4 screenshots in shots.json, then exercises the
// live controls: search filters, category chip, store filter, discount filter,
// sort order, new-low toggle, modal open/close. Exits 1 on any failure.
// v2 expectations (27 Nov 2026): 76 cards (0 inflated hidden), 10 new lows,
// 23 deals at 50%+, lowest-price sort starts at Peacock $2.99, Best Buy 10.
import { readFileSync, writeFileSync } from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));

async function main() {
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  let page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8080'));
  if (!page) page = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((resolve) => { const mid = ++id; pending.set(mid, resolve); ws.send(JSON.stringify({ id: mid, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return 'ERR:' + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  };
  const shot = async (file) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(new URL('./screenshots/' + file, import.meta.url), Buffer.from(r.result.data, 'base64'));
    console.log('shot', file);
  };
  const nav = async (url, w, h, mobile) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
    await send('Page.navigate', { url });
    await sleep(1200);
  };

  // --- control tests on desktop overview ---
  await nav('http://127.0.0.1:8080/', 1280, 800, false);
  const t0 = await ev(`(()=>{const cards=document.querySelectorAll('.card').length; const count=document.querySelector('#count').textContent; const errs=(window.__errs||[]); return {cards, count, errs};})()`);
  console.log('initial', JSON.stringify(t0));
  if (t0.cards !== 76) throw new Error('expected 76 cards (v2: 76 deals, 0 inflated hidden), got ' + t0.cards);
  const tSearch = await ev(`(()=>{const q=document.querySelector('#q'); q.value='Apple'; q.dispatchEvent(new Event('input',{bubbles:true})); return document.querySelectorAll('.card').length;})()`);
  console.log('search Apple ->', tSearch);
  if (tSearch < 8) throw new Error('search Apple returned ' + tSearch);
  const tSearch2 = await ev(`(()=>{const q=document.querySelector('#q'); q.value='AirPods'; q.dispatchEvent(new Event('input',{bubbles:true})); return document.querySelectorAll('.card').length;})()`);
  console.log('search AirPods ->', tSearch2);
  if (tSearch2 !== 1) throw new Error('search AirPods should be 1, got ' + tSearch2);
  await ev(`(()=>{document.querySelector('#resetBtn').click(); return 1;})()`);
  const tCat = await ev(`(()=>{const s=document.querySelector('#cat'); s.value='TV & Audio'; s.dispatchEvent(new Event('change',{bubbles:true})); return document.querySelectorAll('.card').length;})()`);
  console.log('category TV & Audio ->', tCat);
  if (tCat !== 11) throw new Error('TV & Audio should be 11, got ' + tCat);
  await ev(`(()=>{document.querySelector('#resetBtn').click(); return 1;})()`);
  const tDisc = await ev(`(()=>{const s=document.querySelector('#disc'); s.value='50'; s.dispatchEvent(new Event('change',{bubbles:true})); return document.querySelectorAll('.card').length;})()`);
  console.log('discount 50%+ ->', tDisc);
  if (tDisc < 10) throw new Error('50%+ filter returned ' + tDisc);
  await ev(`(()=>{document.querySelector('#resetBtn').click(); return 1;})()`);
  const tSort = await ev(`(()=>{const s=document.querySelector('#sort'); s.value='price'; s.dispatchEvent(new Event('change',{bubbles:true})); const first=document.querySelector('.card h3')?.textContent; const last=[...document.querySelectorAll('.card .price')].pop()?.textContent; return {first, last};})()`);
  console.log('sort lowest price ->', JSON.stringify(tSort));
  const tNew = await ev(`(()=>{document.querySelector('#resetBtn').click(); const c=document.querySelector('#newOnly'); c.checked=true; c.dispatchEvent(new Event('change',{bubbles:true})); return document.querySelectorAll('.card').length;})()`);
  console.log('new lows only ->', tNew);
  if (tNew !== 10) throw new Error('new lows only should be 10 (v2), got ' + tNew);
  const tModal = await ev(`(()=>{document.querySelector('#resetBtn').click(); document.querySelector('.card').click(); const open=!document.querySelector('#modal').hidden; const title=document.querySelector('#mTitle').textContent; document.querySelector('#mClose').click(); const closed=document.querySelector('#modal').hidden; return {open, title, closed};})()`);
  console.log('modal ->', JSON.stringify(tModal));
  if (!tModal.open || !tModal.closed) throw new Error('modal open/close failed');
  const tStore = await ev(`(()=>{const s=document.querySelector('#store'); s.value='Best Buy'; s.dispatchEvent(new Event('change',{bubbles:true})); return document.querySelectorAll('.card').length;})()`);
  console.log('store Best Buy ->', tStore);
  if (tStore < 5) throw new Error('Best Buy filter returned ' + tStore);
  await ev(`(()=>{document.querySelector('#resetBtn').click(); return 1;})()`);

  // --- screenshots ---
  for (const s of shots) {
    const v = s.viewport;
    if (s.file === '2-detail.png') {
      await nav('http://127.0.0.1:8080/', v.width, v.height, false);
      await ev(`(()=>{document.querySelector('.card').click(); return 1;})()`);
      await sleep(500);
    } else if (s.file === '3-breakdown.png') {
      await ev(`(()=>{document.querySelector('#mClose').click(); return 1;})()`);
      await nav('http://127.0.0.1:8080/?v=breakdown#breakdown', v.width, v.height, false);
      await sleep(400);
    } else {
      await nav('http://127.0.0.1:8080/', v.width, v.height, v.width < 500);
    }
    await shot(s.file);
  }
  // scroll phone shot to grid for a fuller view
  await ev(`(()=>{window.scrollTo(0, 500); return 1;})()`);
  await sleep(300);
  await shot('4-phone.png');
  ws.close();
  console.log('SHOT-TESTS-OK');
}
main().catch((e) => { console.error('SHOT-FAIL', e.message); process.exit(1); });
