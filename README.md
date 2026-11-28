# HIRA TRADING INC — Wholesale Catalog & Distribution Portal

**Location:** Bangalore  
**Contact:** 948937166

A B2B wholesale knitwear and winter apparel catalog with real-time Firebase inventory control, permitted customer mobile access, and an Admin Dashboard secured with Mobile OTP (`+91 8722263556`).

## Features

- **Permitted Customer Mobile Gate**: Customers can enter the wholesale catalog only if their 10-digit mobile number is active in the Admin Panel's **Permitted Mobiles** list (with real-time access revocation).
- **Admin OTP Authentication**: Admin access is secured via Firebase Phone OTP for `8722263556` (`+918722263556`) with Owner Google Sign-In fallback.
- **Categories & Product Management**: Manage categories (Jackets, Cardigans, Sweaters, Hoodies & Fleece, Winter Accessories) and add/edit SKUs with custom garment photos.
- **Real-Time Quantity & Viewer Controls**: Adjust available stock quantities inline and choose exact selectable order quantities per product in the Admin Panel; changes sync immediately to the Viewer Panel.
- **Wholesale Order Sheet**: Buyers build multi-SKU bulk orders, copy formatted WhatsApp order summaries, or submit orders directly to the Admin Orders queue with 1-click stock deduction.

## Getting Started

### Prerequisites

- Node.js 20+
- npm 10+
- A Firebase project with **Firestore** and **Authentication (Phone + Google)** enabled

### Local Development

```bash
npm install
npm run dev
```

The app runs at `http://localhost:3000`.

### Production Build & Typecheck

```bash
npm run lint
npm run build
```

## Firebase Configuration

1. Open your Firebase Console → **Authentication → Sign-in method** and enable **Phone** (and **Google** for owner fallback).
2. Add your production domain under **Authentication → Settings → Authorized domains**.
3. Deploy Firestore security rules:

```bash
npx firebase-tools deploy --only firestore:rules
```

4. (Optional) Deploy the frontend to Firebase Hosting:

```bash
npm run build
npx firebase-tools deploy --only hosting
```

## Repository Structure

```text
├── .github/workflows/ci.yml      # GitHub Actions build & lint check
├── firebase.json                 # Firebase Hosting & Firestore rules config
├── firebase-applet-config.json   # Firebase client SDK config
├── firebase-blueprint.json       # Firestore data model schema
├── firestore.rules               # Hardened Firestore security rules
├── index.html                    # App HTML entry point
├── package.json                  # Dependencies and scripts
├── vite.config.ts                # Vite + Tailwind v4 build config
└── src/
    ├── App.tsx                   # Main app shell & real-time subscriptions
    ├── main.tsx                  # React entrypoint with ErrorBoundary
    ├── types.ts                  # Shared TypeScript interfaces
    ├── index.css                 # Tailwind v4 theme & typography
    ├── assets/images/            # Studio product imagery
    ├── lib/
    │   ├── firebase.ts           # Firebase SDK, Phone OTP & error handlers
    │   ├── catalogData.ts        # Defaults, phone normalization & helpers
    │   └── firestoreService.ts   # Firestore CRUD & real-time listeners
    └── components/
        ├── MobileAccessGate.tsx  # Customer mobile & Admin OTP login gate
        ├── ViewerCatalog.tsx     # Wholesale buyer product catalog
        ├── OrderDrawer.tsx       # Slide-over wholesale order sheet
        ├── AdminDashboard.tsx    # Admin inventory, qty, mobiles & orders
        ├── ProductFormModal.tsx  # Add/edit SKU modal
        ├── ProductImage.tsx      # Resilient product image component
        └── ErrorBoundary.tsx     # Global React error boundary
```
