# algo-extension (POC)

Extension Chrome + Firefox (MV3, React + Vite + TypeScript) : ajoute une icône à côté des posts
(Bluesky, X ) qui ouvre une popup. Pas de récupération de données pour l'instant.

## Commandes

```sh
pnpm install
pnpm build            # dist/chrome + dist/firefox
pnpm build:chrome
pnpm build:firefox
pnpm watch:chrome     # rebuild auto
pnpm run:firefox      # lance Firefox avec l'extension (web-ext)
pnpm zip              # dist/zip/*
```

## Tester

- Chrome : `chrome://extensions` → mode développeur → « Charger l'extension non empaquetée » → `dist/chrome`.
- Firefox : `about:debugging#/runtime/this-firefox` → « Charger un module complémentaire temporaire » → `dist/firefox/manifest.json`.
