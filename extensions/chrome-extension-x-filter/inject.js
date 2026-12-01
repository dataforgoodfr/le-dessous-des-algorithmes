/**
 * MAIN world: capture HomeTimeline + paginate via bottom cursor for source stats.
 * Falls back to artificial scroll if API replay fails.
 */
(function () {
  const SOURCE = "x-foryou-filter";
  const PAGER_HEADER = "x-foryou-filter-pager";
  const TARGET_POSTS = 300;
  const MAX_PAGES = 25;
  const PAGE_DELAY_MS = 500;
  const SCROLL_STEP_PX = 2200;
  const SCROLL_ROUNDS = 40;

  const origFetch = window.fetch.bind(window);

  /** @type {{ url: string, method: string, headers: Record<string,string>, body: string|null } | null} */
  let lastTemplate = null;
  let paging = false;
  let pageCount = 0;
  let lastError = "";
  /** @type {Set<string>} */
  const seenIds = new Set();

  function emit(type, payload) {
    window.postMessage({ source: SOURCE, type, ...payload }, "*");
  }

  function emitStatus() {
    emit("sample-status", {
      total: seenIds.size,
      pages: pageCount,
      paging,
      target: TARGET_POSTS,
      error: lastError || null,
    });
  }

  function isHomeTimelineUrl(url) {
    const u = String(url || "");
    if (/HomeLatestTimeline/i.test(u)) return false;
    if (/HomeTimeline/i.test(u)) return true;
    if (/\/2\/timeline\/home\.json/i.test(u)) return true;
    return false;
  }

  function unwrapTweet(result) {
    if (!result || typeof result !== "object") return null;
    if (result.__typename === "TweetWithVisibilityResults") {
      return result.tweet || null;
    }
    if (result.legacy || result.rest_id) return result;
    if (result.tweet) return unwrapTweet(result.tweet);
    return null;
  }

  function categoryOf(injectionType, promoted) {
    if (promoted || injectionType === "ForYouPromoted") return "promoted";
    switch (injectionType) {
      case "ForYouInNetwork":
        return "inNetwork";
      case "ForYouPopularPosts":
        return "viral";
      case "ForYouPhoenixRetrievalCold":
        return "phoenixCold";
      case "ForYouPhoenixRetrieval":
      case "ForYouPhoenixRetrievalZeroFav":
        return "phoenix";
      default:
        return null;
    }
  }

  function normalizeEntry(entry) {
    const content = entry?.content;
    if (!content || content.entryType !== "TimelineTimelineItem") return null;
    const item = content.itemContent;
    if (!item || item.__typename !== "TimelineTweet") return null;

    const tweet = unwrapTweet(item.tweet_results?.result);
    if (!tweet?.rest_id && !tweet?.legacy) return null;
    const id = String(tweet.rest_id || tweet.legacy?.id_str || "");
    if (!id) return null;

    const cei = content.clientEventInfo || {};
    const injectionType =
      cei.details?.timelinesDetails?.injectionType || null;
    const promoted =
      Boolean(item.promotedMetadata) ||
      String(entry.entryId || "").startsWith("promoted-tweet");

    return {
      id,
      injectionType,
      category: categoryOf(injectionType, promoted),
    };
  }

  function getUrt(body) {
    return (
      body?.data?.home?.home_timeline_urt ||
      body?.data?.home?.homeTimelineUrt ||
      body?.timeline ||
      null
    );
  }

  function findBottomCursor(urt) {
    if (!urt) return null;
    for (const instr of urt.instructions || []) {
      for (const entry of instr.entries || []) {
        const c = entry?.content;
        const id = String(entry?.entryId || "");
        if (
          c?.cursorType === "Bottom" ||
          id.startsWith("cursor-bottom")
        ) {
          return c?.value || null;
        }
      }
      if (instr.direction === "Bottom" && instr.cursor) return instr.cursor;
    }
    return null;
  }

  function collectFromBody(body) {
    const items = [];
    const urt = getUrt(body);

    function take(entries) {
      if (!Array.isArray(entries)) return;
      for (const entry of entries) {
        const item = normalizeEntry(entry);
        if (item) items.push(item);
      }
    }

    for (const instr of urt?.instructions || []) {
      take(instr.entries);
      if (instr.entry) take([instr.entry]);
    }
    take(body?.timeline?.instructions?.flatMap?.((i) => i.entries) || []);

    const page = urt?.metadata?.scribeConfig?.page;
    if (page && page !== "for_you") return { items: [], cursor: null };

    return { items, cursor: findBottomCursor(urt) };
  }

  function headersToObject(h) {
    const out = {};
    if (!h) return out;
    if (h instanceof Headers) {
      h.forEach((v, k) => {
        out[k] = v;
      });
      return out;
    }
    if (Array.isArray(h)) {
      for (const [k, v] of h) out[k] = v;
      return out;
    }
    return { ...h };
  }

  function scrubHeaders(headers) {
    const out = { ...headers };
    for (const key of Object.keys(out)) {
      const low = key.toLowerCase();
      if (
        low === "content-length" ||
        low === "cookie" ||
        low === "host" ||
        low === "origin" ||
        low.startsWith("sec-")
      ) {
        delete out[key];
      }
    }
    return out;
  }

  async function readBody(value) {
    if (value == null) return null;
    if (typeof value === "string") return value;
    if (value instanceof URLSearchParams) return value.toString();
    if (value instanceof Blob) return await value.text();
    if (typeof value === "object" && typeof value.text === "function") {
      try {
        return await value.text();
      } catch {
        return null;
      }
    }
    try {
      return String(value);
    } catch {
      return null;
    }
  }

  async function captureTemplate(args) {
    const input = args[0];
    const init = args[1] || {};
    let url;
    let method = (init.method || "GET").toUpperCase();
    let headers = scrubHeaders(headersToObject(init.headers));
    let body = await readBody(init.body);

    if (typeof input === "string") {
      url = input;
    } else if (input instanceof Request) {
      url = input.url;
      method = (input.method || method).toUpperCase();
      headers = scrubHeaders({
        ...headersToObject(input.headers),
        ...headersToObject(init.headers),
      });
      if (!body) {
        try {
          body = await input.clone().text();
        } catch {
          body = null;
        }
      }
    } else {
      url = String(input?.url ?? input);
    }

    lastTemplate = { url, method, headers, body: body || null };
    console.info("[x-filter] captured HomeTimeline template", {
      method,
      hasBody: Boolean(body),
      hasVarsInUrl: new URL(url, location.origin).searchParams.has("variables"),
      auth: Boolean(headers.authorization || headers.Authorization),
    });
  }

  function withCursor(template, cursor) {
    const headers = {
      ...scrubHeaders(template.headers),
      [PAGER_HEADER]: "1",
    };

    // POST JSON body (common for HomeTimeline)
    if (template.body) {
      try {
        const parsed = JSON.parse(template.body);
        if (parsed.variables != null) {
          const vars =
            typeof parsed.variables === "string"
              ? JSON.parse(parsed.variables)
              : { ...parsed.variables };
          vars.cursor = cursor;
          // Keep seenTweetIds small / omit to avoid huge payloads
          if (Array.isArray(vars.seenTweetIds) && vars.seenTweetIds.length > 40) {
            vars.seenTweetIds = vars.seenTweetIds.slice(-40);
          }
          const next = { ...parsed };
          next.variables =
            typeof parsed.variables === "string"
              ? JSON.stringify(vars)
              : vars;
          return {
            url: template.url.split("?")[0], // POST usually has clean path
            method: template.method || "POST",
            headers: {
              ...headers,
              "content-type":
                headers["content-type"] ||
                headers["Content-Type"] ||
                "application/json",
            },
            body: JSON.stringify(next),
          };
        }
      } catch (e) {
        console.warn("[x-filter] body cursor rewrite failed", e);
      }
    }

    // GET ?variables=
    const u = new URL(template.url, location.origin);
    const rawVars = u.searchParams.get("variables");
    if (rawVars) {
      const vars = JSON.parse(rawVars);
      vars.cursor = cursor;
      u.searchParams.set("variables", JSON.stringify(vars));
      return {
        url: u.toString(),
        method: template.method || "GET",
        headers,
        body: null,
      };
    }

    u.searchParams.set("cursor", cursor);
    return {
      url: u.toString(),
      method: template.method || "GET",
      headers,
      body: null,
    };
  }

  function ingestItems(items) {
    const fresh = [];
    for (const item of items) {
      if (!item?.id || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      fresh.push(item);
    }
    if (fresh.length) emit("feed-items", { items: fresh });
    emitStatus();
    return fresh.length;
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function findScrollRoot() {
    const tweet = document.querySelector('article[data-testid="tweet"]');
    let el = tweet?.parentElement;
    while (el && el !== document.body) {
      const style = getComputedStyle(el);
      const oy = style.overflowY;
      if (
        (oy === "auto" || oy === "scroll" || oy === "overlay") &&
        el.scrollHeight > el.clientHeight + 100
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return (
      document.scrollingElement ||
      document.documentElement ||
      document.body
    );
  }

  async function scrollFallback() {
    lastError = "API page2 failed — scrolling to load more";
    emitStatus();
    const root = findScrollRoot();
    let stagnant = 0;
    let prev = seenIds.size;

    for (let i = 0; i < SCROLL_ROUNDS && seenIds.size < TARGET_POSTS; i++) {
      root.scrollBy(0, SCROLL_STEP_PX);
      window.scrollBy(0, SCROLL_STEP_PX);
      await sleep(700);
      if (seenIds.size <= prev) {
        stagnant += 1;
        if (stagnant >= 5) break;
      } else {
        stagnant = 0;
        prev = seenIds.size;
      }
      emitStatus();
    }
    lastError = seenIds.size > 40 ? "" : lastError;
    emitStatus();
  }

  async function paginateFrom(cursor) {
    if (paging) return;
    paging = true;
    lastError = "";
    emitStatus();

    let next = cursor;
    let apiPages = 0;

    try {
      if (!lastTemplate) {
        lastError = "no request template";
      } else if (!next) {
        lastError = "no bottom cursor";
      } else {
        while (
          next &&
          apiPages < MAX_PAGES &&
          seenIds.size < TARGET_POSTS
        ) {
          await sleep(PAGE_DELAY_MS);
          const req = withCursor(lastTemplate, next);
          const init = {
            method: req.method,
            headers: req.headers,
            credentials: "include",
          };
          if (
            req.body != null &&
            req.method !== "GET" &&
            req.method !== "HEAD"
          ) {
            init.body = req.body;
          }

          const res = await origFetch(req.url, init);
          if (!res.ok) {
            lastError = `page2 HTTP ${res.status}`;
            console.warn("[x-filter] pager HTTP", res.status, await res.text().catch(() => ""));
            break;
          }
          const body = await res.json();
          apiPages += 1;
          pageCount += 1;
          const { items, cursor: bottom } = collectFromBody(body);
          const added = ingestItems(items);
          console.info("[x-filter] pager page", apiPages, "added", added, "total", seenIds.size);
          if (!bottom || bottom === next || added === 0) {
            if (added === 0 && apiPages === 1) {
              lastError = "pager returned 0 new posts";
            }
            break;
          }
          next = bottom;
        }
      }
    } catch (e) {
      lastError = String(e?.message || e);
      console.warn("[x-filter] pagination failed", e);
    }

    // If we only have the first paint (~30–40), try scrolling
    if (seenIds.size < 60) {
      await scrollFallback();
    }

    paging = false;
    emitStatus();
  }

  function isPagerRequest(args) {
    const init = args[1] || {};
    const headers = headersToObject(init.headers);
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === PAGER_HEADER.toLowerCase() && v) return true;
    }
    if (args[0] instanceof Request) {
      try {
        return args[0].headers.has(PAGER_HEADER);
      } catch {
        return false;
      }
    }
    return false;
  }

  window.fetch = async function (...args) {
    const req = args[0];
    const url =
      typeof req === "string"
        ? req
        : req instanceof Request
          ? req.url
          : String(req?.url ?? "");
    const home = isHomeTimelineUrl(url);
    const fromPager = isPagerRequest(args);

    let templateReady = Promise.resolve();
    if (home && !fromPager) {
      templateReady = captureTemplate(args);
    }

    const res = await origFetch(...args);

    if (home && !fromPager) {
      try {
        const clone = res.clone();
        void (async () => {
          await templateReady;
          try {
            const body = JSON.parse(await clone.text());
            const { items, cursor } = collectFromBody(body);
            seenIds.clear();
            pageCount = 1;
            lastError = "";
            emit("sample-reset", {});
            ingestItems(items);
            console.info(
              "[x-filter] first page",
              items.length,
              "cursor",
              Boolean(cursor),
              "template",
              Boolean(lastTemplate),
            );
            void paginateFrom(cursor);
          } catch (e) {
            console.warn("[x-filter] first-page parse failed", e);
          }
        })();
      } catch {
        /* ignore */
      }
    } else if (home && fromPager) {
      // Should not happen (pager uses origFetch); keep for safety
      try {
        const clone = res.clone();
        void clone.json().then((body) => {
          pageCount += 1;
          ingestItems(collectFromBody(body).items);
        });
      } catch {
        /* ignore */
      }
    }

    return res;
  };

  const OrigXHR = window.XMLHttpRequest;
  function PatchedXHR() {
    const xhr = new OrigXHR();
    let url = "";
    let method = "GET";
    const open = xhr.open;
    const setRequestHeader = xhr.setRequestHeader;
    const headers = {};
    xhr.open = function (m, u, ...rest) {
      method = String(m || "GET").toUpperCase();
      url = String(u || "");
      return open.call(xhr, m, u, ...rest);
    };
    xhr.setRequestHeader = function (k, v) {
      headers[k] = v;
      return setRequestHeader.call(xhr, k, v);
    };
    const send = xhr.send;
    xhr.send = function (body) {
      if (isHomeTimelineUrl(url)) {
        lastTemplate = {
          url,
          method,
          headers: scrubHeaders(headers),
          body: body != null ? String(body) : null,
        };
      }
      return send.call(xhr, body);
    };
    xhr.addEventListener("load", function () {
      if (!isHomeTimelineUrl(url)) return;
      try {
        const body = JSON.parse(xhr.responseText);
        const { items, cursor } = collectFromBody(body);
        seenIds.clear();
        pageCount = 1;
        lastError = "";
        emit("sample-reset", {});
        ingestItems(items);
        void paginateFrom(cursor);
      } catch {
        /* ignore */
      }
    });
    return xhr;
  }
  PatchedXHR.prototype = OrigXHR.prototype;
  window.XMLHttpRequest = PatchedXHR;

  emitStatus();
  console.info("[x-filter] inject ready");
})();
