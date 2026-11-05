# ElVIORA Studios — Marketing Site

Separate marketing / sales website for **ElVIORA Studios**. The clinical planning app stays independent and should be deployed to **`app.elviora.cosmetic`**.

| Surface | Domain (prod) | Dev |
| --- | --- | --- |
| Marketing + billing + tickets | `elviora.cosmetic` / `www.elviora.cosmetic` | `http://localhost:3001` |
| Studio clinical app | `app.elviora.cosmetic` | `http://localhost:3000` |

## Run locally

```powershell
cd marketing
npm install
copy .env.example .env.local
npm run dev
```

Open [http://localhost:3001](http://localhost:3001).

## Customer journey

1. **Register** `/register` — clinic account
2. **Subscribe** `/pricing` → `/pricing/subscribe` — demo checkout (30-day period)
3. **Account** `/account` — days remaining, open Studio, billing, tickets
4. **Studio** — launch via `NEXT_PUBLIC_APP_URL` (defaults to `https://app.elviora.cosmetic`)

## New pages

| Route | Purpose |
| --- | --- |
| `/register` | Create clinic account |
| `/login` | Sign in |
| `/account` | Overview + Studio launch |
| `/account/billing` | Plan, days remaining, card last4 |
| `/account/tickets` | Support tickets + replies |
| `/pricing/subscribe` | Card checkout (demo / Stripe-ready) |

Studio UI previews (2D + 3D frames) appear on Home and Product.

## APIs

- `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout`
- `GET /api/account`
- `POST /api/checkout` — activates subscription (demo charge)
- `GET/POST /api/tickets` · `GET/POST /api/tickets/[id]`

Account data is stored in `marketing/.data/store.json` (gitignored). Replace with a real database + Stripe before production.

## Production domains

Point DNS:

- `elviora.cosmetic` / `www` → this Next.js marketing deploy
- `app.elviora.cosmetic` → the Studio app (repo root Next.js)

Set:

```env
NEXT_PUBLIC_MARKETING_URL=https://elviora.cosmetic
NEXT_PUBLIC_APP_URL=https://app.elviora.cosmetic
AUTH_SECRET=<long-random>
```

## Stack

Next.js 14, TypeScript, Tailwind, Cormorant Garamond + Outfit, forest/gold brand.
