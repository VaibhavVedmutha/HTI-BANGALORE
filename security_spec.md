# HTI Wholesale Distribution — Security Specification

## 1. Data Invariants

1. **Public Catalog Visibility Boundary**: Buyers who are not admins may only `get` or `list` products where `isVisible == true` and categories where `isActive == true`. Hidden or draft catalog items are strictly admin-only.
2. **Referential Integrity on Products**: Every product created in `/products/{productId}` must reference a valid category ID that exists (or exists after the atomic batch) in `/categories/{categoryId}`.
3. **Strict Admin Governance**: Only verified administrators (`request.auth.token.email_verified == true` and either bootstrapped owner email `vaibhavvedmutha@gmail.com` or an existing `/admins/{uid}` record) may create, modify, or delete categories, products, or storefront settings.
4. **PII Isolation on Wholesale Orders**: Orders in `/orders/{orderId}` contain buyer PII (`buyerEmail`, `buyerName`, `phone`, `firmName`, `city`, `gstNumber`). Only the order owner (`buyerUid == request.auth.uid` with verified email) or a verified admin may read an order or its line items.
5. **Master Gate on Order Line Items**: Documents in `/orders/{orderId}/items/{itemId}` cannot exist without a valid parent order in `/orders/{orderId}` and must match the parent order's `buyerUid`.
6. **Terminal State Locking**: Once an order reaches `dispatched` or `cancelled`, non-admin users cannot alter it. Only verified admins may update order status or override states.
7. **Passcode Secret Isolation**: The editable plaintext dealer passcode is stored exclusively in `/settings/adminConfig` (admin-only read/write). `/settings/storefront` exposes only the SHA-256 `passcodeHash` and public catalog display fields.
8. **Temporal & Schema Integrity**: Every document enforces strict `keys().hasAll(...)` and `keys().hasOnly(...)`, string `.size()` bounds, bounded arrays (`<= 10`), regex ID validation (`^[a-zA-Z0-9_\-]+$`), immutable `createdAt`/`buyerUid`, and server-enforced timestamps (`request.time`).

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Condition | Expected Result |
|---|---------------|-------------|----------------------------------|-----------------|
| 1 | **Identity Spoofing** | `/orders/ord-1` (create) | Verified buyer sets `buyerUid: "victim_uid_999"` instead of own UID | `PERMISSION_DENIED` |
| 2 | **Shadow Field Injection** | `/orders/ord-2` (create) | Valid order fields + ghost field `isApproved: true` | `PERMISSION_DENIED` |
| 3 | **Unverified Email Spoofing** | `/products/prod-1` (create) | `email: "vaibhavvedmutha@gmail.com"` with `email_verified: false` | `PERMISSION_DENIED` |
| 4 | **Privilege Escalation** | `/admins/attacker_uid` (create) | Non-admin attempts to add themselves to `/admins` | `PERMISSION_DENIED` |
| 5 | **ID Poisoning** | `/products/bad$id..with*spaces` (create) | Invalid characters or >128 char document ID | `PERMISSION_DENIED` |
| 6 | **Orphaned Product Reference** | `/products/prod-orphan` (create) | Admin creates product with `categoryId: "nonexistent_cat"` | `PERMISSION_DENIED` |
| 7 | **Unbounded Array / Type Poisoning** | `/products/prod-arr` (create) | `qtyOptions` has 15 elements or string element `"twelve"` | `PERMISSION_DENIED` |
| 8 | **PII Cross-Buyer Read** | `/orders/buyerA_order` (get) | Authenticated Buyer B attempts to read Buyer A's order | `PERMISSION_DENIED` |
| 9 | **Hidden Product Scraping** | `/products/hidden_sku` (get) | Unauthenticated viewer attempts to read product with `isVisible: false` | `PERMISSION_DENIED` |
| 10 | **Client Timestamp Forgery** | `/orders/ord-time` (create) | `createdAt` set to backdated timestamp instead of `request.time` | `PERMISSION_DENIED` |
| 11 | **Terminal State Tampering** | `/orders/ord-done` (update) | Buyer attempts to modify order whose status is `dispatched` | `PERMISSION_DENIED` |
| 12 | **Admin Passcode Secret Exfiltration** | `/settings/adminConfig` (get) | Non-admin viewer attempts to read plaintext `dealerPasscode` | `PERMISSION_DENIED` |
