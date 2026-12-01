/**
 * Floating multi-select on For You: blur selected sources + live % from sample.
 */

const SOURCE = "x-foryou-filter";

const CATEGORIES = [
  { id: "phoenix", label: "Phoenix" },
  { id: "phoenixCold", label: "Phoenix Cold" },
  { id: "viral", label: "Viral (Popular)" },
  { id: "inNetwork", label: "In Network" },
  { id: "promoted", label: "Promoted" },
];

/** @type {Map<string, string|null>} tweetId -> category */
const byId = new Map();

/** @type {Set<string>} */
const selected = new Set();

let panel = null;
let sampleStatus = {
  total: 0,
  pages: 0,
  paging: false,
  target: 300,
  error: null,
};

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== SOURCE) return;

  if (data.type === "sample-reset") {
    byId.clear();
    updateStats();
    scheduleApply();
  }

  if (data.type === "feed-items") {
    for (const item of data.items || []) {
      if (!item?.id) continue;
      byId.set(String(item.id), item.category || null);
    }
    updateStats();
    scheduleApply();
  }

  if (data.type === "sample-status") {
    sampleStatus = {
      total: data.total ?? 0,
      pages: data.pages ?? 0,
      paging: Boolean(data.paging),
      target: data.target ?? 300,
      error: data.error || null,
    };
    updateStats();
  }
});

function isForYouHome() {
  const path = location.pathname.replace(/\/$/, "") || "/";
  return path === "/home" || path === "/";
}

function countsByCategory() {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));
  let known = 0;
  for (const cat of byId.values()) {
    if (!cat || !(cat in counts)) continue;
    counts[cat] += 1;
    known += 1;
  }
  return { counts, known };
}

function updateStats() {
  if (!panel) return;
  const { counts, known } = countsByCategory();
  const n = known || byId.size;

  for (const c of CATEGORIES) {
    const el = panel.querySelector(`[data-pct="${c.id}"]`);
    if (!el) continue;
    const count = counts[c.id];
    if (!n) {
      el.textContent = "—";
      continue;
    }
    const pct = Math.round((count / n) * 100);
    el.textContent = `${pct}% · ${count}`;
  }

  const status = panel.querySelector(".x-filter-status");
  if (status) {
    const sampling = sampleStatus.paging ? " · sampling…" : "";
    const unknown = byId.size - known;
    const extra = unknown > 0 ? ` · ${unknown} other` : "";
    status.textContent = `n=${n}${extra}${sampling}`;
  }
  const err = panel.querySelector(".x-filter-error");
  if (err) {
    err.textContent = sampleStatus.error || "";
    err.hidden = !sampleStatus.error;
  }
}

function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement("aside");
  panel.className = "x-filter-panel";
  panel.innerHTML = `<h2>Blur sources</h2>
    ${CATEGORIES.map(
      (c) =>
        `<label>
          <span class="left">
            <input type="checkbox" data-cat="${c.id}" />
            <span>${c.label}</span>
          </span>
          <span class="pct" data-pct="${c.id}">—</span>
        </label>`,
    ).join("")}
    <p class="x-filter-status">n=0</p>
    <p class="x-filter-error" hidden></p>
    <p class="hint">Checked = blurred. Auto-samples HomeTimeline.</p>`;

  panel.addEventListener("change", (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.cat) return;
    if (input.checked) selected.add(input.dataset.cat);
    else selected.delete(input.dataset.cat);
    applyBlur();
  });

  document.documentElement.appendChild(panel);
  updateStats();
  return panel;
}

function updatePanelVisibility() {
  ensurePanel();
  panel.hidden = !isForYouHome();
}

function idFromHref(href) {
  try {
    const u = new URL(href, location.origin);
    const m = u.pathname.match(/\/status\/(\d+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function tweetCardFromAnchor(a) {
  return (
    a.closest?.('article[data-testid="tweet"]') ||
    a.closest?.("article") ||
    null
  );
}

function applyBlur() {
  for (const el of document.querySelectorAll(".x-filter-blurred")) {
    el.classList.remove("x-filter-blurred");
  }
  if (!selected.size || !isForYouHome()) return;

  /** @type {Map<string, Element>} */
  const cards = new Map();
  for (const a of document.querySelectorAll('a[href*="/status/"]')) {
    const id = idFromHref(a.getAttribute("href") || "");
    if (!id || cards.has(id)) continue;
    const card = tweetCardFromAnchor(a);
    if (card) cards.set(id, card);
  }

  for (const [id, card] of cards) {
    const cat = byId.get(id);
    if (cat && selected.has(cat)) card.classList.add("x-filter-blurred");
  }
}

let applyTimer = null;
function scheduleApply() {
  if (applyTimer) return;
  applyTimer = requestAnimationFrame(() => {
    applyTimer = null;
    updatePanelVisibility();
    applyBlur();
    updateStats();
  });
}

const observer = new MutationObserver(() => scheduleApply());

function start() {
  updatePanelVisibility();
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  window.addEventListener("popstate", scheduleApply);
  const wrap = (fn) =>
    function (...args) {
      const ret = fn.apply(this, args);
      scheduleApply();
      return ret;
    };
  history.pushState = wrap(history.pushState.bind(history));
  history.replaceState = wrap(history.replaceState.bind(history));
  setTimeout(scheduleApply, 500);
  setTimeout(scheduleApply, 1500);
  console.info("[x-filter] active");
}

if (document.documentElement) start();
else document.addEventListener("DOMContentLoaded", start);
