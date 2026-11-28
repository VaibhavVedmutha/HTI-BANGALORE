# HIRA TRADING INC — Wholesale Catalog & Distribution Portal

**Location:** Bangalore  
**Contact:** 948937166

A full-stack B2B wholesale knitwear and winter apparel portal featuring a buyer-facing **Viewer Panel** and a backend **Admin Dashboard** protected exclusively by **Mobile + PIN** authentication.

## Features

- **Admin Mobile + PIN Login**: Admin Panel access is protected exclusively by the configured Admin Mobile (`8722263556`) and a 6-digit PIN verified server-side with salted `scrypt` hashing and signed session tokens.
- **Permitted Customer Mobile Gate**: Customers can access the wholesale catalog only when their 10-digit mobile number is active in the Admin Panel's **Permitted Mobiles** list. Revoking a mobile in the Admin Panel immediately ends that customer's access.
- **Categories & Product Management**: Manage categories (Jackets, Cardigans, Sweaters, Hoodies & Fleece, Winter Accessories) and add/edit SKUs with studio or uploaded garment photos.
- **Live Quantity & Viewer Controls**: Adjust available warehouse stock inline and configure selectable order quantities per product in the Admin Panel; updates sync to the Viewer Panel.
- **Wholesale Order Sheet**: Permitted customers build multi-SKU bulk orders, copy formatted WhatsApp summaries, or submit orders directly to the Admin Orders queue with 1-click stock deduction.

## Getting Started

### Prerequisites

- Node.js 22+
- npm 10+

### Environment Configuration

Copy `.env.example` to `.env` and set your admin credentials before deploying:

```bash
cp .env.example .env
```

Key variables:
- `ADMIN_MOBILE` — Authorized 10-digit admin mobile number (default: `8722263556`)
- `ADMIN_PIN` — 6-digit Admin PIN (optional locally; if unset, the Admin Login tab provides a one-time First-Time Admin PIN Setup form)
- `SESSION_SECRET` — Random secret string for signing session tokens

### Local Development

```bash
npm install
npm run dev
```

The portal runs at `http://localhost:3000`.

### Production Build & Start (Full-Stack Server)

```bash
npm run lint
npm run build
npm start
```

### Deploy on GitHub Pages (Fixes Blank Page)

1. Push all repository files (including `.github/workflows/deploy-pages.yml`) to the `main` branch.
2. Open your GitHub repository → **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions** (do **not** choose "Deploy from a branch", which serves raw `.tsx` files and produces a blank page).
4. Push a commit or run **Actions → Deploy to GitHub Pages → Run workflow**. GitHub automatically builds `dist/` with relative asset paths (`base: './'`) and publishes your live site.

## Repository Structure

```text
├── .github/workflows/ci.yml      # GitHub Actions install, lint & build workflow
├── .env.example                  # Environment variable template (no secrets)
├── server.ts                     # Express backend API + Vite dev / static server
├── index.html                    # App HTML entry point
├── package.json                  # Dependencies and scripts
├── vite.config.ts                # Vite + Tailwind v4 build config
└── src/
    ├── App.tsx                   # Main app shell & in-memory session management
    ├── main.tsx                  # React entrypoint with ErrorBoundary
    ├── types.ts                  # Shared TypeScript interfaces
    ├── index.css                 # Tailwind v4 theme & typography
    ├── assets/images/            # Studio product imagery
    ├── lib/
    │   ├── apiClient.ts          # Typed REST client for /api/* routes
    │   └── catalogData.ts        # Formatting, image compression & phone helpers
    └── components/
        ├── MobileAccessGate.tsx  # Customer mobile & Admin Mobile+PIN login gate
        ├── ViewerCatalog.tsx     # Wholesale buyer product catalog & orders
        ├── OrderDrawer.tsx       # Slide-over wholesale order sheet
        ├── AdminDashboard.tsx    # Admin inventory, qty, permitted mobiles & orders
        ├── ProductFormModal.tsx  # Add/edit SKU modal
        ├── ProductImage.tsx      # Resilient product image component
        └── ErrorBoundary.tsx     # Global React error boundary
```
