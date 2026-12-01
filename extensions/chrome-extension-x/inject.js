/**
 * MAIN world: capture HomeTimeline (For You) payloads from fetch + XHR.
 */
(function () {
  const SOURCE = "x-foryou-why";

  function emitItems(items) {
    if (!items.length) return;
    window.postMessage({ source: SOURCE, type: "feed-items", items }, "*");
  }

  function isHomeTimelineUrl(url) {
    const u = String(url || "");
    // GraphQL For You — exclude Following (HomeLatestTimeline)
    if (/HomeLatestTimeline/i.test(u)) return false;
    if (/HomeTimeline/i.test(u)) return true;
    // REST-style home timeline (rare / older)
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

  function screenName(user) {
    if (!user) return null;
    return (
      user.core?.screen_name ||
      user.legacy?.screen_name ||
      null
    );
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
    const timelinesDetails = cei.details?.timelinesDetails || {};
    const user = tweet.core?.user_results?.result || null;
    const rel = user?.relationship_perspectives || {};
    const legacy = tweet.legacy || {};

    return {
      id,
      injectionType: timelinesDetails.injectionType || null,
      component: cei.component || null,
      following: typeof rel.following === "boolean" ? rel.following : null,
      followedBy: typeof rel.followed_by === "boolean" ? rel.followed_by : null,
      authorHandle: screenName(user),
      likes: legacy.favorite_count ?? null,
      retweets: legacy.retweet_count ?? null,
      replies: legacy.reply_count ?? null,
      quotes: legacy.quote_count ?? null,
      bookmarks: legacy.bookmark_count ?? null,
      views: tweet.views?.count != null ? Number(tweet.views.count) : null,
      promoted: Boolean(item.promotedMetadata) ||
        String(entry.entryId || "").startsWith("promoted-tweet"),
    };
  }

  function collectEntries(body) {
    const items = [];
    const seen = new Set();

    function take(entries) {
      if (!Array.isArray(entries)) return;
      for (const entry of entries) {
        const item = normalizeEntry(entry);
        if (!item || seen.has(item.id)) continue;
        seen.add(item.id);
        items.push(item);
      }
    }

    const urt =
      body?.data?.home?.home_timeline_urt ||
      body?.data?.home?.homeTimelineUrt ||
      body?.timeline ||
      null;

    const instructions = urt?.instructions;
    if (Array.isArray(instructions)) {
      for (const instr of instructions) {
        take(instr.entries);
        if (instr.entry) take([instr.entry]);
      }
    }

    // REST home.json sometimes nests differently
    take(body?.timeline?.instructions?.flatMap?.((i) => i.entries) || []);

    // Only keep For You–looking batches (skip if page is explicitly following)
    const page = urt?.metadata?.scribeConfig?.page;
    if (page && page !== "for_you") return [];

    return items;
  }

  async function maybeCapture(text, url) {
    try {
      if (!isHomeTimelineUrl(url)) return;
      const body = JSON.parse(text);
      emitItems(collectEntries(body));
    } catch {
      /* ignore */
    }
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const res = await origFetch(...args);
    const req = args[0];
    const url =
      typeof req === "string"
        ? req
        : req instanceof Request
          ? req.url
          : String(req?.url ?? "");
    try {
      if (isHomeTimelineUrl(url)) {
        const clone = res.clone();
        void clone.text().then((t) => maybeCapture(t, url));
      }
    } catch {
      /* ignore */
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
      if (!isHomeTimelineUrl(url)) return;
      try {
        void maybeCapture(xhr.responseText, url);
      } catch {
        /* ignore */
      }
    });
    return xhr;
  }
  PatchedXHR.prototype = OrigXHR.prototype;
  window.XMLHttpRequest = PatchedXHR;
})();
