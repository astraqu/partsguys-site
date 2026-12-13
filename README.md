# Parts Guys website

https://partsguys.astralworks.app. Plain HTML + CSS + a little vanilla JS, no build step. GitHub Pages from `main` (root), custom domain in `CNAME`.

- `index.html` one-page landing (EN / RU / ES)
- `strings.js` every landing page string, one object per language
- `main.js` language switch, App Store badge (`APP_STORE_URL` at the top), hero motion, scroll reveal
- `privacy.html`, `terms.html` legal pages (English only)
- `style.css` shared styles
- `assets/phones/` phone screenshots (png + webp), `assets/badges/app-store.svg` Apple's black US/UK App Store badge (English on every language, unedited), `assets/og.jpg`, icons
- `tools/check.js` non-visual checks: `node tools/check.js [app repo path]`
