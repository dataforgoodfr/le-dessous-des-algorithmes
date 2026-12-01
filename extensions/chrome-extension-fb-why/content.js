/**
 * UI click: find post ⋯ menus → Pourquoi je vois… for top visible units.
 */

const SOURCE = "fb-why-top10";
const TARGET_OK = 5;
const MAX_ATTEMPTS = 14;
const MAX_SCROLL_ROUNDS = 12;

const WHY_RE =
  /pourquoi (je vois|vous voyez) cette (publication|publicit[ée])|why am i seeing this( (post|ad))?/i;
const WHY_DIALOG_RE =
  /pourquoi (je vois|vous voyez)|why am i seeing|vous suivez|you follow|est populaire|is popular|publicit|advertiser|sponsored|suggestion|int[ée]ress/i;
const MORE_RE = /plus d['’]options|more options|voir plus|see more options/i;
const MENU_BTN_RE =
  /actions (pour|for) (cette|this) (publication|post)|actions pour cette publicit|actions for this (post|ad)|ouvrir le menu|open (the )?menu|more about this|en savoir plus/i;

/** @type {Map<string, object>} */
const results = new Map();
/** @type {{ key: string, label: string, isAd: boolean }[]} */
let items = [];
let statusMsg = "Click Fetch whys (UI).";
let running = false;
let panel = null;
let lastError = "";

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== SOURCE) return;
  if (data.type === "why" && data.key) {
    results.set(data.key, data.why);
    render();
  }
  if (data.type === "state" && data.whys) {
    for (const [k, v] of Object.entries(data.whys)) results.set(k, v);
    render();
  }
});

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function visible(el) {
  if (!el || !(el instanceof Element)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (r.bottom < -40 || r.top > window.innerHeight + 40) return false;
  const st = getComputedStyle(el);
  return st.visibility !== "hidden" && st.display !== "none";
}

function textOf(el) {
  return (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
}

/** Climb to a reasonable post card containing the ⋯ button. */
function postRootFromMenu(btn) {
  let el = btn;
  for (let i = 0; i < 25 && el; i++) {
    if (el.getAttribute?.("role") === "article") return el;
    el = el.parentElement;
  }
  // Size-based climb
  el = btn.parentElement;
  for (let i = 0; i < 20 && el; i++) {
    const r = el.getBoundingClientRect();
    if (r.height > 160 && r.width > 300) return el;
    el = el.parentElement;
  }
  return btn.parentElement;
}

/**
 * Discover posts via their ⋯ / Actions buttons (more reliable than role=article).
 * @returns {{ root: Element, menuBtn: Element }[]}
 */
function findPostTargets() {
  const buttons = [
    ...document.querySelectorAll("[aria-label]"),
    ...document.querySelectorAll('[role="button"]'),
  ];
  const seen = new Set();
  const out = [];

  for (const b of buttons) {
    if (!visible(b)) continue;
    const label = (b.getAttribute("aria-label") || "").trim();
    if (!label || !MENU_BTN_RE.test(label)) continue;

    const root = postRootFromMenu(b);
    if (!root || seen.has(root)) continue;
    // Avoid tiny comment menus
    const r = root.getBoundingClientRect();
    if (r.height < 80) continue;

    seen.add(root);
    out.push({ root, menuBtn: b, menuLabel: label });
  }

  out.sort(
    (a, b) =>
      a.root.getBoundingClientRect().top - b.root.getBoundingClientRect().top,
  );
  return out;
}

function debugCounts() {
  const targets = findPostTargets();
  const articles = document.querySelectorAll('[role="article"]').length;
  const actionLabels = [...document.querySelectorAll("[aria-label]")]
    .map((el) => el.getAttribute("aria-label") || "")
    .filter((l) => /action|menu|option|publication|post/i.test(l))
    .slice(0, 8);
  return {
    matched: targets.length,
    articles,
    sampleLabels: actionLabels,
  };
}

function isAdRoot(root) {
  const t = textOf(root).slice(0, 500);
  return /sponsored|publicit[ée]|sponsorisé/i.test(t);
}

/** Short post label — avoid “Facebook Facebook Facebook…” chrome dumps. */
function postLabel(root, fallback) {
  const lines = textOf(root)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 12)) {
    if (line.length < 3 || line.length > 90) continue;
    if (/^(facebook|j['’]aime|like|comment|partag|share|·)/i.test(line)) {
      continue;
    }
    if (/^(il y a |ago$|\d+\s*(min|h|d|j)\b)/i.test(line)) continue;
    return line;
  }
  return (fallback || "Post").slice(0, 80);
}

function menuRoots() {
  return [
    ...document.querySelectorAll('[role="menu"]'),
    ...document.querySelectorAll('[role="dialog"]'),
    ...document.querySelectorAll('[role="listbox"]'),
  ].filter(visible);
}

function findInMenus(regex) {
  const pools = [
    ...menuRoots(),
    document.body,
  ];
  for (const root of pools) {
    if (!root) continue;
    const candidates = [
      ...root.querySelectorAll('[role="menuitem"]'),
      ...root.querySelectorAll('[role="menuitemradio"]'),
      ...root.querySelectorAll('[role="button"]'),
      ...root.querySelectorAll("span, div, a"),
    ];
    for (const el of candidates) {
      if (!visible(el)) continue;
      const t = (el.getAttribute("aria-label") || textOf(el) || "").trim();
      if (t && regex.test(t) && t.length < 140) return el;
    }
  }
  return null;
}

function clickEl(el) {
  if (!el) return false;
  try {
    el.scrollIntoView({ block: "center", inline: "nearest" });
  } catch {
    /* ignore */
  }
  const opts = { bubbles: true, cancelable: true, view: window, buttons: 1 };
  el.dispatchEvent(new PointerEvent("pointerover", opts));
  el.dispatchEvent(new PointerEvent("pointerenter", opts));
  el.dispatchEvent(new MouseEvent("mouseover", opts));
  el.dispatchEvent(new PointerEvent("pointerdown", opts));
  el.dispatchEvent(new MouseEvent("mousedown", opts));
  el.dispatchEvent(new PointerEvent("pointerup", opts));
  el.dispatchEvent(new MouseEvent("mouseup", opts));
  el.dispatchEvent(new MouseEvent("click", opts));
  if (typeof el.click === "function") el.click();
  return true;
}

async function pressEscape() {
  for (const target of [document, document.body, document.documentElement]) {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        which: 27,
        bubbles: true,
      }),
    );
  }
  await sleep(250);
}

async function waitFor(fn, timeoutMs, stepMs = 120) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = fn();
    if (v) return v;
    await sleep(stepMs);
  }
  return null;
}

function whyHasContent(w) {
  return !!(
    w &&
    (w.generic || w.personalized || w.advertiser || w.targeting?.length)
  );
}

/** Clear junk from a scraped page dump (not from a real why card). */
const CHROME_RE =
  /marketplace|meta ai|historique des discussions|confidentialité\s*·|conditions générales|candy crush|vos raccourcis|souvenirs|\breels\b|signaler la publication|ça m['’]intéresse|chiffrement de bout en bout|entrez votre code pin/i;

/**
 * Slice a blob down to the why-panel section, then regex out reasons.
 * Works even when the DOM root is a full-screen dialog wrapper.
 */
function extractWhyFromText(raw) {
  if (!raw || raw.length < 40) return null;
  if (!/pourquoi (je vois|vous voyez)|why am i seeing/i.test(raw)) return null;

  const titleIdx = raw.search(
    /pourquoi (je vois|vous voyez) cette (publication|publicit[ée])|why am i seeing this( (post|ad))?/i,
  );
  let slice = titleIdx >= 0 ? raw.slice(titleIdx, titleIdx + 1800) : raw.slice(0, 1800);
  slice = slice.split(
    /Préférences de contenu|Content [Pp]references|Voir le Centre de confidentialité|See Privacy Center|Centre de confidentialité/i,
  )[0];

  // Still looks like the whole app shell → bail (don't dump chrome)
  if (CHROME_RE.test(slice)) return null;

  const reasonBits = [];
  const push = (s) => {
    const v = (s || "").replace(/\s+/g, " ").trim();
    if (v.length < 10 || v.length > 320) return;
    if (reasonBits.some((p) => p.includes(v) || v.includes(p))) return;
    reasonBits.push(v);
  };

  const friends = slice.match(
    /Vous [êe]tes ami(?:\(e\))?s? avec .+?(?=Votre ami|Il existe|Cette publication|You are friends|Préférences|$)/i,
  );
  const friendsEn = slice.match(
    /You are friends with .+?(?=Friends since|Your friend|There are|This post|Content |$)/i,
  );
  const friendSince = slice.match(
    /Votre ami\(e\) depuis [^·]{4,40}|Friends since [^·]{4,40}|Your friend since [^·]{4,40}/i,
  );
  const follow = slice.match(
    /Vous suivez .+?(?=Suivi\(e\)|Cette publication|Il existe|You follow|This post|Préférences|$)/i,
  );
  const followEn = slice.match(
    /You follow .+?(?=Following since|This post|There are|Content |$)/i,
  );
  const since = slice.match(/Suivi\(e\) depuis [^·]{4,40}|Following since [^·]{4,40}/i);
  const popular = slice.match(
    /(?:Cette publication .+?est populaire .+?(?=Il existe|Préférences|En savoir|$)|[^\n]{0,40}est populaire par rapport[^\n]{0,100})/i,
  );
  const popularEn = slice.match(
    /(?:This post .+?is popular .+?(?=There are|Content |Learn more|$)|[^\n]{0,40}is popular compared[^\n]{0,100})/i,
  );
  const interest = slice.match(
    /(?:parce que|because).{0,40}(?:int[ée]ress|interest).{0,80}?(?=Il existe|There are|Préférences|$)/i,
  );

  if (friends) push(friends[0]);
  if (friendsEn) push(friendsEn[0]);
  if (friendSince) push(friendSince[0]);
  if (follow) push(follow[0]);
  if (followEn) push(followEn[0]);
  if (since) push(since[0]);
  if (popular) push(popular[0]);
  if (popularEn) push(popularEn[0]);
  if (interest) push(interest[0]);

  // Ad-ish lines inside a real why panel
  const age = slice.match(/âge[^·]{0,40}|age[^·]{0,40}\d{1,2}/i);
  const loc = slice.match(/localisation[^·]{0,60}|location[^·]{0,60}/i);
  if (age && /publicit|advert/i.test(slice.slice(0, 80))) push(age[0]);
  if (loc && /publicit|advert/i.test(slice.slice(0, 80))) push(loc[0]);

  const disc = slice.match(
    /Il existe plusieurs facteurs.+?(?=En savoir plus|Préférences|$)|There are several factors.+?(?=Learn more|Content |$)/i,
  );
  const disclaimer = disc ? disc[0].replace(/\s+/g, " ").trim().slice(0, 500) : null;

  if (!reasonBits.length && !disclaimer) return null;

  const titleHead = slice.slice(0, 80);
  const isAd = /publicit|advertisement|seeing this ad/i.test(titleHead);
  let advertiser = null;
  if (isAd) {
    const m = slice.match(
      /(?:sponsorisé par|sponsored by)\s*[:\-]?\s*([^·\n]{2,50})/i,
    );
    advertiser = m?.[1]?.trim() || null;
  }

  return {
    kind: isAd ? "ad" : "post",
    generic: reasonBits.length ? reasonBits.join(" · ") : disclaimer,
    personalized: disclaimer,
    advertiser,
    targeting: reasonBits,
    at: Date.now(),
    source: "dom",
  };
}

/** Collect text blobs that might contain the open why panel. */
function whyTextCandidates() {
  const blobs = [];
  const seen = new Set();

  const add = (el) => {
    if (!el || !visible(el) || seen.has(el)) return;
    const t = textOf(el);
    if (t.length < 40) return;
    if (!/pourquoi (je vois|vous voyez)|why am i seeing/i.test(t)) return;
    seen.add(el);
    blobs.push({ el, t, len: t.length });
  };

  for (const el of document.querySelectorAll(
    '[role="dialog"], [role="complementary"], [aria-modal="true"]',
  )) {
    add(el);
  }

  // Title node → parent chain (card often sits under a full-screen dialog)
  for (const el of document.querySelectorAll(
    "h1, h2, h3, span, div, [role='heading'], [aria-label]",
  )) {
    if (!visible(el)) continue;
    const label = el.getAttribute("aria-label") || "";
    const own = textOf(el);
    const hit =
      (own.length > 0 &&
        own.length < 120 &&
        /pourquoi (je vois|vous voyez)|why am i seeing/i.test(own)) ||
      WHY_RE.test(label);
    if (!hit) continue;
    let cur = el;
    for (let i = 0; i < 16 && cur; i++) {
      add(cur);
      cur = cur.parentElement;
    }
  }

  // Prefer shorter blobs (tighter cards) first
  blobs.sort((a, b) => a.len - b.len);
  return blobs;
}

function scrapeWhyDialog() {
  const blobs = whyTextCandidates();

  // Same-origin iframes (rare, but FB layers sometimes nest)
  for (const iframe of document.querySelectorAll("iframe")) {
    try {
      const doc = iframe.contentDocument;
      if (!doc?.body) continue;
      const t = textOf(doc.body);
      if (/pourquoi (je vois|vous voyez)|why am i seeing/i.test(t)) {
        blobs.push({ el: doc.body, t, len: t.length });
      }
    } catch {
      /* cross-origin */
    }
  }

  blobs.sort((a, b) => a.len - b.len);

  if (!blobs.length) {
    console.info("[fb-why] scrape: no why title in DOM yet");
    return null;
  }

  for (const { t, len } of blobs) {
    const extracted = extractWhyFromText(t);
    if (extracted) {
      console.info("[fb-why] scrape ok", "blobLen=", len, extracted.generic?.slice(0, 80));
      return extracted;
    }
  }

  console.info(
    "[fb-why] scrape: title found but no reasons",
    blobs.slice(0, 3).map((b) => b.t.slice(0, 120)),
  );
  return null;
}

function readGraphqlWhy(key, since) {
  const w = results.get(key);
  if (whyHasContent(w) && (w.at || 0) >= since - 100 && w.source !== "dom") {
    return w;
  }
  for (const [k, v] of results.entries()) {
    if (
      (k.startsWith("waist-") || k === key) &&
      (v.at || 0) >= since - 100 &&
      whyHasContent(v) &&
      v.source !== "dom"
    ) {
      return { ...v, storyKey: key };
    }
  }
  return null;
}

function mergeWhy(graphql, scraped) {
  if (graphql && scraped) {
    return {
      kind: graphql.kind || scraped.kind,
      generic: graphql.generic || scraped.generic,
      personalized: graphql.personalized || scraped.personalized,
      advertiser: graphql.advertiser || scraped.advertiser,
      targeting: [
        ...(graphql.targeting || []),
        ...(scraped.targeting || []).filter(
          (t) => !(graphql.targeting || []).includes(t),
        ),
      ],
      at: Date.now(),
      source: "graphql+dom",
      storyKey: graphql.storyKey || scraped.storyKey,
    };
  }
  return graphql || scraped || null;
}

async function openWhyForTarget(target, key) {
  const before = Date.now();
  window.postMessage({ source: SOURCE, type: "set-pending", key }, "*");
  await sleep(80);

  clickEl(target.menuBtn);
  await sleep(700);

  window.postMessage(
    { source: SOURCE, type: "claim-recent", key, since: before - 50 },
    "*",
  );

  let whyItem = findInMenus(WHY_RE);
  if (!whyItem) {
    const more = findInMenus(MORE_RE);
    if (more) {
      clickEl(more);
      await sleep(700);
      whyItem = findInMenus(WHY_RE);
    }
  }
  if (!whyItem) whyItem = await waitFor(() => findInMenus(WHY_RE), 2500);

  if (!whyItem) {
    await pressEscape();
    return { ok: false, error: "no Pourquoi/Why item in menu" };
  }

  clickEl(whyItem);

  // Always try BOTH: GraphQL (if any) + DOM scrape while panel is open
  let graphql = null;
  let scraped = null;
  const deadline = Date.now() + 9000;
  while (Date.now() < deadline) {
    window.postMessage(
      { source: SOURCE, type: "claim-recent", key, since: before - 50 },
      "*",
    );
    if (!graphql) graphql = readGraphqlWhy(key, before);
    const attempt = scrapeWhyDialog();
    if (attempt) scraped = attempt;
    if (graphql && scraped) break;
    // GraphQL-only: wait a bit for DOM; DOM-only: give GraphQL ~2.5s more
    if (graphql && Date.now() - before > 4500) break;
    if (scraped && !graphql && Date.now() - before > 2800) break;
    await sleep(180);
  }

  // Final passes
  window.postMessage(
    { source: SOURCE, type: "claim-recent", key, since: before - 50 },
    "*",
  );
  await sleep(120);
  if (!graphql) graphql = readGraphqlWhy(key, before);
  if (!scraped) scraped = scrapeWhyDialog();

  const merged = mergeWhy(graphql, scraped);
  if (merged) {
    results.set(key, { ...merged, storyKey: key });
    console.info(
      "[fb-why]",
      key,
      "source=",
      merged.source,
      (merged.generic || "").slice(0, 80),
    );
  }

  await sleep(200);
  await pressEscape();
  await sleep(200);
  await pressEscape();

  if (!merged) {
    return { ok: false, error: "panel opened but no GraphQL and no DOM text" };
  }
  return { ok: true, source: merged.source };
}

function unusedTargets() {
  return findPostTargets().filter(
    (t) => !t.menuBtn.dataset.fbWhyDone && !t.root.dataset.fbWhyDone,
  );
}

function markTargetDone(target) {
  try {
    target.menuBtn.dataset.fbWhyDone = "1";
    target.root.dataset.fbWhyDone = "1";
  } catch {
    /* ignore */
  }
}

async function scrollForMorePosts() {
  const y0 = window.scrollY;
  window.scrollBy({ top: Math.floor(window.innerHeight * 0.9), behavior: "smooth" });
  await sleep(1400);
  // Nudge again if FB virtual list didn't move
  if (Math.abs(window.scrollY - y0) < 40) {
    window.scrollBy(0, Math.floor(window.innerHeight * 0.9));
    await sleep(1000);
  }
}

async function runUiFetch() {
  console.info("[fb-why] Fetch clicked");
  if (running) {
    statusMsg = "Already running…";
    render();
    return;
  }
  running = true;
  lastError = "";
  items = [];
  for (const k of [...results.keys()]) {
    if (k.startsWith("dom-")) results.delete(k);
  }
  // Clear prior done marks so a new run can revisit
  for (const el of document.querySelectorAll("[data-fb-why-done]")) {
    delete el.dataset.fbWhyDone;
  }

  try {
    statusMsg = `Looking for ${TARGET_OK} posts…`;
    render();

    let attempts = 0;
    let scrollRounds = 0;
    let ok = 0;

    while (ok < TARGET_OK && attempts < MAX_ATTEMPTS) {
      let targets = unusedTargets();
      if (!targets.length) {
        if (scrollRounds >= MAX_SCROLL_ROUNDS) break;
        statusMsg = `Scrolling for more posts… (${ok}/${TARGET_OK})`;
        render();
        await scrollForMorePosts();
        scrollRounds += 1;
        targets = unusedTargets();
        if (!targets.length) continue;
      }

      const target = targets[0];
      markTargetDone(target);
      attempts += 1;

      const isAd = isAdRoot(target.root);
      const key = `dom-${ok}`;
      const label = postLabel(target.root, target.menuLabel || `Post ${ok + 1}`);
      statusMsg = `Fetching ${ok + 1}/${TARGET_OK}…`;
      render();

      try {
        target.root.scrollIntoView({ block: "center" });
      } catch {
        /* ignore */
      }
      await sleep(400);

      try {
        const res = await openWhyForTarget(target, key);
        if (res.ok && whyHasContent(results.get(key))) {
          items.push({ key, label, isAd });
          ok += 1;
        } else {
          results.delete(key);
          console.info("[fb-why] skip failed", res?.error || "empty");
        }
      } catch (e) {
        results.delete(key);
        console.warn("[fb-why] item error", e);
      }

      render();
      await sleep(300);
    }

    statusMsg =
      ok >= TARGET_OK
        ? `Done — ${ok} explanations.`
        : `Done — ${ok}/${TARGET_OK} (scrolled ${scrollRounds}×).`;
  } catch (e) {
    lastError = String(e?.message || e);
    statusMsg = "Crash: " + lastError;
    console.error("[fb-why] runUiFetch", e);
  } finally {
    running = false;
    window.postMessage({ source: SOURCE, type: "set-pending", key: null }, "*");
    render();
  }
}

function formatWhy(why) {
  if (!why) return "—";
  const parts = [];
  if (why.kind === "ad" || why.advertiser) {
    parts.push(`Ad${why.advertiser ? ": " + why.advertiser : ""}`);
  }
  if (why.generic) parts.push(why.generic);
  if (
    why.personalized &&
    why.personalized !== why.generic &&
    !String(why.generic || "").includes(why.personalized.slice(0, 40))
  ) {
    parts.push(why.personalized);
  }
  return parts.join("\n") || "—";
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement("aside");
  panel.className = "fb-why-panel";
  panel.innerHTML = `
    <button type="button" class="fb-why-fetch" data-act="fetch">Fetch why</button>
    <p class="fb-why-status"></p>
    <ol class="fb-why-list"></ol>
  `;
  panel.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (btn.dataset.act === "fetch") {
      statusMsg = "Starting…";
      render();
      void runUiFetch();
    }
  });
  document.documentElement.appendChild(panel);
  return panel;
}

function render() {
  ensurePanel();
  const fetchBtn = panel.querySelector(".fb-why-fetch");
  if (fetchBtn) fetchBtn.disabled = running;
  panel.querySelector(".fb-why-status").textContent = statusMsg;

  const list = panel.querySelector(".fb-why-list");
  if (!items.length) {
    list.innerHTML = running
      ? ""
      : `<li class="fb-why-empty">Scrolls the feed until it has ${TARGET_OK} explanations.</li>`;
    return;
  }

  list.innerHTML = items
    .map((s) => {
      const why = results.get(s.key);
      return `<li>
        <div class="fb-why-item-head">
          <span class="tag">${s.isAd ? "Ad" : "Post"}</span>
          <strong>${escapeHtml(s.label)}</strong>
        </div>
        <pre class="fb-why-text">${escapeHtml(formatWhy(why))}</pre>
      </li>`;
    })
    .join("");
}

function start() {
  ensurePanel();
  statusMsg = "";
  render();
  window.postMessage({ source: SOURCE, type: "ping" }, "*");
  console.info("[fb-why] UI click mode v0.3.0");
}

if (document.documentElement) start();
else document.addEventListener("DOMContentLoaded", start);
