# SetLedger Security Specification (Payload-First TDD)

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}/...` where `userId == request.auth.uid`. No user can read, list, create, update, or delete another user's routines, sessions, exercise logs, notes, or settings.
2. All writes require `isSignedIn()` and `request.auth.token.email_verified == true`.
3. `userId` and `createdAt` are immutable on every update (`incoming().userId == existing().userId && incoming().createdAt == existing().createdAt`).
4. Timestamps (`createdAt` on create, `updatedAt` on create/update) strictly match `request.time`.
5. All document ID path variables (`userId`, `routineId`, `sessionId`, `logId`, `noteId`, `docId`) pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars) on single-document operations (`get`, `create`, `update`, `delete`).
6. Every document write enforces exact required + allowed keys via `hasAll` and `hasOnly` on `create`, and `affectedKeys().hasOnly(...)` on `update`.
7. Every string has an explicit `.size()` bound; every array (`exercises`) is bounded to `<= 25` elements and type-checked on element 0 when non-empty.
8. `profile/settings` only permits `docId == 'settings'`.
9. Every `allow list` rule strictly verifies `userId == request.auth.uid && resource.data.userId == request.auth.uid`.
10. Global safety net catch-all denies all unmatched paths (`allow read, write: if false`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-user read**: Authenticated as `userA`, `get /users/userB/routines/r1`.
2. **Cross-user list**: Authenticated as `userA`, `list /users/userB/sessions`.
3. **Spoofed ownerId on create**: Authenticated as `userA`, create `/users/userA/routines/r1` with `{ userId: "userB", ... }`.
4. **Unverified email write**: Authenticated as `userA` with `email_verified: false`, create `/users/userA/notes/n1`.
5. **Shadow field on create**: Create `/users/userA/notes/n1` including extra field `{ isAdmin: true }`.
6. **Shadow field on update**: Update `/users/userA/notes/n1` changing `{ isVerified: true }`.
7. **Mutate immutable userId**: Update `/users/userA/sessions/s1` changing `userId` to `"userB"`.
8. **Mutate immutable createdAt**: Update `/users/userA/sessions/s1` changing `createdAt`.
9. **Client-forged timestamp**: Create `/users/userA/routines/r1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **ID poisoning**: Create `/users/userA/routines/<150-char string>` or containing `$` / spaces.
11. **Oversized string / body DoW**: Create `/users/userA/notes/n1` with `body` length `5001`.
12. **Unbounded exercise array**: Create `/users/userA/sessions/s1` with `exercises` list containing 26 items or non-map element at index 0.
