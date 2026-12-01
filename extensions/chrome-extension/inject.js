/**
 * Runs in the page (MAIN world). Patches fetch to capture getFeed payloads.
 */
(function () {
  const ORIG = window.fetch.bind(window);

  function emitItems(items) {
    window.postMessage(
      { source: "bsky-chronofair-why", type: "feed-items", items },
      "*",
    );
  }

  function normalizeItem(item) {
    if (!item?.post?.uri) return null;
    const reasonType = item.reason?.$type ?? "";
    return {
      uri: item.post.uri,
      authorDid: item.post.author?.did ?? null,
      authorHandle: item.post.author?.handle ?? null,
      shownAsRepost: reasonType.includes("reasonRepost"),
      repostedByDid: item.reason?.by?.did ?? null,
      repostedByHandle: item.reason?.by?.handle ?? null,
      feedContext: item.feedContext ?? null,
      reqId: item.reqId ?? null,
    };
  }

  async function maybeCapture(res, url) {
    try {
      if (!url.includes("app.bsky.feed.getFeed")) return;
      const clone = res.clone();
      const body = await clone.json();
      const items = (body.feed ?? [])
        .map(normalizeItem)
        .filter(Boolean);
      if (items.length) emitItems(items);
    } catch {
      /* ignore non-JSON / aborted */
    }
  }

  window.fetch = async function (...args) {
    const res = await ORIG(...args);
    const req = args[0];
    const url =
      typeof req === "string"
        ? req
        : req instanceof Request
          ? req.url
          : String(req?.url ?? "");
    void maybeCapture(res, url);
    return res;
  };
})();
