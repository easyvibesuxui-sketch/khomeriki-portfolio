# khomeriki-portfolio = my-toolkits.com

Free browser-based developer and everyday tools plus a blog. Live at https://my-toolkits.com (Cloudflare Pages on the owner's second Cloudflare account; the team has no access).

- The repo root IS the deployable site: plain static HTML, no build step. Upload the whole folder (or the zip) to the Cloudflare Pages project.
- Imported from the live site on 2026-12-08 (83 sitemap URLs + icons). Cloudflare edge-injected code (Web Analytics beacon, email obfuscation) was removed; Cloudflare adds it again at the edge.
- There is no `404.html` on purpose: Cloudflare Pages then serves `index.html` for unknown paths (same as live).
- Deploy: the owner uploads the zip in the Cloudflare dashboard (Workers & Pages -> project -> Create deployment -> upload). Leave README.md out of the upload (or ignore it; it is harmless).
- AI readiness (AIL-62): `llms.txt`, IndexNow key file `794a7ebb9b111003dc02c124dbd8b080.txt` (key = file name), JSON-LD author Person Nodari Khomeriki. AdSense = Auto ads only (script on tool and blog pages, `ads.txt`); there are no manual ad units.
- Homepage (AIL-254): `index.html` is a plain hub (intro, the 40 tools grouped with a search filter, site FAQ, guide links). The old single-page app is gone; a small inline script in its `<head>` sends old hash links (`/#ip-lookup`, `/#json-formatter`, `/#heic-to-jpg`, `/#lottie-player`, `/#word-counter`, `/#about`, `/#privacy`, `/#contact`, `/#blog`, `/#blog-post`, ...) to the real pages with `location.replace`. When you add a tool, add its tile to the homepage grid.
- The HEIC converter lives on `/heic-converter/`: the browser's own decoder first (Safari), then `heic2any` from jsDelivr (pinned 0.0.4 with SRI), loaded only when needed. Decoding stays on the device.
