# Simozin Games: play in the browser

Public arcade of the web versions of our games. Site: https://simozin1989.github.io/game-preview/

- `docs/` is the site (GitHub Pages: branch `main`, folder `/docs`)
- Add or update a game: put its icon and banner in `tools/art/<slug>-icon.png` and `<slug>-feature.png`, add one line in `tools/games.json`, run `python3 tools/build.py <slug>`
- When a game goes live on Google Play, change its `0` to `1` in `tools/games.json` and build again: its page then shows the install button and the QR code
- Web ads later: only `static/ads.js` changes
