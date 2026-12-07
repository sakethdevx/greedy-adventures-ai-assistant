# Greedy Adventures design tokens

Extracted from the live greedyadventures.com CSS (Dec 2026) and verified against the clone with side-by-side screenshots at 1440 and 390 px. The source of truth for every UI decision. If this file and a guess disagree, this file wins; if this file and the live site disagree, re-run the `scrape-greedy` skill and update this file.

## Colour
| Token | Value | Use |
|---|---|---|
| `ink` | `#111` | primary text, dark buttons, user chat bubble |
| `ink-2` | `#2b2b2b` | secondary text (card location, footer-bottom) |
| `muted` | `#6b6b6b` | labels, meta, prices |
| `muted-2` | `#8a8a8a` | tertiary text |
| `mist` | `#f3f4f6` | image placeholder, assistant bubble, soft fills |
| `line` | `#e7e7e7` | all borders and dividers |
| `star` | `#f5b400` | rating star only |
| `sky` | `#2f7fe0` | accent (links in prose, focus) |
| `hero-bg` | `#2f6fc4` | hero fallback colour behind the photo |
| `footer` | `#0a0a0a` | footer background |
| `destructive` | `#df2225` | errors |
| `white` | `#fff` | page, cards |
| shadcn base | `--foreground #0a0a0a`, `--muted-foreground #737373`, `--border #e5e5e5`, `--ring #a1a1a1`, `--radius .625rem` | form controls |

Tailwind v4 mapping (defined in `globals.css` `@theme`): `text-ink`, `text-ink-2`, `text-muted`, `bg-mist`, `border-line`, and so on.

### Flat tint pairs (the only purple/orange allowed)
Used ONLY as flat 56px icon tiles on the "Why Greedy Adventures" cards (`--c` icon colour on `--bg` fill):
sky `#2f80ed` on `#e3eefe` · sun `#f26b2d` on `#ffeadc` · mint `#0fa36b` on `#ddf4e9` · lilac `#7c5cf0` on `#ece5ff`.
Never as a gradient, a button, a border, a chat accent or text colour anywhere else.

## Gradients (exactly three, all blue or dark scrims)
```css
/* hero-shade  */ linear-gradient(#06183c61 0%, #06183c00 26%)
/* place-scrim */ linear-gradient(#060a1200 42%, #060a12b8 70%, #060a12f5 100%)
/* finale      */ linear-gradient(#4d94e2 0%, #86b9ee 34%, #cfe1f4 56%, #f4f6f9 70% 100%)
/* reel-scrim  */ linear-gradient(#0000 54%, #00000059 74%, #000000b8 100%)   (neutral black fade, allowed)
```
Any other gradient is a bug. A new gradient needs evidence on the live site and a `brand-allow-gradient` marker comment.

## Typography
- **Inter** (`--sans`): body and UI. Weights 400, 500, 600, 700, 800. Base 16px / line-height 1.4, `-webkit-font-smoothing: antialiased`.
- **League Gothic** (`--display`): **every section heading and the hero h1**, always uppercase (the site overrides its Inter heading rule with `.hero h1, .h2, .places-head h2, .finale-cta h2 { font-family: var(--display); text-transform: uppercase; font-weight: 400; line-height: 1 }`). Card titles, labels and body copy stay Inter.
- Load both with `next/font/google` (CSS variables `--font-inter`, `--font-league-gothic`).

| Element | Spec |
|---|---|
| hero h1 | League Gothic, `clamp(44px, 5.2vw, 76px)` (42px at 600px and below), weight 400, tracking `.03em`, `text-wrap: balance`, shadow `0 2px 24px #06183c59`, line-height 1 |
| hero sub | 19px (15px mobile) / 500, colour `#ffffffeb`, shadow `0 1px 16px #06183c73`, margin-top 16px |
| section `.label` | 16px / 400, `muted` |
| section `.h2` and "Where to next?" | League Gothic 54px (46 at 960, 40 at 600), tracking `.015em`, line-height 1, margin-top 10px |
| finale h2 | League Gothic 88px (76 at 1280, 64 at 960, 56 at 600), tracking `.015em` |
| contact dialog h2 | League Gothic 44px (36 mobile) |
| card / why title | Inter 15.5px / 600, tracking `-.01em`, line-height 1.25–1.3, clamp 2 lines |
| card meta | 12.5px, `muted`, line-height 1.35 |
| place name | 13px / 600, uppercase, tracking `.16em` |
| brand wordmark | 18px / 600, tracking `-.01em` |
| nav links | 14px, tracking `.01em`, gap 34px |

## Layout and spacing
- `.wrap`: `max-width: 1200px + 48px`, **side padding 24px** (content column 1200px). The nav is separate: height 80px, padding `0 64px` (`0 24px` below 960px).
- Base `--gap: 16px` (12px at 600px and below), `--head-gap: 24px`.
- Section top margins: places 72px · why 88 (72 below 960) · block 104 (80 below 600) · finale 104.
- Breakpoints: 1280 (finale type, footer grid), 1100 (courses 4 up, reels 5), 960 (nav collapses to the menu button, places 4 up, courses 3, reels 4, why 2 columns, footer 2 columns), 760 (courses `min(56%, 200px)`, reels `min(42%, 170px)`), 600 (places 44%, one-column heads, stories become a snap rail at 72%).
- Hero is `100svh` (min 620, 540 below 960) with the photo 124% tall at `top: -10%`, parallax by JS.

### Values the live CSS uses that are not named tokens
Neutral, all verified in the site stylesheet: `#cfcfcf` (menu/field hover border), `#e9eaed` (close-button hover), `#2f3640` (finale paragraph), `#0f0f0f61` (glass pill behind reel country), `#08102073` / `#081020a6` (hero scroll button). Hero buttons are 50px high (46px at 600px and below); the Why tile radius is 16 and 14 at 600px and below. Our form hint text uses `muted`, not `muted-2`, to pass AA contrast.

## Components
- **Buttons** (`.btn`): pill (`border-radius: 999px`), 46px high, `0 24px` padding, 15px / 500, tracking `-.005em`, hover `translateY(-1px)`. Variants: `white` (ink on #fff) · `glass` (white on `#ffffff40`, blur 12, hover `#ffffff57`) · `dark` (#fff on #111, hover #000) · `light` (ink on #fff, `1px line` border, hover border `ink`). Nav button: 38px high, 14px, `0 18px`.
- **Round arrows** (`.round-btn`): 44px circle, `1px line` border, white, hover border `#bdbdbd`.
- **Place tile** (`.place`): aspect 5/8, radius 20, bg `#0e1726`, photo with 0.7s zoom hover, scrim gradient, centred 20px flag disc (ring `0 0 0 1.5px #ffffffb3`), name, then spec rows (Altitude / From) above a `#ffffff2e` rule. Coming-soon destinations (Indonesia, Russia) render exactly like the others with an empty spec list; the site's `.place-soon` label exists in its CSS but is not used, so we do not add one.
- **Why card**: 56px tile (radius 16, 48px mobile), title 15.5/600, muted subtitle.
- **Course card** (`.course`): radius 16, `1px line` border, white, image 4/5 on `mist`, white duration tag top-left (radius 8, 12.5/600, shadow `0 4px 12px -4px #00000040`), body padding `14px 16px 16px`, title, meta list, foot with `1px line` top rule: flag + town (13px `ink-2`) left, "From ฿X" (12.5px `muted`, tabular-nums) right. Hover lifts (`translateY` + shadow, 0.35s `cubic-bezier(.2,.7,.2,1)`). Below a 190px card width a container query shrinks the price to 16px and the town to 12px. Meta icons are Phosphor SVGs drawn as a CSS mask (`--ph`), flags are 18x13 with a 1px hairline ring.
- **Reel card**: aspect 9/16, radius 16, neutral bottom scrim, country flag + label + caption in white.
- **FAB** "Contact us": fixed bottom-right 20px (16px mobile), `#111`, white 13.5px / 600, 40px high pill with the site's headset icon, `1px #ffffff29` border, shadow `0 10px 24px -10px #00000080`, hover lifts 2px. The finale button "Ask us anything" carries an outlined speech-bubble icon.
- **Footer** (grid `506px repeat(3, 1fr)`, `1.4fr repeat(3, 1fr)` below 1280): full-bleed `#0a0a0a` (trick: `box-shadow: 0 0 0 100vmax #0a0a0a; clip-path: inset(0 -100vmax)`), white inverted logo (`filter: brightness(0) invert()`), bottom bar `#ffffff1f` rule and `#fff9` text.
- **Contact dialog** (native `<dialog>`, width `min(480px, 100% - 32px)`, radius 24, padding 32, backdrop `#050a148c` + blur 6): "Request a call back" / "Leave your number and we'll call you back to answer your questions." Fields: name, phone, email, activity, question; inputs 46px, radius 12, `1px line` border, focus border `ink`. Our `CallbackForm` is the shared component and the model for the handoff card.

## Chat widget (our addition, in the site's language)
- Launcher: the FAB style, text-only label, **no icon beyond a plain chat-bubble outline or nothing**.
- Panel: white, `1px line` border, radius 20, shadow like the FAB, header with the inverted-logo wordmark on `#111` or plain white with `ink` text, 46px pill input, round 44px dark send button.
- Bubbles: user `#111` with white text, assistant `mist` with `ink` text, radius 16, 15px.
- Cards inside chat reuse `.course` / `.btn` styling at a narrower width. Same radii, same borders, same type scale.
- Empty state: a short factual line and 3 suggestion pills in `btn-light`. No greeting clichés.

### Chat-card variations (deliberate, reviewed)
Cards in the chat reuse the `.course` radius, border, tag and type scale at panel width, with these differences: the image is 4/3 (not 4/5) to keep cards short in a 400px panel; the price sits at 15.5/600 `ink` because it is the decision, not a hint; the flag and town sit in the body; there is no hover lift and no 2-line title clamp. The booking confirmation is a dashed `ink` ticket border (our addition, no equivalent on the site). Warning states use `ink` borders plus a text headline, never `star`.

## BANNED (enforced by `npm run check:brand` and `design-auditor`)
1. Purple, violet, indigo, fuchsia, pink or orange **gradients** (and `from-/via-/to-` classes with those hues).
2. Any gradient beyond the three site gradients plus the neutral reel scrim. No Tailwind `bg-gradient-*` utilities.
3. Sparkle or "magic" icons: `Sparkles`, `Sparkle`, `WandSparkles`, `Wand2`, `AutoAwesome`, ✨, ⭐.
4. Emoji as UI. Wave hands, rockets and so on.
5. Generic SaaS chat chrome: gradient header, bot-avatar blob or robot icon, "AI Assistant" badge, "Powered by AI", "How can I help you today?", typing-dot gimmicks beyond a plain indicator, glow or neon shadows.
6. Glassmorphism beyond the site's own `.btn-glass` and `hero-scroll` blur.
7. Purple or orange hex values that are not in the flat tint pairs above.
8. Absolute URLs whose host is not `greedyadventures.com`, `v2studio.greedyadventures.com`, `images.unsplash.com` or `cdn.jsdelivr.net`.
9. Inventing copy, prices or media that are not in `src/data/greedy-adventures.json`.
