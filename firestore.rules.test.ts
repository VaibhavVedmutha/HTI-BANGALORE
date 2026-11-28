/**
 * HTI Wholesale Distribution — Firestore Security Rules Test Specification
 * Verifies the 12 "Dirty Dozen" adversarial payloads return PERMISSION_DENIED.
 * Intended to be run against the Firebase Local Emulator Suite with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Order Create',
    collectionPath: 'orders/ord_spoof_01',
    operation: 'create',
    auth: { uid: 'buyer_attacker', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'ord_spoof_01',
      orderNumber: 'HTI-9001',
      buyerUid: 'victim_uid_999',
      buyerEmail: 'attacker@example.com',
      firmName: 'Fake Traders',
      buyerName: 'Attacker',
      phone: '9999999999',
      city: 'Delhi',
      gstNumber: '',
      notes: '',
      status: 'pending',
      itemCount: 1,
      totalPieces: 12,
      totalAmount: 7200,
      stockDeducted: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Order Create',
    collectionPath: 'orders/ord_shadow_02',
    operation: 'create',
    auth: { uid: 'buyer_1', email: 'buyer1@example.com', email_verified: true },
    payload: {
      id: 'ord_shadow_02',
      orderNumber: 'HTI-9002',
      buyerUid: 'buyer_1',
      buyerEmail: 'buyer1@example.com',
      firmName: 'Real Firm',
      buyerName: 'Buyer One',
      phone: '9876543210',
      city: 'Ludhiana',
      gstNumber: '',
      notes: '',
      status: 'pending',
      itemCount: 1,
      totalPieces: 12,
      totalAmount: 7200,
      stockDeducted: false,
      isApproved: true, // Ghost field
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoofing',
    collectionPath: 'products/prod_spoof_03',
    operation: 'create',
    auth: { uid: 'spoof_admin', email: 'vaibhavvedmutha@gmail.com', email_verified: false },
    payload: { id: 'prod_spoof_03', name: 'Spoofed Jacket' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Privilege Escalation to Admins Collection',
    collectionPath: 'admins/buyer_attacker',
    operation: 'create',
    auth: { uid: 'buyer_attacker', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'buyer_attacker', email: 'attacker@example.com', name: 'Attacker' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning with Invalid Characters',
    collectionPath: 'products/bad$id..invalid*chars',
    operation: 'create',
    auth: { uid: 'admin_1', email: 'vaibhavvedmutha@gmail.com', email_verified: true },
    payload: { id: 'bad$id..invalid*chars', name: 'Poisoned SKU' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned Product Category Reference',
    collectionPath: 'products/prod_orphan_06',
    operation: 'create',
    auth: { uid: 'admin_1', email: 'vaibhavvedmutha@gmail.com', email_verified: true },
    payload: { id: 'prod_orphan_06', categoryId: 'nonexistent_cat_999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unbounded QtyOptions Array Poisoning',
    collectionPath: 'products/prod_arr_07',
    operation: 'create',
    auth: { uid: 'admin_1', email: 'vaibhavvedmutha@gmail.com', email_verified: true },
    payload: {
      id: 'prod_arr_07',
      qtyOptions: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-Buyer PII Read on Order',
    collectionPath: 'orders/ord_buyer_a',
    operation: 'get',
    auth: { uid: 'buyer_b', email: 'buyerb@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Hidden Product Read by Public Viewer',
    collectionPath: 'products/prod_hidden_09',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery on Order Create',
    collectionPath: 'orders/ord_time_10',
    operation: 'create',
    auth: { uid: 'buyer_1', email: 'buyer1@example.com', email_verified: true },
    payload: {
      id: 'ord_time_10',
      buyerUid: 'buyer_1',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal State Modification by Buyer',
    collectionPath: 'orders/ord_dispatched_11',
    operation: 'update',
    auth: { uid: 'buyer_1', email: 'buyer1@example.com', email_verified: true },
    payload: { status: 'pending', notes: 'Reopened illegally' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Plaintext Passcode Exfiltration from AdminConfig',
    collectionPath: 'settings/adminConfig',
    operation: 'get',
    auth: { uid: 'buyer_1', email: 'buyer1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
