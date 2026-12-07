export type Browser = "chrome" | "firefox";

export const MATCHES = [
  "https://bsky.app/*",
  "https://x.com/*",
  "https://twitter.com/*"
];

const icons = {
  "48": "icons/sunflower48.png",
  "96": "icons/sunflower96.png",
  "128": "icons/sunflower128.png",
};

export function buildManifest(browser: Browser) {
  const manifest: Record<string, unknown> = {
    manifest_version: 3,
    name: "Le dessous des algorithmes",
    version: "0.1.0",
    description: "Affiche une popup d'explication à côté des posts des réseaux sociaux.",
    icons,
    content_scripts: [
      {
        matches: MATCHES,
        js: ["content.js"],
        run_at: "document_idle",
      },
    ],
  };

  if (browser === "firefox") {
    manifest.browser_specific_settings = {
      gecko: {
        id: "algo-extension@le-dessous-des-algorithmes",
        strict_min_version: "128.0",
        data_collection_permissions: { required: ["none"] },
      },
    };
  }

  return manifest;
}
