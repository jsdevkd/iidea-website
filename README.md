# iIDEA website

Website source for the International Institute of Design & Entertainment Arts, Indore.

## Preview locally

Requires Python 3. From this folder, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://localhost:8000/. No build or package installation is required.

## Deploy

Copy the HTML pages, `assets/`, `.htaccess`, `robots.txt` and `sitemap.xml` into the hosting account's `public_html` folder. Include `.htaccess` and the asset-directory `index.html` files. Apache must support the directives in `.htaccess`.

The public domain is https://iidea.co.in/. Contact and application forms use separate Web3Forms public access keys. Keep both integrations when deploying.

The media section includes five videos, corrected official-logo thumbnails, caption files, summaries and transcripts. Original creator attribution and source links are included.

## Home page

The home page is a 3D world built with Three.js. Its scripts, styles and textures are in `home_v3/`, with a few older images in `home_v2_assets/`. Files in `home_v3/` use their own `?v=` address, separate from the rest of the site, so a change to one of them needs a new address in `index.html`. The game on the home page (Road to iIDEA) is in `home_v3/game_runner.js`. On phones it is driven with a thumb stick: drag up to speed up, down to brake, sideways to steer, and tap for the horn. Adding `?ctl=pads` to the address shows the older on screen buttons.

This repository holds the site exactly as iidea.co.in serves it (updated 20 December 2026).

## Live seminar

`seminar.html` sells a paid five-lesson Zoom seminar with Razorpay checkout. Its page script is `assets/js/seminarPage.js` (loaded on demand after Barba navigation) and styles are in `assets/css/seminar.css`. The backend lives in `supabase/`, which is not deployed to `public_html`; see `supabase/README.md` for setup. `refund-policy.html` and `delivery-policy.html` are required by Razorpay and must stay published.

## Maintenance

Page content is in the HTML files. Shared navigation is in `assets/js/components.js`; media content is in `assets/js/mediaData.js`, with matching static `media-*.html` pages for direct access and search indexing. Update both when media content changes.

CSS and JavaScript use a shared `?v=` asset version. Bump that version consistently in all HTML files and the dynamic script reference in `assets/js/main.js` after asset changes. Page initialization must support both direct loads and Barba navigation.
