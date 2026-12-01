/**
 * MAIN world: capture WAIST GraphQL; expose last captures for UI flow.
 */
(function () {
  const SOURCE = "fb-why-top10";

  /** @type {string|null} */
  let pendingKey = null;
  /** @type {Map<string, object>} */
  const whys = new Map();
  /** @type {object[]} */
  let recent = [];

  const origFetch = window.fetch.bind(window);

  function emit(type, payload) {
    window.postMessage({ source: SOURCE, type, ...payload }, "*");
  }

  function isGraphqlUrl(url) {
    return /\/api\/graphql\/?/i.test(String(url || ""));
  }

  function walk(obj, fn) {
    if (obj == null || typeof obj !== "object") return;
    fn(obj);
    if (Array.isArray(obj)) {
      obj.forEach((v) => walk(v, fn));
      return;
    }
    for (const v of Object.values(obj)) walk(v, fn);
  }

  function isWaistResponse(data) {
    const s = JSON.stringify(data);
    return (
      s.includes("waist_") ||
      s.includes("ifr_waist_explanation") ||
      s.includes("WAISTUI") ||
      s.includes("waist_explanations") ||
      // Organic "why you see this post" payloads (no waist_ prefix)
      s.includes("feed_unit_explanation") ||
      s.includes("WhyAmISeeingThis") ||
      s.includes("why_am_i_seeing") ||
      s.includes("RankingExplanation") ||
      s.includes("ranking_explanation")
    );
  }

  function pushText(out, v) {
    if (v == null) return;
    const s = typeof v === "string" ? v.trim() : "";
    if (s.length > 8 && s.length < 600 && !out.targeting.includes(s)) {
      out.targeting.push(s);
    }
  }

  function extractWhy(data) {
    const out = {
      kind: "post",
      generic: null,
      personalized: null,
      advertiser: null,
      targeting: [],
      at: Date.now(),
    };

    walk(data, (node) => {
      if (!node || typeof node !== "object") return;
      if (node.ifr_waist_explanation_data) {
        out.generic =
          node.ifr_waist_explanation_data.generic_explanation || null;
        out.personalized =
          node.ifr_waist_explanation_data.personalized_explanation || null;
      }
      if (node.waist_advertiser_info?.name) {
        out.kind = "ad";
        out.advertiser = node.waist_advertiser_info.name;
      }
      if (Array.isArray(node.waist_targeting_data)) {
        out.kind = "ad";
        for (const t of node.waist_targeting_data) {
          if (t.waist_ui_type === "AGE_GENDER") {
            out.targeting.push(`age ${t.age_min ?? "?"}-${t.age_max ?? "?"}`);
          } else if (t.waist_ui_type === "LOCATION" && t.location_name) {
            out.targeting.push(`location ${t.location_name}`);
          } else if (t.waist_ui_type) {
            out.targeting.push(String(t.waist_ui_type));
          }
        }
      }
      if (Array.isArray(node.waist_explanations_data)) {
        for (const e of node.waist_explanations_data) {
          const t = e.title || e.description || e.text || e.headline;
          if (t) out.targeting.push(String(t));
        }
      }
      // Organic ranking / follow explanations
      if (Array.isArray(node.explanations)) {
        for (const e of node.explanations) {
          if (typeof e === "string") pushText(out, e);
          else if (e && typeof e === "object") {
            pushText(out, e.title || e.text || e.description || e.subtitle);
            pushText(out, e.body);
          }
        }
      }
      if (node.explanation_title || node.explanation_body) {
        pushText(out, node.explanation_title);
        pushText(out, node.explanation_body);
      }
      if (node.__typename && /Explanation|Waist|WhyAmISeeing/i.test(node.__typename)) {
        pushText(out, node.title || node.text || node.description || node.name);
        pushText(out, node.subtitle || node.body);
      }
    });

    if (!out.generic && out.targeting.length) {
      out.generic = out.targeting.join(" · ");
    }
    if (out.advertiser) out.kind = "ad";
    else if (
      out.targeting.some((x) =>
        /age |location |AGE_GENDER|LOCATION|advertiser|sponsored/i.test(x),
      )
    ) {
      out.kind = "ad";
    }
    return out;
  }

  function parseJsonResponse(text) {
    try {
      return JSON.parse(text);
    } catch {
      try {
        const lines = text
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l));
        return lines.length === 1 ? lines[0] : { batch: lines };
      } catch {
        return null;
      }
    }
  }

  function storeWhy(why) {
    const key = pendingKey || `waist-${Date.now()}`;
    const payload = {
      ...why,
      storyKey: key,
      at: Date.now(),
      source: why.source || "graphql",
    };
    // Skip empty extracts
    if (
      !payload.generic &&
      !payload.personalized &&
      !payload.advertiser &&
      !(payload.targeting && payload.targeting.length)
    ) {
      return;
    }
    whys.set(key, payload);
    recent.push(payload);
    if (recent.length > 20) recent.shift();
    window.__fbWhyLast = payload;
    emit("why", { key, why: payload });
    emit("state", { whys: Object.fromEntries(whys), recent: recent.slice(-5) });
    console.info(
      "[fb-why] captured",
      key,
      why.kind,
      why.advertiser || why.generic?.slice?.(0, 60),
    );
  }

  function handleResponseText(text) {
    const data = parseJsonResponse(text);
    if (!data) return;
    // batch of JSON objects
    if (data.batch && Array.isArray(data.batch)) {
      for (const part of data.batch) {
        if (isWaistResponse(part)) storeWhy(extractWhy(part));
      }
      return;
    }
    if (!isWaistResponse(data)) return;
    storeWhy(extractWhy(data));
  }

  window.fetch = async function (...args) {
    const input = args[0];
    const url =
      typeof input === "string"
        ? input
        : input instanceof Request
          ? input.url
          : String(input?.url ?? "");
    const res = await origFetch(...args);
    if (isGraphqlUrl(url)) {
      try {
        const clone = res.clone();
        void clone.text().then(handleResponseText);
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
    const open = xhr.open;
    xhr.open = function (method, u, ...rest) {
      url = String(u || "");
      return open.call(xhr, method, u, ...rest);
    };
    xhr.addEventListener("load", function () {
      if (!isGraphqlUrl(url)) return;
      try {
        handleResponseText(xhr.responseText);
      } catch {
        /* ignore */
      }
    });
    return xhr;
  }
  PatchedXHR.prototype = OrigXHR.prototype;
  window.XMLHttpRequest = PatchedXHR;

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== SOURCE) return;
    if (data.type === "set-pending") {
      pendingKey = data.key || null;
      window.__fbWhyPending = pendingKey;
    }
    if (data.type === "ping") {
      emit("state", {
        whys: Object.fromEntries(whys),
        recent: recent.slice(-5),
      });
    }
    if (data.type === "claim-recent") {
      const since = data.since || 0;
      const hit = [...recent].reverse().find((w) => (w.at || 0) > since);
      if (hit) {
        const key = data.key || hit.storyKey;
        whys.set(key, { ...hit, storyKey: key });
        emit("why", { key, why: whys.get(key) });
      }
    }
  });

  console.info("[fb-why] inject ready (capture + recent buffer)");
})();
