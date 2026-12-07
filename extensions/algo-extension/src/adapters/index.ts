export interface SocialNetworkAdapter {
  name: string;
  hosts: string[];
  /** CSS selector matching one post element in the feed. */
  postSelector: string;
  /** Optional selector, searched inside each post, where the button is mounted. Defaults to the post itself. */
  badgeSelector?: string;
  /** Whether the button is appended or prepended to its target element. */
  insertMode: "append" | "prepend";
  /** Optional inline styles applied to the button's target element (camelCase keys). */
  parentStyle?: Record<string, string>;
  /** Number of levels to climb up the DOM tree from the badge element to find the target element. */
  badgeParentLevels?: number;
  /** Optional selector, searched inside each post, where the popup is rendered instead of next to the button. */
  popupSelector?: string;
  /** Optional inline styles applied to the shadow host elements of the button and the popup (camelCase keys). */
  hostStyle?: Record<string, string>;
  /** On page URLs matching this pattern, only the first post is badged (the others are comments). */
  singlePostPathPattern?: RegExp;
}

const adapters: SocialNetworkAdapter[] = [
  {
    name: "bluesky",
    hosts: ["bsky.app"],
    postSelector: '[data-testid^="feedItem-by-"]',
    insertMode: "append",
    hostStyle: {
      position: "absolute",
      top: "8px",
      right: "15px"
    }
  },
  {
    name: "x",
    hosts: ["x.com", "twitter.com"],
    postSelector: 'article[data-testid="tweet"]',
    badgeParentLevels: 4,
    badgeSelector: 'button[aria-label="More"]',
    popupSelector: 'div div div',
    singlePostPathPattern: /\/status\/\d+/,
    insertMode: "prepend",
  }
];

export function getAdapter(hostname: string): SocialNetworkAdapter | undefined {
  return adapters.find((a) => a.hosts.includes(hostname));
}
