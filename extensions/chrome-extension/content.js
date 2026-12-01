/**
 * Content script: inject info icons + show why on hover.
 *
 * Why source order:
 * 1) feedContext from getFeed (if ChronoFair sets it)
 * 2) enriched explanation (following ∩ reposters) via your bsky.app session
 * 3) basic fallback from feed item (author / shown-as-repost)
 */

const PDS = "https://bsky.social";
const APPVIEW_PROXY = "did:web:api.bsky.app#bsky_appview";
const MARK = "data-bsky-why-icon";

/** @type {Map<string, any>} uri -> feed item meta + why */
const byUri = new Map();
/** @type {Map<string, string>} path `/profile/x/post/y` -> uri */
const byPath = new Map();

let followingCache = null; // Map did -> {did, handle} | Promise
let followingPromise = null;

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== "bsky-chronofair-why") return;
  if (data.type === "feed-items") {
    for (const item of data.items) {
      upsertItem(item);
    }
    scheduleScan();
  }
});

function upsertItem(item) {
  const prev = byUri.get(item.uri) ?? {};
  const merged = { ...prev, ...item };
  if (!merged.why) merged.why = basicWhy(merged);
  byUri.set(item.uri, merged);

  const path = uriToPath(item.uri, item.authorHandle);
  if (path) byPath.set(path, item.uri);
}

function uriToPath(uri, handle) {
  // at://did:.../app.bsky.feed.post/rkey
  const m = uri.match(/at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)/);
  if (!m) return null;
  const rkey = m[2];
  if (handle) return `/profile/${handle}/post/${rkey}`;
  return `/profile/${m[1]}/post/${rkey}`;
}

function basicWhy(item) {
  if (item.feedContext) return String(item.feedContext);
  const parts = [];
  if (item.authorHandle) parts.push(`author @${item.authorHandle}`);
  if (item.shownAsRepost && item.repostedByHandle) {
    parts.push(`shown as repost by @${item.repostedByHandle}`);
  }
  if (!parts.length) return "Loading why…";
  return parts.join("; ");
}

function parsePathKey(key) {
  const m = String(key).match(/^\/profile\/([^/]+)\/post\/([^/]+)/);
  if (!m) return null;
  return { actor: decodeURIComponent(m[1]), rkey: m[2] };
}

async function resolveToAtUri(key, session) {
  if (key.startsWith("at://")) return key;
  const mapped = byPath.get(key);
  if (mapped?.startsWith("at://")) return mapped;

  const parsed = parsePathKey(key);
  if (!parsed) return null;
  if (parsed.actor.startsWith("did:")) {
    return `at://${parsed.actor}/app.bsky.feed.post/${parsed.rkey}`;
  }

  // Resolve handle → did (public AppView is enough)
  const url = new URL(
    "https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle",
  );
  url.searchParams.set("handle", parsed.actor);
  const res = await fetch(url.toString());
  if (!res.ok) {
    // fallback via authenticated getProfile
    if (!session) return null;
    const base = session.service?.replace(/\/$/, "") || PDS;
    const p = new URL(`${base}/xrpc/app.bsky.actor.getProfile`);
    p.searchParams.set("actor", parsed.actor);
    const pr = await fetch(p, { headers: authHeaders(session.accessJwt) });
    if (!pr.ok) return null;
    const profile = await pr.json();
    if (!profile.did) return null;
    const uri = `at://${profile.did}/app.bsky.feed.post/${parsed.rkey}`;
    byPath.set(key, uri);
    return uri;
  }
  const body = await res.json();
  const uri = `at://${body.did}/app.bsky.feed.post/${parsed.rkey}`;
  byPath.set(key, uri);
  return uri;
}

function getSession() {
  try {
    const raw = localStorage.getItem("BSKY_STORAGE");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const currentDid = parsed?.session?.currentAccount?.did;
    const accounts = parsed?.session?.accounts ?? [];
    const account =
      accounts.find((a) => a.did === currentDid) ?? accounts[0] ?? null;
    if (!account?.accessJwt || !account?.did) return null;
    return {
      did: account.did,
      handle: account.handle,
      accessJwt: account.accessJwt,
      service: account.service || PDS,
    };
  } catch {
    return null;
  }
}

function authHeaders(accessJwt) {
  return {
    authorization: `Bearer ${accessJwt}`,
    "atproto-proxy": APPVIEW_PROXY,
    accept: "application/json",
  };
}

async function loadFollowing(session) {
  if (followingCache) return followingCache;
  if (followingPromise) return followingPromise;

  followingPromise = (async () => {
    const map = new Map();
    let cursor;
    const base = session.service?.replace(/\/$/, "") || PDS;
    for (;;) {
      const url = new URL(`${base}/xrpc/app.bsky.graph.getFollows`);
      url.searchParams.set("actor", session.did);
      url.searchParams.set("limit", "100");
      if (cursor) url.searchParams.set("cursor", cursor);
      const res = await fetch(url, { headers: authHeaders(session.accessJwt) });
      if (!res.ok) throw new Error(`getFollows ${res.status}`);
      const body = await res.json();
      for (const f of body.follows ?? []) {
        map.set(f.did, { did: f.did, handle: f.handle });
      }
      if (!body.cursor) break;
      cursor = body.cursor;
    }
    followingCache = map;
    return map;
  })().finally(() => {
    followingPromise = null;
  });

  return followingPromise;
}

async function fetchFollowedReposters(session, postUri, following) {
  const matched = [];
  const seen = new Set();
  let cursor;
  const base = session.service?.replace(/\/$/, "") || PDS;

  for (let page = 0; page < 3; page++) {
    const url = new URL(`${base}/xrpc/app.bsky.feed.getRepostedBy`);
    url.searchParams.set("uri", postUri);
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("cursor", cursor);
    const res = await fetch(url, { headers: authHeaders(session.accessJwt) });
    if (!res.ok) break;
    const body = await res.json();
    for (const actor of body.repostedBy ?? []) {
      const f = following.get(actor.did);
      if (f && !seen.has(f.did)) {
        seen.add(f.did);
        matched.push(f);
      }
    }
    if (!body.cursor) break;
    cursor = body.cursor;
  }
  return matched;
}

function buildEnrichedWhy(item, following, repostByFollowed) {
  if (item.feedContext) {
    // Prefer explicit feedContext when ChronoFair sets a human-readable why
    return String(item.feedContext);
  }
  const parts = [];
  const authorFollowed = item.authorDid
    ? following.has(item.authorDid)
    : false;
  if (item.authorHandle) {
    parts.push(
      authorFollowed
        ? `author followed (@${item.authorHandle})`
        : `author not in following (@${item.authorHandle})`,
    );
  }
  if (item.shownAsRepost && item.repostedByHandle) {
    parts.push(`shown as repost by @${item.repostedByHandle}`);
  }
  if (repostByFollowed.length === 1) {
    parts.push(`reposted by 1 followed: @${repostByFollowed[0].handle}`);
  } else if (repostByFollowed.length > 1) {
    const handles = repostByFollowed
      .slice(0, 5)
      .map((a) => `@${a.handle}`)
      .join(", ");
    const more =
      repostByFollowed.length > 5
        ? ` (+${repostByFollowed.length - 5} more)`
        : "";
    parts.push(
      `reposted by ${repostByFollowed.length} followed: ${handles}${more}`,
    );
  }
  return parts.join("; ") || basicWhy(item);
}

/** In-flight enrichments so parallel hovers share one result. */
const enrichPromises = new Map();

async function enrichWhy(key) {
  const existing = byUri.get(key);
  if (existing?.enriched && existing.why && existing.why !== "Loading why…") {
    return existing.why;
  }
  if (enrichPromises.has(key)) return enrichPromises.get(key);

  const run = (async () => {
    const prev = byUri.get(key);
    const session = getSession();
    let uri;
    try {
      uri = await resolveToAtUri(key, session);
    } catch (e) {
      const msg = `Could not resolve post URI (${String(e?.message || e)})`;
      byUri.set(key, { ...(prev ?? {}), why: msg, enriched: true });
      return msg;
    }

    if (!uri) {
      const msg =
        "Could not resolve post URI — are you on a /profile/…/post/… link?";
      byUri.set(key, { ...(prev ?? {}), why: msg, enriched: true });
      return msg;
    }

    const item = {
      ...(byUri.get(uri) ?? {}),
      ...(prev ?? {}),
      uri,
      authorHandle:
        byUri.get(uri)?.authorHandle ||
        prev?.authorHandle ||
        parsePathKey(key)?.actor ||
        null,
      authorDid:
        byUri.get(uri)?.authorDid ||
        uri.match(/^at:\/\/([^/]+)/)?.[1] ||
        null,
    };

    if (!session) {
      item.why = basicWhy(item) + " (not logged in — limited why)";
      item.enriched = true;
      byUri.set(uri, item);
      byUri.set(key, item);
      byPath.set(key, uri);
      return item.why;
    }

    try {
      const following = await loadFollowing(session);
      const repostByFollowed = await fetchFollowedReposters(
        session,
        uri,
        following,
      );
      item.why = buildEnrichedWhy(item, following, repostByFollowed);
    } catch (e) {
      item.why = `${basicWhy(item)} (enrichment failed: ${String(e?.message || e)})`;
    }
    item.enriched = true;
    byUri.set(uri, item);
    byUri.set(key, item);
    byPath.set(key, uri);
    return item.why;
  })().finally(() => {
    enrichPromises.delete(key);
  });

  enrichPromises.set(key, run);
  return run;
}

/**
 * Stable DOM key: always the /profile/…/post/… path (never flip to at://).
 * Flipping keys mid-hover was creating a second icon.
 */
function resolveKeyFromHref(href) {
  try {
    const u = new URL(href, location.origin);
    const m = u.pathname.match(/^\/profile\/([^/]+)\/post\/([^/]+)/);
    if (!m) return null;
    const actor = decodeURIComponent(m[1]);
    const rkey = m[2];
    return `/profile/${actor}/post/${rkey}`;
  } catch {
    return null;
  }
}

function findPostAnchors(root = document) {
  return root.querySelectorAll?.('a[href*="/profile/"][href*="/post/"]') ?? [];
}

function isTimestampLabel(text) {
  // DOM often looks like "· 1d" (middle-dot + time)
  const t = text
    .replace(/^[·•.\u00b7]+\s*/u, "")
    .trim()
    .toLowerCase();
  if (!t) return false;
  if (t === "now" || t === "maintenant") return true;
  // en: 1d 2h | fr: 1j 2 h | "1 j" "3 sem"
  return (
    /^\d+\s*[smhdwyj]$/i.test(t) ||
    /^\d+\s*(min|mins|h|hr|hrs|d|j|jour|jours|sem|wk|w|mo|m|y|an|ans)$/i.test(
      t,
    )
  );
}

function pickHeaderAnchor(anchorsForSamePost) {
  let best = null;
  for (const a of anchorsForSamePost) {
    const text = (a.textContent || "").trim();
    // Prefer real timestamp links (aria-label is a full date)
    const aria = (a.getAttribute("aria-label") || "").toLowerCase();
    if (
      isTimestampLabel(text) ||
      /\b(20\d{2}|am|pm|at)\b/.test(aria) ||
      a.hasAttribute("data-tooltip")
    ) {
      return a;
    }
    if (!best) best = a;
  }
  return best;
}

/** Attribute match without CSS.escape (escape breaks `/profile/...` keys). */
function findIconsByKey(key) {
  return [...document.querySelectorAll(".bsky-why-icon")].filter(
    (el) => el.getAttribute(MARK) === key,
  );
}

function dedupeIconsForKey(key, keepNear = null) {
  const icons = findIconsByKey(key);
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
    if (el !== keep) el.remove();
  }
  Promise.resolve().then(() => {
    suppressingMutations = false;
  });
  return keep;
}

function ensureIcon(headerAnchor, key) {
  // Dedupe by post key only (a wide "card" ancestor was wrapping the whole
  // feed and blocked icons on every post after the first).
  const existing = dedupeIconsForKey(key, headerAnchor);
  if (existing) return false;
  if (headerAnchor.nextElementSibling?.classList?.contains("bsky-why-icon")) {
    return false;
  }
  if (headerAnchor.parentElement?.querySelector?.(":scope > .bsky-why-icon")) {
    return false;
  }

  if (!byUri.has(key)) {
    const parsed = parsePathKey(key);
    byUri.set(key, {
      uri: key,
      authorHandle: parsed?.actor ?? null,
      why: "Hover for why",
    });
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "bsky-why-icon";
  btn.setAttribute(MARK, key);
  btn.setAttribute("aria-label", "Why is this in the feed?");
  // text node only — tooltip is a sibling-free child we manage carefully
  const label = document.createTextNode("i");
  btn.appendChild(label);

  const tip = document.createElement("div");
  tip.className = "bsky-why-tooltip";
  tip.hidden = true;
  tip.textContent = byUri.get(key)?.why ?? "Hover for why";
  btn.appendChild(tip);

  async function show() {
    tip.hidden = false;
    dedupeIconsForKey(key, headerAnchor);
    const cached = byUri.get(key);
    if (cached?.enriched && cached.why && cached.why !== "Loading why…") {
      tip.textContent = cached.why;
      return;
    }
    tip.textContent = "Loading why…";
    try {
      const why = await enrichWhy(key);
      tip.textContent = why;
      for (const el of findIconsByKey(key)) {
        const t = el.querySelector(".bsky-why-tooltip");
        if (t) t.textContent = why;
      }
      dedupeIconsForKey(key, headerAnchor);
    } catch (e) {
      tip.textContent = `Why failed: ${String(e?.message || e)}`;
    }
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
  dedupeIconsForKey(key, headerAnchor);
  Promise.resolve().then(() => {
    suppressingMutations = false;
  });
  return true;
}

function scan(root = document) {
  /** @type {Map<string, HTMLAnchorElement[]>} */
  const groups = new Map();

  for (const a of findPostAnchors(root)) {
    const key = resolveKeyFromHref(a.getAttribute("href") || "");
    if (!key) continue;
    // Only consider timestamp-like / post permalink anchors in headers
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  }

  let added = 0;
  for (const [key, anchors] of groups) {
    dedupeIconsForKey(key);
    const header = pickHeaderAnchor(anchors);
    if (header && ensureIcon(header, key)) added += 1;
  }

  if (added > 0 || groups.size > 0) {
    console.debug(
      `[bsky-why] posts=${groups.size} knownFeed=${byUri.size} iconsAdded=${added}`,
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
  // Ignore mutations that only touch our own icons/tooltips
  const relevant = mutations.some((m) => {
    for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      const el = /** @type {Element} */ (n);
      if (el.classList?.contains("bsky-why-icon")) continue;
      if (el.classList?.contains("bsky-why-tooltip")) continue;
      if (el.closest?.(".bsky-why-icon")) continue;
      return true;
    }
    for (const n of m.removedNodes) {
      if (n.nodeType !== 1) continue;
      const el = /** @type {Element} */ (n);
      if (el.classList?.contains("bsky-why-icon")) continue;
      return true;
    }
    return false;
  });
  if (relevant) scheduleScan();
});

function start() {
  document.documentElement.setAttribute("data-bsky-why-ext", "1");
  console.info("[bsky-why] content script active");
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  scheduleScan();
  // Re-scan a few times after load (virtualized feed mounts late)
  setTimeout(scheduleScan, 500);
  setTimeout(scheduleScan, 1500);
  setTimeout(scheduleScan, 3000);
}

if (document.documentElement) start();
else document.addEventListener("DOMContentLoaded", start);
