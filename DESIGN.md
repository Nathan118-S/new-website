# Nathan Sandy — Design Direction: “Soft Focus”

A calm, modern, light-first personal site. One living light source sits behind the
whole page; sections never paint their own backgrounds, so the page reads as a single
continuous surface whose tone shifts as you scroll, from porcelain to a dark "work"
chapter and back to light. Motion is precise and quiet: things arrive, they don't perform.

Mockups for this and the two rejected directions live in [`mockups/`](mockups/)
(`soft-focus.html` / `C-*.png` is the chosen one).

---

## 1. Research summary (what we borrowed and from where)

Five parallel research passes covered hero sections, scroll animation, blending, portfolios,
and performance/accessibility. Key takeaways that shaped this direction:

| Area | Finding | Source(s) | How we use it |
|---|---|---|---|
| Hero | Masked line/char rise + blur-to-sharp on load is the strongest low-cost reveal | Codrops *Blurry Text Reveal* (2024), Codrops *7 GSAP Tips* (SplitText `mask: "lines"`), Trionn case study (2026) | Name reveals char-by-char from a mask with a blur → sharp settle |
| Hero | Cheap "living" backgrounds: one fragment shader, no Three.js | Stripe/Whatamesh gradient (Codrops 2022), Bayer dithering (Codrops 2025) | Single raw-WebGL shader: drifting gradient orbs + dot grid that brightens near the cursor |
| Scroll | "Scroll is a playhead": one master timeline per pinned scene, Lenis driven by `gsap.ticker` | Codrops *Sticky Grid Scroll* (2026), Trionn, Brandon Yasin SOTD | About pin + word fill, Work pin + horizontal track, one shared ticker |
| Scroll | Horizontal gallery = pin + `x` scrub; nested effects via `containerAnimation` (linear ease required) | GSAP 3.8 notes, GreenSock pens | Work track with per-card inner parallax |
| Blending | Make colour a pure function of scroll, not `onEnter` tweens (they fight and flash) | GSAP forums, Codrops mood-based backgrounds | Per-section themes interpolated from scroll position into CSS vars + shader uniforms |
| Blending | No section paints its own background; one fixed canvas behind everything | Codrops *Rock the Stage* (2021), Awwwards "background transition" examples | Fixed `<canvas>` + transparent sections = no seams, ever |
| Portfolio | Projects as proof; no skill percentage bars; big contact CTA with copyable email | Brittany Chiang, Dennis Snellenberg, Rauno, dev.to discussion | Skills are grouped chips linked to projects; contact has copy-email pill + magnetic CTA |
| Perf | Animate only transform/opacity; cap DPR; pause canvas when hidden; Lenis `syncTouch` off | web.dev, Lenis README, GSAP docs | DPR ≤ 1.5 (≤ 1 on touch), visibility pause, native touch scrolling |
| A11y | `gsap.matchMedia` for reduced motion; hidden states scoped to `.js`; SplitText `aria: "auto"` | GSAP a11y docs, WCAG 2.3.3 / 2.2.2 | Crossfade-only mode, pause-motion button, no-JS safe CSS |

---

## 2. Palette

| Token | Value | Use |
|---|---|---|
| `--porcelain` | `#F6F6F3` | Base page tone (hero, skills) |
| `--mist` | `#EEF0F4` | About (cool tint) |
| `--sand` | `#F3F1EE` | Journey (warm tint) |
| `--night` | `#0B0B0D` | Work chapter |
| `--ink` | `#0C0C0E` | Text on light |
| `--muted` | `#6C6C72` | Secondary text on light |
| `--paper` | `#F2F2F0` / `#9A9AA2` | Text / muted on night |
| Accent gradient | Iris `#7B7CFF` → Sky `#5EC4FF` → Mint `#8EE7C8` → Peach `#FFB89A` | Light orbs, gradient words, progress fills (sparingly) |

**Scroll arc:** Porcelain → Mist → Night → Porcelain → Sand → Lavender-porcelain.
Each boundary blends across ~60% of a viewport, eased with smoothstep.

## 3. Typography

| Role | Face | Settings |
|---|---|---|
| Display / headings | **Sora** (variable) | 500, tracking −0.045 to −0.065em, line-height 0.95–1.05 |
| Body | **Geist** (variable) | 400, 17–21px, line-height 1.55, tracking −0.01em |
| Labels / data | **Geist Mono** | 12–13px, tracking +0.02em |
| Accent | Gradient text (Iris → Sky → teal) on **one** key word per heading | never italic, never a second family |

Type scale (fluid `clamp()`): hero 64→152px, section titles 40→72px, statement 28→52px, body 17→21px.
All fonts self-hosted (`assets/fonts`, OFL).

## 4. Motion language

| Token | Curve | Duration | Used for |
|---|---|---|---|
| **ease-soft** | `cubic-bezier(.22,1,.36,1)` | 0.9s (0.6–1.2) | Every entrance |
| **blend** | `power2.inOut` | 0.6–1s | Crossfades, curtain, colour |
| **scrub** | `none` + Lenis smoothing (`scrub: 1` on pins) | tied to scroll | Pins, parallax, fills, horizontal track |
| **settle** | `back.out(1.2)` / `elastic.out(1,.45)` | 0.6–1s | Magnetic return, hover lifts, counters |

Rules:
1. **Enter:** fade up 24px + blur 6px → 0, stagger 60ms (words/chars 25–35ms). Nothing appears without opacity.
2. **Leave:** scroll-scrubbed drift up + fade (hero, section intros). Reveals reverse when scrolling back above them.
3. **Colour is never animated with a tween.** It is computed from scroll position every frame.
4. **Hover:** lift ≤ 4px, tilt ≤ 8°, magnetic pull ≤ 35% of offset, spring back.
5. **One signature per section:** every section opens with its own "hero moment" (see below).
6. **Reduced motion:** no smooth scroll, no pins, no parallax, no tilt/magnet. Opacity crossfades only (0.5s), static light.

## 5. Section choreography

| Section | Theme | Hero moment | Scroll behaviour |
|---|---|---|---|
| Hero | Porcelain, orbs right | Name chars rise from mask with blur; “Sandy” gradient slides in; glass cards float in | Content drifts up/fades; cards parallax at different depths; light follows cursor |
| About | Mist | Pinned statement fills in word-by-word | Bento cards stagger in, 06 counter counts up, Eagle star spins in, cards tilt on hover |
| Work | Night | Title rises as the page darkens into night | Pinned horizontal track of 6 project cards, inner device parallax, progress rail + counter |
| Skills | Porcelain | Title word rise | Two chip marquees in opposite directions, speed reacts to scroll velocity; group cards stagger |
| Journey | Sand | Heading pinned (sticky) | Gradient line scrubs down; each milestone lights + fades up when reached |
| Contact | Lavender-porcelain, orbs gather centre | Headline chars rise | Light gathers behind the headline; magnetic CTA; copy-email pill |

Global: Lenis smooth scroll, a preloader curtain that fades into the hero, fading exit
transitions for internal page links, a nav that hides on scroll-down and returns on scroll-up
with a sliding active-section indicator, custom cursor (fine pointers only), animated link underlines.

## 6. Stack

- **GSAP 3.15.1** (core, ScrollTrigger, SplitText, CustomEase): free incl. plugins since 3.13 (Standard "no charge" license)
- **Lenis 1.3.30** (MIT): smooth wheel scrolling, native touch
- **Raw WebGL** fragment shader for the living light (no Three.js)
- Plain HTML/CSS/JS, no build step. All libraries and fonts vendored in `assets/` so the site works offline and from any static host.

## 7. Performance & accessibility guardrails

- Only `transform`/`opacity` (plus short `filter: blur` on entrance) are animated.
- Canvas DPR capped at 1.5 (1 on coarse pointers), paused when the tab is hidden or motion is paused.
- `ScrollTrigger.refresh()` after fonts load; `ignoreMobileResize`; `svh` units for full-height scenes.
- Hidden initial states live under `.js` only; a 4s safety timeout reveals everything if scripts fail.
- SplitText `aria: "auto"`; skip link; visible `:focus-visible` rings; custom cursor hidden for keyboard users.
- “Pause motion” toggle in the nav (WCAG 2.2.2) freezes the light and marquees.
