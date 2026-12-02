# Quiz ITrivia Security Specification

## 1. Data Invariants
1. **Identity Integrity**: A user can only create or modify their own `UserProfile` (`users/{uid}`) and `QuizSession` (`quizSessions/{id}`) or `Feedback` (`feedback/{id}`) where `userId == request.auth.uid`.
2. **No Self-Assigned Privileges**: Users cannot set `role: "admin"` or `accountStatus: "suspended"` during profile creation or self-update unless they are already verified admins.
3. **PII Isolation**: User emails in `users/{uid}` are readable only by the document owner or a verified admin (`isAdmin()`).
4. **Content Management Isolation**: Only verified admins (`isAdmin()`) may create, edit, or delete `categories` and `questions`.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.
6. **Terminal State Locking**: Finished `MultiplayerRoom` documents (`status == 'finished'`) cannot be mutated by players.

## 2. Dirty Dozen Adversarial Payloads
1. Self-promotion on signup (`users/{uid}` create with `role: "admin"`).
2. Role escalation via profile update (`users/{uid}` update changing `role` to `"admin"`).
3. Unverified email spoofing (`request.auth.token.email == 'juneljhong@gmail.com'` with `email_verified: false`).
4. Cross-user PII read (`get /users/otherUserId` by non-admin player).
5. Shadow field injection on profile update (`{ displayName: "Bob", isAdmin: true }`).
6. Oversized prompt poisoning on question creation (`prompt` > 400 chars).
7. Non-admin question modification (`create/update /questions/{id}` as regular player).
8. Fake score injection for another player (`quizSessions` create with `userId: "victimUid"`).
9. Invalid star rating (`feedback` create with `rating: 99`).
10. Player modifying admin review fields (`feedback` update changing `status: "reviewed"` or `adminNote`).
11. ID poisoning (`questions/abc$%^&*(...1500chars)`).
12. Mutating a finished multiplayer room (`rooms/{id}` update when `resource.data.status == 'finished'`).
