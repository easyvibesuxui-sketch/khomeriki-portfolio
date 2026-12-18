# khomeriki-portfolio = my-toolkits.com

Free browser-based developer and everyday tools plus a blog. Live at https://my-toolkits.com (Cloudflare Pages on the owner's second Cloudflare account; the team has no access).

- The repo root IS the deployable site: plain static HTML, no build step. Upload the whole folder (or the zip) to the Cloudflare Pages project.
- Imported from the live site on 2026-12-08 (83 sitemap URLs + icons). Cloudflare edge-injected code (Web Analytics beacon, email obfuscation) was removed; Cloudflare adds it again at the edge.
- There is no `404.html` on purpose: Cloudflare Pages then serves `index.html` for unknown paths (same as live).
- Deploy: the owner uploads the zip in the Cloudflare dashboard (Workers & Pages -> project -> Create deployment -> upload). Leave README.md out of the upload (or ignore it; it is harmless).
- AI readiness (AIL-62): `llms.txt`, IndexNow key file `794a7ebb9b111003dc02c124dbd8b080.txt` (key = file name), JSON-LD author Person Nodari Khomeriki. AdSense = Auto ads only (script on tool and blog pages, `ads.txt`); there are no manual ad units.
