# nathansandy: personal site

A single-page, heavily animated personal site for Nathan Sandy, in the **“Soft Focus”** design direction
(see [`DESIGN.md`](DESIGN.md) for the research, palette, type and motion language).

- Plain HTML / CSS / JS, **no build step**
- GSAP 3.15 (ScrollTrigger, SplitText, CustomEase) + Lenis smooth scroll, vendored in `assets/vendor/`
- A raw-WebGL “living light” background (`js/light.js`), fonts self-hosted in `assets/fonts/` (Sora, Geist, Geist Mono)
- Works without JavaScript and respects `prefers-reduced-motion`, plus a pause-motion button in the nav

## Run it locally

Any static server works. From the repo root:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` directly from disk mostly works too, but a server is closer to production.

## Deploy

Upload the repo as-is to any static host (GitHub Pages, Netlify, Cloudflare Pages, your own server).
`404.html` is picked up automatically by GitHub Pages / Netlify. The `mockups/` folder isn't needed in production.

## Fill in the placeholders

Search `index.html` for `[PLACEHOLDER` (they render as small orange tags so they're easy to spot on the page):

| What | Where |
|---|---|
| School / major | About → “College student” card; Journey → “Started college” |
| Troop / Eagle project | About → “Eagle Scout” card; Journey → “Earned Eagle Scout” |
| Study Spot & Toilet Quest one-liners | Work → cards 03 and 04; Journey → “Shipped Study Spot & Toilet Quest” |
| Help Harbor link | Work → card 02 (add a `round-link` like Nathan Net’s) |
| Languages / frameworks / tools | Skills → second marquee row + the four group cards |
| Years & order of milestones | Journey → each `[YEAR]` (reorder the `<li>`s if needed) |
| Email | Contact → the `data-email` span. The *Say hello* button’s `mailto:` and the *Copy* button pick it up automatically |
| GitHub URL | Footer → the GitHub link (also remove `data-placeholder-link`) |
| `og:url` / `og:image` | `<head>` |

## Structure

```
index.html          markup for all six sections
css/main.css        tokens, layout, components, pre-reveal states
js/light.js         WebGL background (orbs + dot grid + grain), theme-driven
js/main.js          Lenis, ScrollTrigger scenes, SplitText reveals, theme blending,
                    nav, cursor, magnetic buttons, tilt cards, intro / page transitions
404.html            standalone not-found page using the same styles
assets/vendor       gsap, ScrollTrigger, SplitText, CustomEase, lenis (+ licenses)
assets/fonts        woff2 + OFL licenses
mockups/            the three design explorations (A Night to Sunrise, B Field Guide, C Soft Focus)
```

### How the blending works

No section paints its own background. Each `<section data-theme="…">` maps to a theme in `js/main.js`
(`THEMES`). Every frame, the page’s scroll position is converted into a blend between neighbouring themes,
which is written to CSS variables (`--bg`, `--fg`, `--muted`, …) and to the WebGL shader uniforms, so the
colour, text and light all shift together with no seams. To recolour a section, edit its entry in `THEMES`.

## Licences

GSAP is free under the GreenSock Standard “no charge” licence (all plugins, since 3.13). Lenis is MIT.
Fonts are SIL Open Font License (see `assets/fonts/OFL-*.txt`).
