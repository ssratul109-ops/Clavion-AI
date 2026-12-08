# Clavion AI Security Specification (Payload-First TDD)

## 1. Data Invariants

1. **User Isolation**: Every `/users/{userId}` document can only be read, created, or updated by `request.auth.uid == userId` with a verified email.
2. **Conversation Ownership**: Every `/conversations/{conversationId}` document must have `userId == request.auth.uid`. List queries must explicitly evaluate `resource.data.userId == request.auth.uid`.
3. **Message Parent Gate**: Every `/conversations/{conversationId}/messages/{messageId}` operation must verify via `get()` that the parent conversation exists and has `userId == request.auth.uid`.
4. **Memory Ownership**: Every `/memories/{memoryId}` document must belong to `request.auth.uid`, enforce bounded content (`<= 600` chars), and validate allowed categories.
5. **Temporal & Key Integrity**: All `createdAt` and `updatedAt` fields must match `request.time`, immutable fields (`uid`, `userId`, `createdAt`, `role`, `attachments`) cannot be altered after creation, and shadow/extra fields are rejected via `hasOnly()`.
6. **Super Admin Isolation**: Administrative collections (`admin_roles`, `admin_audit_logs`, `ai_usage_events`, `daily_usage_aggregates`, `subscription_plans`, `user_subscriptions`, `payment_transactions`, `payment_webhook_events`, `provider_cost_records`, `pricing_versions`, `operational_events`, `system_configuration`) deny all unauthenticated and standard-user reads and writes. Only verified `super_admin` identities may access them.
7. **Immutable Audit & Webhook Logs**: `admin_audit_logs` and `payment_webhook_events` are append-only (`allow update, delete: if false`) even for super admins.

## 2. Adversarial Test Payloads ("Dirty Dozen")

1. **Unauthenticated Read/Write**: `GET /conversations/conv_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `CREATE /conversations/conv_1` with `email_verified == false` -> `PERMISSION_DENIED`.
3. **UID Spoofing on Conversation**: `CREATE /conversations/conv_1` with `userId: "victim_uid"` while signed in as `"attacker_uid"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: `CREATE /users/uid_1` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Blanket List Scraping**: `LIST /conversations` without `where("userId", "==", uid)` -> `PERMISSION_DENIED`.
6. **Cross-Tenant Message Read**: `GET /conversations/victim_conv/messages/msg_1` as `"attacker_uid"` -> `PERMISSION_DENIED`.
7. **Orphan Message Write**: `CREATE /conversations/nonexistent/messages/msg_1` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: `CREATE /conversations/invalid$id!with/slash` or `>128` chars -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: `CREATE /memories/mem_1` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Ownership Hijack**: `UPDATE /conversations/conv_1` attempting to mutate `userId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Array Exhaustion**: `CREATE /conversations/conv_1/messages/msg_1` with `citations` array of 20 items (`> 12`) -> `PERMISSION_DENIED`.
12. **Privilege Escalation / Admin Scraping**: Standard verified user attempting `CREATE /admin_roles/attacker_uid` or `LIST /ai_usage_events` or `GET /payment_transactions/tx_1` -> `PERMISSION_DENIED`.
