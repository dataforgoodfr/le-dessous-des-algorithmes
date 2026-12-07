import { createRoot } from "react-dom/client";
import { getAdapter, type SocialNetworkAdapter } from "./adapters";
import { ContextBadge } from "./components/ContextBadge";
import styles from "./styles.css?inline";

const MARK = "data-algo-badge";

const adapter = getAdapter(location.hostname);

function createShadowHost(hostStyle?: Record<string, string>): { host: HTMLDivElement; container: HTMLDivElement } {
  // Shadow DOM isolates our styles from the host site's CSS.
  const host = document.createElement("div");
  Object.assign(host.style, hostStyle);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  const container = document.createElement("div");
  shadow.append(style, container);
  return { host, container };
}

function mount(post: HTMLElement, target: HTMLElement, adapter: SocialNetworkAdapter) {
  Object.assign(target.style, adapter.parentStyle);
  if (getComputedStyle(target).position === "static") target.style.position = "relative";

  const badge = createShadowHost(adapter.hostStyle);
  adapter.insertMode === "prepend" ?  target.prepend(badge.host) : target.append(badge.host);

  let popupContainer: HTMLElement | undefined;
  const popupTarget = adapter.popupSelector ? post.querySelector<HTMLElement>(adapter.popupSelector) : null;
  if (popupTarget) {
    const popup = createShadowHost(adapter.hostStyle);
    popupTarget.append(popup.host);
    popupContainer = popup.container;
  }

  createRoot(badge.container).render(<ContextBadge popupContainer={popupContainer} />);
}

function climb(el: HTMLElement, levels = 0): HTMLElement {
  let target = el;
  for (let i = 0; i < levels && target.parentElement; i++) {
    target = target.parentElement;
  }
  return target;
}

function scan() {
  if (!adapter) return;
  const posts = document.querySelectorAll<HTMLElement>(adapter.postSelector);
  const singlePost = adapter.singlePostPathPattern?.test(location.pathname);
  const candidates = singlePost ? Array.from(posts).slice(0, 1) : Array.from(posts);
  candidates
    .filter((post) => !post.hasAttribute(MARK))
    .forEach((post) => {
      const found = adapter.badgeSelector ? post.querySelector<HTMLElement>(adapter.badgeSelector) : post;
      if (!found) return;
      const target = climb(found, adapter.badgeParentLevels);
      post.setAttribute(MARK, "");
      mount(post, target, adapter);
    });
}

if (adapter) {
  let scheduled = false;
  // Feeds are infinite-scrolling SPAs: rescan (throttled) on DOM changes.
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      scan();
    }, 300);
  }).observe(document.body, { childList: true, subtree: true });
  scan();
}
