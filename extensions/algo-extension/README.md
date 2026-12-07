# algo-extension (POC)

Extension Chrome + Firefox (MV3, React + Vite + TypeScript) : ajoute une icône à côté des posts
(Bluesky, X, Facebook) qui ouvre une popup vide. Pas de récupération de données pour l'instant.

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

## Structure

- `manifest.config.ts` : manifeste généré par navigateur (spécificités Firefox).
- `src/adapters/` : adapters de réseaux sociaux (sélecteur de post, sélecteur du bouton (optionnel, sinon le post) + nombre de parents à remonter, insertion append/prepend, classe et style optionnels appliqués au parent, sélecteur de popup optionnel dans le post, `hostStyle` optionnel appliqué aux shadow hosts du bouton et de la popup, regex optionnelle de pages (`singlePostPathPattern`) où seul le premier post est badgé, par exemple les pages status sans les commentaires ; point d'extension pour ajouter un réseau).
- `src/content.tsx` : détection des posts (MutationObserver) + montage du badge en Shadow DOM.
- `src/components/ContextBadge.tsx` : bouton (icône + survol) qui ouvre la popup.
- `src/components/SunflowerIcon.tsx` : icône SVG de la sunflower.
- `src/components/ContextPopup.tsx` : contenu de la popup, rendue dans un portail si un conteneur est fourni.
- `src/hooks/usePopupAnchor.ts` : alignement du coin haut-droit de la popup sur le bouton (suivi scroll/resize, correction de position).
- `src/hooks/useOutsideClick.ts` : fermeture de la popup au clic extérieur.
- `public/icons/` : icônes de l'extension (sunflower 48/96/128).
