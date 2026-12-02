# Firestore Security Specification (Phase 0)

## Data Invariants
1. **Default Deny**: Any unmatched collection or document is denied read and write access.
2. **Public vs. Private Brokerage Isolation**:
   - Unauthenticated home buyers (`clients`) may ONLY read `/listings/{listingId}`, `/listing_photos/{photoId}`, `/agent_contacts/{agentId}` (contact card fields only—NO commission splits, targets, or passwords), and `/settings/workspace`.
   - All internal brokerage collections (`/agents`, `/periods`, `/sales`, `/milestone_rules`, `/notifications`, `/weekly_summaries`, `/calendar_events`, `/client_inquiries`) require verified staff authentication (`isVerifiedUser()`) for both `get` and `list`.
3. **Verified Write Identity**: All write operations (`create`, `update`, `delete`) require an authenticated Google user with `request.auth.token.email_verified == true`, and `updatedByUid` (or `uploadedByUid`) must strictly match `request.auth.uid`.
4. **Strict Schema & Key Allowlisting**: Every entity uses a standalone `isValid[Entity](data)` helper checking required keys, allowed keys (`hasOnly`), types, enums, regex ID patterns (`^[a-zA-Z0-9_\-]+$`), string `.size()` bounds, and array `.size()` bounds.
5. **Immutable Audit Fields & Server Timestamps**: `id`, `agencyId`, and `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Relational Integrity**: Creating a `sale` verifies the referenced `listingId` and `agentId` exist; creating a `listing` verifies the referenced `agentId` exists (or is created in the same batch via `existsAfter`).
7. **Terminal State Locking**: Once a `sale` reaches `payoutStatus == 'Paid'`, non-admin users cannot alter its payout status or amounts.
8. **PII Isolation**: User emails are isolated under `/users/{userId}/private/profile` readable only by the owner or bootstrapped admin (`stazomelato@gmail.com`). Buyer inquiry PII in `/client_inquiries` is readable only by verified staff.
9. **Query Enforcement**: Every `allow list` explicitly evaluates `resource.data.visibility == 'public' && resource.data.agencyId == 'moshoeshoe-street'` without any `get()` calls inside list rules.

## Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Private Brokerage Read**: Unauthenticated client listing `/sales`, `/agents`, or `/client_inquiries`.
2. **Unauthenticated Listing Create**: `POST /listings/list-hack` with `request.auth == null`.
3. **Unverified Email Spoof**: Write with `request.auth.token.email == 'stazomelato@gmail.com'` and `email_verified == false`.
4. **Shadow Ghost Field Injection**: Creating a listing or agent contact with extra field `commissionRatePct` or `isFeaturedHack: true`.
5. **UID Impersonation**: Creating a listing with `updatedByUid: 'other-user-uid'` != `request.auth.uid`.
6. **Client-Spoofed Timestamp**: Creating a listing with client timestamp instead of `request.time`.
7. **ID Poisoning**: Creating a listing at `/listings/../../bad$id` or with 200-char doc ID.
8. **Array Overflow**: Creating a listing with 25 items in `photos` (limit is 12).
9. **String Size Exhaustion**: Setting `title` to a 5,000-character string (limit is 200) or `message` to 10,000 chars.
10. **Terminal Payout Tampering**: Non-admin attempting to revert a `Paid` sale back to `Pending`.
11. **Immutable Field Mutation**: Updating `createdAt` or `id` on an existing listing, agent, or inquiry.
12. **Privilege Escalation / Private PII Cross-Read**: Non-admin setting `role: 'admin'` in `/users/{uid}` or User B reading `/users/{userA}/private/profile`.
