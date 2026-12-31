# Wassini (وصّيني)

Local motorcycle delivery app (Tunisia). Full spec: `PROMPT.md`. Deployment: `DEPLOY.md`. Client design (Figma tokens, home + tracking layout, status → step mapping): `docs/design.md` — reuse it instead of calling Figma.

## Commands (run from repo root)
- `npm install` — install both workspaces
- `npm run dev` — server (:4000) + client (:5173). Needs `server/.env` and `client/.env` (see `.env.example` files)
- `npm test` — server tests (Vitest + Supertest + mongodb-memory-server) then client tests
- `npm run build` — build the client
- `npm run seed` — fake shops/products + Ramadan catalogue (DELETES all shops/products; local only)
- `node client/scripts/make-icons.mjs` — regenerate PWA icons

## Structure
- `server/src/` — Express 5 (ES modules). `index.js` entry (DB, Socket.io, push, late-order timer), `app.js` builds the HTTP app, `config/env.js` validates env (exits if missing)
  - `lib/transitions.js` — THE order lifecycle (`checkTransition`, `applyTransition`). Every status change goes through it
  - `lib/orderService.js` — order creation: DB pricing, idempotency, one shop per order
  - `lib/serialize.js` — what each audience sees (staff, public tracking). No internal IDs/tokens/emails in tracking
  - `lib/lateOrders.js` — flags orders pending > 5 min every minute (state in DB: `lateAt`)
  - `events.js` — in-process bus; `realtime.js` (Socket.io rooms) and `lib/push.js` (Web Push) listen
  - `routes/` — auth, catalog, orders, track, livreur, shop, admin, push
- `server/test/` — `helpers.js` (`useTestDb`, `createUser` signs a JWT directly, `placeOrder`)
- `client/src/` — React + Vite + Tailwind v4. `text.js` holds ALL UI text, `lib/` (api, money, socket, push, storage, whatsapp), `cart.jsx`, `auth.jsx`, `pages/`, `components/`
- `client/public/` — `sw.js` (offline shell + push), manifest, icons, Cloudflare `_redirects`/`_headers`

## Key rules
- Money = integer millimes (1 DT = 1000). Display with `formatMillimes` → `12,500 DT`.
- Server computes all prices from the DB; never trust client prices. Copy name/price into orders.
- Enforce role AND ownership on the server on every route. `req.user` is loaded from the DB per request. Shop queries always filter on `req.user.shopId`.
- New Google users are `client`; only admins change roles; `ADMIN_EMAILS` become admin at login.
- Auth: `Authorization: Bearer <jwt>` only, no cookies.
- All state in MongoDB (Render restarts, no disk). Images are URLs: product photos are uploaded from the browser straight to Cloudinary with a signature from `POST /api/uploads/signature` (shop/admin only; the secret stays on the server). Every new product needs an `imageUrl`.
- Checkout can attach the customer's GPS point (`customer.location`). Only admins and drivers see it (map link). It never goes to an outside service.
- Validate every input with zod (`.strict()` where extra fields matter).
- Invalid transitions → 409. Accept is atomic (`status: "pending"`, `livreurId: null` filter).
- Sockets are only a signal; clients refetch from the API (also on reconnect). Order rooms get no IDs.
- Ramadan catalogue = the shop with category `ramadan`; Ramadan orders have `shopId: null` and `priceStatus`.
- Order types: `shop`, `ramadan`, `errand` (free-text special request). Ramadan and errand are `PRICED_LATER`: the driver enters the price, the client approves before `preparing`.
- Product options (`optionGroups`, "choose one" only): priced and checked in `orderService.js`, copied by name into `items[].options`. Choice ids stay the same when a shop edits a group (the form sends them back), because carts on phones refer to them. Cart lines are keyed by product + options (`lineKey` in `cart.jsx`).
- Promo codes (`lib/promo.js`): checked at checkout AND again in `createOrder`; `total = itemsTotal + deliveryFee - discount`. Blocked numbers and the first-order check compare the last 8 digits (`lib/phone.js`).
- A shop takes orders when `isOpenNow` (`lib/hours.js`): manual switch AND optional opening hours, Tunisian time.
- Never log tokens, phones, addresses. One error handler, no stack traces in production.
- Never commit secrets; keep `.env.example` files up to date.
- UI: Tunisian Arabic, RTL, mobile first, big touch targets. Tailwind custom classes are `@utility` in `index.css`.
- Client pages (home, shop, cart, my orders, tracking) use `components/client/ClientShell.jsx` and the sky CSS variables (`--sky`, `--brand`, `--space-16`, `type-title`…) in px, because `html` is 18px for staff screens. See `docs/design.md`. Use logical CSS (`ms-`, `start-`), JSX in reading order, no `row-reverse`.
- In tests sign a JWT directly; never add a login bypass. Google verification is injected via `createApp(config, { verifyGoogleCredential })`.
- No features beyond PROMPT.md.
