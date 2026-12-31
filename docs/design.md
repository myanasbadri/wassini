# Client design (from Figma)

Source: Figma file `dFkfIk6uwYpKGtP1oalpFG`
- Client / Home: node `2:188`. Screenshot: [design/home.png](design/home.png)
- Client / Order tracking: node `2:350`. Screenshot: [design/track.png](design/track.png)

> **Sky restyle (Dec 2026).** The client pages now use a sky-blue palette and photo cards, after reference screenshots of a food delivery app. The layout notes below (from Figma) still describe the tracking page. What changed:
> - **Palette:** `--sky #0a8fcc` (buttons, cart button, selected category); `--brand #0a6c9e` (text, links, the tracking status card); `--accent #ffcf4a` (sun: cart badge, active order, notes); `--tint #e4f4fc` (round category icons, photo placeholders); `--ground #f4f8fa`; `--ink #102230`; `--muted #5a6b77`; `--line #dce7ed`; `--onbrand-muted #cfe6f3`; `--danger-tint #fdeae7`. The shadows `--shadow-float` and `--shadow-soft` are tinted blue.
> - **Contrast:** the screenshots' lighter blue fails contrast under white text, so `--sky` is used only behind bold text of 18px or more; small text uses `--brand`.
> - **Pages in ClientShell:** home, shop page, cart, my orders and tracking. The `client-shell` class re-colours the older shared components (ErrorBox, Totals) to sky.
> - **Components** (`components/client/`):
>   - `Photo` crops the image through Cloudinary, or shows a mist placeholder with an icon.
>   - `OpenPill`.
>   - `ProductSheet` is the bottom sheet: photo, price, − qty +, total, add / update / remove. It closes on Esc, its slide-up is off with reduced motion, and it is the only animation.
>   - `MiniStepper` is for cart lines; below one step it shows a trash icon.
>   - `useOpenErrand`.
> - **Home:** white header with the logo, hero and a pill search box with a float shadow; 5 round category icons; the Ramadan card (deep blue) and errand card. Shop cards have a 16:9 cover photo with the white info panel overlapping its bottom edge; without a cover there is only the panel.
> - **Shop cover:** `GET /api/shops` returns `coverUrl`, the photo of the shop's first available product (by name) that has one, or `''`.
> - **Shop page:** a cover photo with a round back button, then an info panel overlapping it, then products in a 2-column grid (3 from 640px). Each product card is a square photo with a panel overlapping it, and a pill on the panel's top edge: «زيد», `×qty` when in the cart, or «ما ثماش». Tapping a card opens the sheet.
> - **Bottom nav** (on home, my orders and the shop page): الرئيسية, كومونداتي, a raised round cart button with a sun count badge, توصيلة (starts an errand), حسابي.
> - **Cart:** round back button, white cards (lines, your info, promo + totals), and a sticky white bottom bar with the total and «أكّد الطلب».
> - **Product options** in the sheet: one bordered card per group with its name, «اختار واحد», a «لازم» (danger tint) or «كيما تحبّ» (mist) tag, radio rows with `+price`, and «شوف n أخرين» after 4 choices. Until every required group is answered the button is disabled and reads «اختار {group}». With options the sheet always adds (the same options add to their line); the cart shows the choices under the name.
> - Not copied from the screenshots: ratings (out of scope), favorites, the location line.

This file replaces further Figma calls. These values only apply to the restyled client pages: the home page (`/`) and the order tracking page (`/track/:token`). Driver, shop and admin screens keep their old look.

## Tokens (CSS variables in `client/src/index.css`, `:root`)
| Variable | Value | Use |
|---|---|---|
| `--ground` | `#f3f6ef` | Page background, closed pill, cancel button |
| `--surface` | `#ffffff` | Cards, search box, bottom nav |
| `--brand` | `#1f4d3a` | Header, status card, done steps, call button, active nav item |
| `--accent` | `#e4f06a` | Logo text, active-order card, current step dot, motorbike dot |
| `--ink` | `#17221c` | Main text |
| `--muted` | `#55655b` | Secondary text, next steps, delivery row |
| `--line` | `#dce4d8` | Card borders, rails of steps not done yet, divider |
| `--tint` | `#e3eddf` | Ramadan card, icon tiles, open pill, driver avatar |
| `--onbrand` | `#ffffff` | Text on brand |
| `--onbrand-muted` | `#c5d6cb` | Secondary text on brand |
| `--danger` | `#b3321c` | Cancel order text |

- **Spacing:** `--space-4` 4px, `--space-8` 8px, `--space-12` 12px, `--space-16` 16px, `--space-20` 20px, `--space-24` 24px.
- **Radius:** `--radius-control` 14px (search, buttons, icon tiles), `--radius-card` 20px, `--radius-pill` 999px. The home header's bottom corners are 28px (`--radius-header`).
- **Sizes are in px**, because `html` is 18px for the staff screens.

## Type (`@utility` in `index.css`)
| Utility | Font | Size / line height | Weight |
|---|---|---|---|
| `type-display` | Alexandria | 28 / 42 | 700 |
| `type-title` | Alexandria | 20 / 32 | 600 |
| `type-heading` | Alexandria | 16 / 26 | 600 |
| `type-body` | Readex Pro | 15 / 24 | 400 |
| `type-label` | Readex Pro | 14 / 22 | 500 |
| `type-caption` | Readex Pro | 13 / 20 | 400 |

The fonts are self-hosted with `@fontsource/alexandria` and `@fontsource/readex-pro` (Arabic and Latin subsets).

## Icons
The icons are `lucide-react`:

| Where | Icons |
|---|---|
| Logo and driver | `Motorbike` |
| Route line ends | `Store`, `House` |
| Search box | `Search` |
| Ramadan card | `ShoppingBasket` |
| Category tiles | `Carrot` (خضّار), `Store` (عطّار), `Croissant` (مخبزة), `Beef` (جزّار), `UtensilsCrossed` (مطاعم, added after the Figma frame) |
| Bottom nav | `House`, `ReceiptText`, `User` |
| Tracking page | `ChevronRight` (back), `Check`, `Phone` |

- Icon size: 28px in the header and tiles, 24px in shop tiles and the nav, 20px for search and phone, 16px inside step dots.
- **Motorbike direction:** lucide draws it facing right. It is mirrored (`-scale-x-100`) so that it faces left, toward the house.

## Home (`2:188`), top to bottom
1. **Header:**
   - Brand background, padding 24/20, gap 16, bottom corners 28px.
   - Logo row: "وصّيني" in `type-title` and accent, with a 28px motorbike.
   - The location line from Figma is left out, because the app doesn't know the customer's location.
2. "شنوة نجيبولك اليوم؟" in `type-display` and onbrand.
3. **Search box:** surface background, radius-control, padding 12/16, gap 12. Search icon, then the placeholder "لوّج على حانوت ولا منتوج" in `type-body` and muted. It filters shops by name.
4. **Active-order card:**
   - Accent background, radius-card, padding 16, gap 12.
   - Row: status title in `type-heading` and ink, with a "تبّعها" link (`type-label`, underlined).
   - Route line below the row.
   - Only shown when an order saved on this phone is still active.
5. **Content** (padding 24/20, gap 24):
   - **Services:** "قضية رمضان" card (tint background, radius-card, padding 16, gap 8): basket icon, `type-heading` title, `type-caption` muted text. The توصيلة card is left out, because the app has no such service.
   - **Categories:** "شنوة نوع الحانوت؟" in `type-title`, then 5 tiles in 5 equal columns (Figma had 4; مطاعم was added later). Tiles are square, at most 64px, so the row fits from 360px.
     - Each tile is a surface box with a line border, radius-card, padding 16 and a 28px icon, with a `type-label` label under it.
     - Tapping a tile filters the shop list.
   - **Shops:** "حوانت قريبة ليك" in `type-title`, then shop cards.
     - Card: surface, line border, radius-card, padding 16, gap 12.
     - Contents: icon tile (tint, radius-control, padding 12, 24px icon), name in `type-heading`, category in `type-caption` muted, and a pill.
     - Open pill: tint background, brand "محلول". Closed pill: ground background, muted "مسكّر".
6. **Bottom nav:**
   - Surface background, top border in line, padding 12/16.
   - Three items: الرئيسية (active, brand), كومونداتي, حسابي (muted). Each has a 24px icon over a `type-caption` label.

## Order tracking (`2:350`), top to bottom
1. **Top bar** (padding 20/20/12): back chevron, then "كوموند #CODE" in `type-title`.
2. **Status card:**
   - Brand background, radius-card, padding 20, gap 12.
   - Title in `type-title` onbrand, subtitle in `type-body` onbrand-muted, then the route line.
3. **Timeline card:** surface, line border, radius-card, padding 16. Each step row has gap 12, a rail, a label and a time (`type-caption` muted, at the far end).
   - **Done:** 28px brand dot with a white 16px check. Rail line 2px × 28px in brand. Label in `type-body` ink.
   - **Current:** 28px accent dot with a 16px step icon. Rail in line. Label in `type-heading` ink.
   - **Next:** 28px surface dot with a line border. Rail in line. Label in `type-body` muted.
4. **Driver card:**
   - Surface, line border, radius-card, padding 16, gap 12.
   - Avatar: tint circle, padding 12, motorbike icon.
   - Text: "الليفرور متاعك" in `type-heading`, "على موتور" in `type-caption`.
   - Call button: brand, radius-control, padding 12/16, "كلّمو" in `type-label` onbrand, with a phone icon.
5. **Summary:**
   - Surface, line border, radius-card, padding 16, gap 8.
   - Title "قضيتك" in `type-heading`.
   - Item rows "name، qty" with the price at the far end, in `type-body`. The delivery row is muted.
   - Then a 1px line divider, the total row ("المجموع") in `type-heading`, and the note "تخلّص كاش كي توصلك." in `type-caption` muted.
6. **Cancel button:** "بطّل الكوموند", ground background, radius-control, min height 50px, `type-heading` in danger.

## Route line
- The shop (Store icon) sits at the inline start (right side) and the house at the inline end (left side), with a 2px dashed line between them.
- The motorbike sits in a 32px circle, placed with `inset-inline-start`.
  - On the accent card: brand circle, accent icon.
  - On the brand card: accent circle, brand icon.

## Status → step mapping (`client/src/lib/orderProgress.js`)
| Status | Step label | Bike position | Current dot icon |
|---|---|---|---|
| `pending` | تبعثت الكوموند | 0% (faded) | `Clock` |
| `accepted` | الليفرور قبلها | 10% | `Motorbike` |
| `preparing` | قاعدة تتحضّر | 20% | `ShoppingBasket` |
| `ready` | حاضرة | 30% | `PackageCheck` |
| `on_the_way` | الليفرور خرج | 65% | `Motorbike` |
| `delivered` | وصلتك | 100% | every step done (`Check`) |
| `cancelled` | no steps, cancelled box | hidden | none |

## Deliberate differences
- **Prices:** shown with `formatMillimes` (`3,600 DT`), not Figma's `3.600 د.ت`. This is a project rule.
- **Ramadan orders:** the summary shows the estimate badge next to the total until the price is approved.
- **Features with no Figma frame** keep their existing behaviour, restyled with these tokens:
  - service-closed banner
  - recent orders
  - late banner
  - Ramadan price approval
  - requested time
  - WhatsApp links
  - errors
