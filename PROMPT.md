# Wassini (وصّيني): local delivery platform

Build a production-minded web app for a small motorcycle delivery service in Tunisia. Clients order from local shops, a driver accepts, the shop prepares, the driver delivers. The launch is small: 1 driver, 3 to 5 shops, 1 neighbourhood. Keep the code simple enough for one developer to maintain.

## How to work

1. Read this whole file. Ask me only about things that block you; otherwise choose the simplest option and tell me.
2. Create a short `CLAUDE.md` with the commands, structure and key rules below.
3. Work one phase at a time. At the end of each phase, run the tests and the build, fix failures, summarise in a few lines, then STOP and wait for my "ok".
4. Never commit secrets. Keep `.env` in `.gitignore` and maintain `.env.example`.
5. Do not add features that are not listed here.

## Stack

- `client/`: React + Vite, JavaScript, React Router, Tailwind CSS, `@react-oauth/google`, `socket.io-client`, installable PWA
- `server/`: Node + Express, JavaScript (ES modules), Mongoose, Socket.io, `google-auth-library`, `jsonwebtoken`, `zod`, `helmet`, `cors`, `express-rate-limit`, `web-push`
- Tests: Vitest, Supertest, `mongodb-memory-server`
- One repo with npm workspaces. A root `npm run dev` starts both apps.

Hosting: client on Cloudflare Pages, server on Render Free, database on MongoDB Atlas Free. The server can restart at any time and its disk is not persistent, so all state lives in MongoDB. Never store uploads on disk; product images are URLs.

## Roles

| Role | Can do |
|---|---|
| `client` | Order, track and cancel own orders. Login is optional. |
| `livreur` | See pending orders, accept, update the status of own orders |
| `shop` | Manage its own products and availability, update its own orders |
| `admin` | Manage shops, users, roles, delivery fees and all orders |

- Google login is required for `livreur`, `shop` and `admin`. Clients can order as guests with name, phone and address.
- New Google users always get the role `client`. Only an admin can change a role.
- Emails listed in the `ADMIN_EMAILS` env variable become `admin` at login. This creates the first admin.
- Enforce roles AND ownership on the server for every route. Hiding a button is not security.

## Authentication

1. The client gets a Google `credential` and posts it to `POST /api/auth/google`.
2. The server verifies it with `google-auth-library`, checking the audience, and requires `email_verified`.
3. The server upserts the user by `googleId` and returns its own JWT (7 days).
4. The client sends `Authorization: Bearer <token>`. Do not use cookies: client and server are on different domains.
5. Load the user from the database on each request, so a role change or a block applies immediately.

Google may refuse login inside the Facebook and Messenger in-app browsers. Detect them, show a message asking the user to open the site in their normal browser, and keep guest ordering working there.

## Order lifecycle

`pending → accepted → preparing → ready → on_the_way → delivered`, plus `cancelled`

| Transition | Who |
|---|---|
| create → `pending` | client or guest |
| `pending → accepted` | livreur |
| `accepted → preparing` | shop, assigned livreur |
| `preparing → ready` | shop, assigned livreur |
| `ready → on_the_way` | assigned livreur |
| `on_the_way → delivered` | assigned livreur |
| → `cancelled` | client while `pending`; shop before `ready`; assigned livreur or admin before `delivered` |

- The livreur can make the shop's transitions because some shops will only use the phone.
- Admin can make any valid forward transition.
- Put the transitions in ONE module, used by every route. Reject invalid ones with 409.
- Accepting must be atomic (`findOneAndUpdate` filtered on `status: "pending"`), so two drivers can never take the same order.
- Every change appends to `statusHistory`: `{ status, by, role, at, reason }`.
- Cancelling requires a reason: shop closed, product unavailable, client not answering, or other.
- If an order stays `pending` for 5 minutes, flag it, alert the admin, and tell the client they can wait or cancel. Check from the database every minute, so it survives a restart.

## Data models

All money is an integer in **millimes** (1 DT = 1000). Display as `12,500 DT`.

- `User`: googleId, email, name, phone, role, shopId, isBlocked, pushSubscriptions
- `Shop`: name, category, phone, address, isOpen, isActive
- `Product`: shopId, name, price, unit (`piece` or `kg`), imageUrl, isAvailable
- `Order`: code (short, readable), trackingToken, type (`shop` or `ramadan`), clientId (optional), customer { name, phone, address, note }, shopId, livreurId, items [{ productId, name, unitPrice, unit, quantity }], itemsTotal, deliveryFee, total, status, statusHistory, requestedFor, timestamps
- `Settings`: delivery fees, service phone, WhatsApp number, isServiceOpen

Rules:

- One order contains products from one shop only.
- The server calculates every price from the database. Never trust a price sent by the client.
- Copy product names and prices into the order, so later price changes do not alter it.
- Reject orders when the shop is closed or a product is unavailable.
- Accept an idempotency key when creating an order, so a double tap or a retry does not create two.
- Add indexes for the queries actually used.

## Screens

UI in Tunisian Arabic written in Arabic script, right-to-left, mobile first. Keep all text in one file so it can be edited. Large touch targets, readable outdoors, usable on a slow connection.

1. **Client:** shop list, shop page, cart, checkout showing products + delivery = total before confirming, tracking page with a live timeline and a call button.
2. **Livreur:** new orders with accept, my active orders, ONE large button for the next status, call client, call shop, open the address in maps, today's cash total.
3. **Shop:** incoming orders, "preparing" and "ready" buttons, open/closed switch, product list with price and an available/unavailable switch.
4. **Admin:** orders with filters, late orders, shops, products, users and roles, fees, daily totals.

Payment is cash on delivery only.

## Tracking and real time

- Guests track at `/track/:trackingToken`. The token must be long and random (at least 128 bits). Never allow lookup by the short order code alone.
- The public tracking response contains only what that page needs, with no internal IDs or staff emails.
- Socket.io rooms: per order (needs the tracking token or an authorised user), per shop, for drivers and for admins. Check authorisation before joining a room.
- On reconnect, refetch from the API. Sockets are only a signal; the database is the truth.
- Send Web Push (VAPID) to livreurs for new orders and to shops for accepted orders, because sockets do not reach a locked phone. Ask permission after a tap, with a short explanation. On iPhone, explain that the app must first be added to the Home Screen.
- If the API is unreachable, show a WhatsApp button that opens a prefilled message containing the order.

## Ramadan groceries (phase 5)

- The client chooses vegetables and groceries with quantities, adds a free-text note and picks a delivery time.
- Prices change daily, so show an estimate clearly labelled as one.
- After accepting, the livreur enters the real price. The client approves or refuses it on the tracking page. The livreur cannot move to `preparing` until it is approved.
- Store this as `priceStatus`: `estimated`, `awaiting_approval`, `approved` or `refused`. Refusing cancels the order.

## Security

- Validate every input with zod. Allow CORS only from `CLIENT_URL`.
- Rate limit login, order creation and tracking. Set Express `trust proxy` correctly for Render.
- Use one error handler that never leaks stack traces in production.
- Do not log tokens, phone numbers or addresses.

## Environment variables

Server: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `CLIENT_URL`, `ADMIN_EMAILS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

Client: `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_VAPID_PUBLIC_KEY`

The server must stop at startup with a clear message if a required variable is missing.

## Phases

1. **Foundation:** repo, config, database, `GET /health` (public, returns 200), models, a seed script with fake shops and products, Google login, role checks.
2. **Client ordering:** shops, products, cart, guest checkout, tracking page.
3. **Order handling:** transition module, livreur and shop screens, Socket.io updates.
4. **Admin and notifications:** admin screens, late-order alerts, Web Push, PWA, WhatsApp fallback.
5. **Ramadan groceries.**
6. **Deployment:** `render.yaml`, Cloudflare Pages settings, and a `DEPLOY.md` with exact steps for Atlas, Google Cloud Console, Render, Cloudflare Pages and an uptime monitor on `/health`.

## Extra features (phase 7)

Added after launch planning. Keep each one small.

**Clients**
- **Reorder:** on a delivered or cancelled shop order, "عاود نفس الكوموند" refills the cart from the shop's *current* products and prices (unavailable products are skipped, and the client is told).
- **Order history:** page `/orders` (bottom nav "كومونداتي"). Logged-in clients see their account's orders (`GET /api/orders/mine`); every visitor also sees the orders saved on this phone (up to 20).
- **Special request (`errand`, توصيلة):** a third order type with free text (e.g. "جيبلي دوا من الفرمسية"), no products and no shop. It has its own delivery fee in Settings. The price works like Ramadan: after accepting, the driver enters what he paid (0 if nothing), the client approves or refuses, and `preparing` needs an approved price.
- **Delivery estimate:** the median minutes from order to delivery over the last 30 delivered shop orders (14 days, at least 3), rounded up to 5. Shown at checkout and on the tracking page while the order is active. Hidden when there is not enough data.

**Shops**
- **Opening hours:** optional `hours { open, close }` ("HH:MM", Tunisian time, may pass midnight). With hours set, the shop is open only inside them; the manual switch can still close it (holiday). Orders are refused outside the hours.
- **New order alert and ticket:** the shop screen beeps and vibrates when a new order arrives (after one tap to allow sound), and each order has a print button for a simple ticket.
- Out of stock in one tap already exists (the available switch on each product).
- **Product options:** up to 5 "choose one" groups per product (e.g. النوع: Thon, Kebab +1,5 DT), each required or optional, 2 to 12 choices with an extra price (0 allowed). Not for the Ramadan catalogue. The client picks in the product sheet; the server checks the choices (known, one per group, every required group answered) and prices them: `unitPrice = price + extras`. The order line copies `options [{ group, choice, extra }]` by name. The same product with other options is another line. Reorder finds the options again by name, or skips the line.

**Drivers**
- **Earnings:** today's and the last 7 days' delivered orders, cash collected and delivery fees earned.
- **Online/offline switch:** `User.isOnline` (default true). Offline drivers get no push for new orders.
- **Cash to hand in:** delivered orders have `settledAt` (null until the admin marks the driver's cash as received). The driver sees how much he holds.

**Admin**
- **Cash per driver:** list of unsettled cash by driver, with a button to mark it received.
- **Promo codes:** `Promo { code, kind: free_delivery | amount, amount, minItemsTotal, firstOrderOnly, maxUses (0 = no limit), uses, isActive, expiresAt }`. The client types a code at checkout; the server checks it again when creating the order and stores `promoCode` and `discount` on the order. `total = itemsTotal + deliveryFee - discount`, never below 0. "First order" means no earlier non-cancelled order from that phone number.
- **Daily summary:** for a chosen day: orders, delivered, cancelled (by reason), late, revenue, delivery fees, discounts, average delivery time, top 5 shops.
- **Blocked phone numbers:** the admin blocks a number (from the list or from an order); orders from it are refused with a message to call the service.

## Required tests

- Each valid transition works; invalid ones and wrong roles are rejected.
- Two simultaneous accepts: exactly one succeeds.
- A manipulated client price is ignored.
- A shop cannot read or change another shop's orders or products.
- A livreur cannot update an order assigned to someone else.
- A user cannot give themselves a role.
- The same idempotency key creates only one order.
- Tracking with a wrong token returns 404.

In tests, sign a JWT directly for a test user. Do not add a login bypass to the application.

## Out of scope

Online payment, live GPS tracking of the driver, native apps, multi-shop orders, ratings, chat.

Start now with phase 1: give me a short plan, then build it.
