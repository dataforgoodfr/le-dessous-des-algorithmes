/**
 * Content script: i-icon next to each For You post timestamp; hover shows why.
 */

const SOURCE = "x-foryou-why";
const MARK = "data-x-why-icon";

/** @type {Map<string, any>} tweet id -> meta */
const byId = new Map();

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== SOURCE) return;
  if (data.type === "feed-items") {
    for (const item of data.items) upsert(item);
    scheduleScan();
  }
});

function upsert(item) {
  if (!item?.id) return;
  const prev = byId.get(item.id) ?? {};
  byId.set(item.id, { ...prev, ...item, why: formatWhy({ ...prev, ...item }) });
}

function fmtNum(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString("en-US");
}

function shortSource(injectionType) {
  if (!injectionType) return "unknown";
  return String(injectionType)
    .replace(/^ForYou/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2");
}

function formatWhy(item) {
  const lines = [];
  lines.push(
    `source: ${item.injectionType || "unknown"} (${shortSource(item.injectionType)})`,
  );
  if (item.component) lines.push(`component: ${item.component}`);
  if (item.promoted) lines.push("promoted: yes");

  if (item.authorHandle) {
    const follow =
      item.following === true
        ? "following"
        : item.following === false
          ? "not following"
          : "following ?";
    lines.push(`author: @${item.authorHandle} (${follow})`);
  } else if (item.following != null) {
    lines.push(`following author: ${item.following ? "yes" : "no"}`);
  }

  if (item.followedBy === true) lines.push("follows you: yes");

  lines.push(`likes: ${fmtNum(item.likes)}`);
  lines.push(`reposts: ${fmtNum(item.retweets)}`);
  lines.push(`replies: ${fmtNum(item.replies)}`);
  lines.push(`quotes: ${fmtNum(item.quotes)}`);
  lines.push(`bookmarks: ${fmtNum(item.bookmarks)}`);
  lines.push(`views: ${fmtNum(item.views)}`);
  lines.push(`id: ${item.id}`);
  return lines.join("\n");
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

function findStatusAnchors(root = document) {
  return root.querySelectorAll?.('a[href*="/status/"]') ?? [];
}

function isTimestampLabel(text) {
  const t = text
    .replace(/^[·•.\u00b7]+\s*/u, "")
    .trim()
    .toLowerCase();
  if (!t) return false;
  if (t === "now" || t === "maintenant") return true;
  return (
    /^\d+\s*[smhdwyj]$/i.test(t) ||
    /^\d+\s*(min|mins|h|hr|hrs|d|j|jour|jours|sem|wk|w|mo|m|y|an|ans)$/i.test(
      t,
    )
  );
}

function pickHeaderAnchor(anchors) {
  let best = null;
  for (const a of anchors) {
    const text = (a.textContent || "").trim();
    const aria = (a.getAttribute("aria-label") || "").toLowerCase();
    if (
      isTimestampLabel(text) ||
      /\b(20\d{2}|am|pm|at)\b/.test(aria) ||
      a.hasAttribute("data-tooltip") ||
      a.querySelector?.("time")
    ) {
      return a;
    }
    if (!best) best = a;
  }
  return best;
}

function findIconsById(id) {
  return [...document.querySelectorAll(".x-why-icon")].filter(
    (el) => el.getAttribute(MARK) === id,
  );
}

function findTipsById(id) {
  return [...document.querySelectorAll(".x-why-tooltip")].filter(
    (el) => el.getAttribute(MARK) === id,
  );
}

function removeIconAndTip(el) {
  const id = el.getAttribute(MARK);
  el.remove();
  if (!id) return;
  // Drop orphaned body-level tips when their icon goes away
  if (!findIconsById(id).length) {
    for (const tip of findTipsById(id)) tip.remove();
  }
}

function dedupeIcons(id, keepNear = null) {
  const icons = findIconsById(id);
  if (icons.length <= 1) return icons[0] ?? null;

  let keep = null;
  if (keepNear) {
    keep =
      icons.find(
        (el) =>
          el.previousElementSibling === keepNear ||
          keepNear.parentElement?.contains(el),
      ) ?? null;
  }
  if (!keep) keep = icons[0];

  suppressingMutations = true;
  for (const el of icons) {
    if (el !== keep) removeIconAndTip(el);
  }
  // Keep a single tip for this id
  const tips = findTipsById(id);
  for (let i = 1; i < tips.length; i++) tips[i].remove();
  Promise.resolve().then(() => {
    suppressingMutations = false;
  });
  return keep;
}

function ensureIcon(headerAnchor, id) {
  const existing = dedupeIcons(id, headerAnchor);
  if (existing) return false;
  if (headerAnchor.nextElementSibling?.classList?.contains("x-why-icon")) {
    return false;
  }
  if (headerAnchor.parentElement?.querySelector?.(":scope > .x-why-icon")) {
    return false;
  }

  const meta = byId.get(id);
  const why = meta?.why ?? "Not seen in HomeTimeline capture yet — scroll/refresh For You.";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "x-why-icon";
  btn.setAttribute(MARK, id);
  btn.setAttribute("aria-label", "Why is this in For You?");
  btn.appendChild(document.createTextNode("i"));

  const tip = document.createElement("div");
  tip.className = "x-why-tooltip";
  tip.setAttribute(MARK, id);
  tip.hidden = true;
  tip.textContent = why;
  // Append at document root so feed stacking contexts cannot bury it
  document.documentElement.appendChild(tip);

  function placeTip() {
    const rect = btn.getBoundingClientRect();
    const tipW = tip.offsetWidth || 260;
    const tipH = tip.offsetHeight || 160;
    let left = rect.right - tipW;
    let top = rect.bottom + 6;
    if (left < 8) left = 8;
    if (left + tipW > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - tipW - 8);
    }
    if (top + tipH > window.innerHeight - 8) {
      top = Math.max(8, rect.top - tipH - 6);
    }
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function show() {
    tip.textContent = byId.get(id)?.why ?? why;
    tip.hidden = false;
    placeTip();
    // Re-measure after paint (height depends on text)
    requestAnimationFrame(placeTip);
    dedupeIcons(id, headerAnchor);
  }
  function hide() {
    tip.hidden = true;
  }

  btn.addEventListener("mouseenter", show);
  btn.addEventListener("focus", show);
  btn.addEventListener("mouseleave", hide);
  btn.addEventListener("blur", hide);

  suppressingMutations = true;
  headerAnchor.insertAdjacentElement("afterend", btn);
  dedupeIcons(id, headerAnchor);
  Promise.resolve().then(() => {
    suppressingMutations = false;
  });
  return true;
}

function scan(root = document) {
  /** @type {Map<string, HTMLAnchorElement[]>} */
  const groups = new Map();

  for (const a of findStatusAnchors(root)) {
    const id = idFromHref(a.getAttribute("href") || "");
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(a);
  }

  let added = 0;
  for (const [id, anchors] of groups) {
    dedupeIcons(id);
    const header = pickHeaderAnchor(anchors);
    if (header && ensureIcon(header, id)) added += 1;
  }

  if (added > 0 || groups.size > 0) {
    console.debug(
      `[x-why] posts=${groups.size} knownFeed=${byId.size} iconsAdded=${added}`,
    );
  }
}

let scanTimer = null;
let suppressingMutations = false;

function scheduleScan() {
  if (suppressingMutations) return;
  if (scanTimer) return;
  scanTimer = requestAnimationFrame(() => {
    scanTimer = null;
    if (!suppressingMutations) scan();
  });
}

const observer = new MutationObserver((mutations) => {
  const relevant = mutations.some((m) => {
    for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      const el = /** @type {Element} */ (n);
      if (el.classList?.contains("x-why-icon")) continue;
      if (el.classList?.contains("x-why-tooltip")) continue;
      if (el.closest?.(".x-why-icon")) continue;
      return true;
    }
    for (const n of m.removedNodes) {
      if (n.nodeType !== 1) continue;
      const el = /** @type {Element} */ (n);
      if (el.classList?.contains("x-why-icon")) continue;
      return true;
    }
    return false;
  });
  if (relevant) scheduleScan();
});

function start() {
  document.documentElement.setAttribute("data-x-why-ext", "1");
  console.info("[x-why] content script active");
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  scheduleScan();
  setTimeout(scheduleScan, 500);
  setTimeout(scheduleScan, 1500);
  setTimeout(scheduleScan, 3000);
}

if (document.documentElement) start();
else document.addEventListener("DOMContentLoaded", start);
