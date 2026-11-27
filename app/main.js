// DealHawk — Black Friday 2026. Vanilla ES module, no network, no library.
// All rendering is computed from data.js, so every number on the page reconciles:
// card count = counter, total saved = sum of per-deal savings, tables = same data.
import { DEALS, CATEGORIES, STORES, CHECKED_AT, SIGNAL_LABEL, pct, saved } from "./data.js";

const $ = (s) => document.querySelector(s);
const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const state = { q: "", cat: "", store: "", disc: 0, sig: "", sort: "pct", newOnly: false, hideInf: true };

// ---- hero stats (computed, never hand-typed) ----
(function stats() {
  const totalSaved = DEALS.reduce((a, d) => a + saved(d), 0);
  const avgPct = Math.round(DEALS.reduce((a, d) => a + pct(d), 0) / DEALS.length);
  const newLows = DEALS.filter((d) => d.signal === "new-low").length;
  const best = [...DEALS].filter((d) => d.signal !== "inflated").sort((a, b) => pct(b) - pct(a))[0];
  $("#stats").innerHTML = [
    [DEALS.length, "real deals checked"],
    [STORES.length, "stores"],
    [CATEGORIES.length, "categories"],
    [newLows, "new lowest-ever prices"],
    [money(Math.round(totalSaved)), "total you could save"],
    [avgPct + "%", "average discount"],
  ].map(([b, l]) => `<div class="stat"><b>${b}</b><span>${l}</span></div>`).join("");
  $("#checkedLine").textContent = `Prices checked ${CHECKED_AT} · Deepest cut: ${best.name} at ${pct(best)}% off`;
})();

// ---- countdown to the end of Cyber Monday (Mon 30 Nov 2026, 23:59 WIB) ----
(function countdown() {
  const end = new Date("2026-11-30T23:59:59+07:00").getTime();
  const tick = () => {
    const ms = Math.max(0, end - Date.now());
    const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
    $("#countdown").textContent = ms === 0 ? "Cyber Monday is over" : `${d}d ${h}h ${m}m`;
  };
  tick(); setInterval(tick, 30000);
})();

// ---- theme toggle (persisted) ----
(function theme() {
  const root = document.documentElement;
  const savedTheme = localStorage.getItem("dealhawk-theme");
  if (savedTheme) root.dataset.theme = savedTheme;
  const btn = $("#themeBtn");
  const paint = () => { btn.textContent = root.dataset.theme === "dark" ? "☀️ Light" : "🌙 Dark"; };
  paint();
  btn.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "" : "dark";
    localStorage.setItem("dealhawk-theme", root.dataset.theme);
    paint();
  });
})();

// ---- filter controls ----
const catSel = $("#cat"), storeSel = $("#store");
CATEGORIES.forEach((c) => catSel.insertAdjacentHTML("beforeend", `<option>${esc(c)}</option>`));
STORES.forEach((s) => storeSel.insertAdjacentHTML("beforeend", `<option>${esc(s)}</option>`));
$("#chips").innerHTML = `<button class="chip on" data-cat="" type="button">All</button>` +
  CATEGORIES.map((c) => `<button class="chip" data-cat="${esc(c)}" type="button">${esc(c)}</button>`).join("");
$("#chips").addEventListener("click", (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  state.cat = b.dataset.cat; catSel.value = state.cat;
  document.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === b));
  render();
});

function filtered() {
  let list = DEALS.filter((d) => {
    if (state.q) {
      const hay = (d.name + " " + d.brand + " " + d.store + " " + d.cat).toLowerCase();
      if (!hay.includes(state.q)) return false;
    }
    if (state.cat && d.cat !== state.cat) return false;
    if (state.store && d.store !== state.store) return false;
    if (pct(d) < state.disc) return false;
    if (state.sig && d.signal !== state.sig) return false;
    if (state.newOnly && d.signal !== "new-low") return false;
    if (state.hideInf && d.signal === "inflated") return false;
    return true;
  });
  const rank = { "new-low": 0, strong: 1, routine: 2, inflated: 3 };
  const sorts = {
    pct: (a, b) => pct(b) - pct(a) || saved(b) - saved(a),
    saved: (a, b) => saved(b) - saved(a),
    price: (a, b) => a.sale - b.sale,
    newlow: (a, b) => rank[a.signal] - rank[b.signal] || pct(b) - pct(a),
    az: (a, b) => a.name.localeCompare(b.name),
  };
  return list.sort(sorts[state.sort]);
}

function card(d) {
  return `<article class="card" tabindex="0" data-id="${d.id}" role="button" aria-label="${esc(d.name)} details">
    <div class="meta"><span>${esc(d.store)}</span><span>${esc(d.cat)}</span></div>
    <h3>${esc(d.name)}</h3>
    <div><span class="badge ${d.signal}">${SIGNAL_LABEL[d.signal]}</span></div>
    <div class="price">${money(d.sale)} <s>${money(d.usual)}</s></div>
    <div><span class="off">${pct(d)}% off</span> · save ${money(saved(d))}</div>
    <p class="why">${esc(d.evidence)}</p>
    <p class="checked">Checked ${esc(CHECKED_AT)} via ${esc(d.via)}</p>
    <span class="view">View at ${esc(d.store)} ↗</span>
  </article>`;
}

function render() {
  const list = filtered();
  $("#grid").innerHTML = list.map(card).join("");
  $("#count").textContent = `${list.length} of ${DEALS.length} deals`;
  $("#empty").hidden = list.length > 0;
}

$("#q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
catSel.addEventListener("change", (e) => { state.cat = e.target.value; syncChips(); render(); });
storeSel.addEventListener("change", (e) => { state.store = e.target.value; render(); });
$("#disc").addEventListener("change", (e) => { state.disc = Number(e.target.value); render(); });
$("#sig").addEventListener("change", (e) => { state.sig = e.target.value; render(); });
$("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
$("#newOnly").addEventListener("change", (e) => { state.newOnly = e.target.checked; render(); });
$("#hideInf").addEventListener("change", (e) => { state.hideInf = e.target.checked; render(); });
function syncChips() {
  document.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x.dataset.cat === state.cat));
}
function resetAll() {
  Object.assign(state, { q: "", cat: "", store: "", disc: 0, sig: "", sort: "pct", newOnly: false, hideInf: true });
  $("#q").value = ""; catSel.value = ""; storeSel.value = ""; $("#disc").value = "0"; $("#sig").value = "";
  $("#sort").value = "pct"; $("#newOnly").checked = false; $("#hideInf").checked = true;
  syncChips(); render();
}
$("#resetBtn").addEventListener("click", resetAll);
$("#emptyReset").addEventListener("click", resetAll);

// ---- card click / keyboard opens the detail modal ----
$("#grid").addEventListener("click", (e) => {
  const el = e.target.closest(".card"); if (el) openModal(Number(el.dataset.id));
});
$("#grid").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { const el = e.target.closest(".card"); if (el) openModal(Number(el.dataset.id)); }
});

function openModal(id) {
  const d = DEALS.find((x) => x.id === id); if (!d) return;
  $("#mCat").textContent = `${d.store} · ${d.cat} · ${d.brand}`;
  $("#mTitle").textContent = d.name;
  $("#mBadge").innerHTML = `<span class="badge ${d.signal}">${SIGNAL_LABEL[d.signal]}</span>`;
  $("#mSale").textContent = money(d.sale);
  $("#mUsual").textContent = money(d.usual);
  $("#mPct").textContent = `${pct(d)}% off`;
  $("#mSave").textContent = `You save ${money(saved(d))} vs the usual price of ${money(d.usual)}.`;
  $("#mWhy").textContent = d.evidence;
  $("#mCheck").textContent = `Price read ${CHECKED_AT} via ${d.via}, which printed both the sale price (${money(d.sale)}) and the usual price (${money(d.usual)}) at ${d.store}.`;
  const link = $("#mLink");
  link.href = d.url; link.textContent = `View at ${d.store} ↗`;
  const sim = DEALS.filter((x) => x.id !== d.id && (x.cat === d.cat || x.store === d.store))
    .sort((a, b) => pct(b) - pct(a)).slice(0, 4);
  $("#mSimilar").innerHTML = sim.map((x) =>
    `<li><a href="#" data-sim="${x.id}">${esc(x.name)}</a> — ${money(x.sale)} <s>${money(x.usual)}</s> (${pct(x)}% off, ${esc(x.store)})</li>`).join("");
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
}
$("#mSimilar").addEventListener("click", (e) => {
  const a = e.target.closest("[data-sim]"); if (!a) return;
  e.preventDefault(); openModal(Number(a.dataset.sim));
});
function closeModal() { $("#modal").hidden = true; document.body.style.overflow = ""; }
$("#mClose").addEventListener("click", closeModal);
$("#modal").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

// ---- Top New Lows (sorted by % off) ----
(function topNewLows() {
  const lows = DEALS.filter((d) => d.signal === "new-low").sort((a, b) => pct(b) - pct(a));
  $("#newLowList").innerHTML = lows.map((d, i) =>
    `<li><span class="rank">${i + 1}</span><span class="nm">${esc(d.name)} <span style="color:var(--muted)">· ${esc(d.store)}</span></span><span class="pr"><s>${money(d.usual)}</s> ${money(d.sale)} · ${pct(d)}% off</span></li>`).join("");
})();

// ---- breakdown tables (computed from the same data) ----
function groupBy(key) {
  const m = new Map();
  DEALS.forEach((d) => {
    const k = d[key];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(d);
  });
  return [...m.entries()].map(([k, arr]) => ({
    k, n: arr.length,
    avg: Math.round(arr.reduce((a, d) => a + pct(d), 0) / arr.length),
    best: [...arr].filter((d) => d.signal !== "inflated").sort((a, b) => pct(b) - pct(a))[0],
    most: [...arr].sort((a, b) => saved(b) - saved(a))[0],
  })).sort((a, b) => b.n - a.n);
}
$("#catTable tbody").innerHTML = groupBy("cat").map((r) =>
  `<tr><td>${esc(r.k)}</td><td class="num">${r.n}</td><td class="num">${r.avg}%</td><td>${esc(r.best.name)} · ${pct(r.best)}% off</td></tr>`).join("");
$("#storeTable tbody").innerHTML = groupBy("store").map((r) =>
  `<tr><td>${esc(r.k)}</td><td class="num">${r.n}</td><td class="num">${r.avg}%</td><td>${money(saved(r.most))} on ${esc(r.most.name)}</td></tr>`).join("");

render();
