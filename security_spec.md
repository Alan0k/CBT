# Security Specification — CBT SMP Kristen Waibakul (Firestore)

## 1. Data Invariants
1. **School Settings (`/settings/school`)**: Readable by clients for login screen branding (`get` only, no `list`), writable exclusively by verified administrators. Never stores plaintext passwords or secret keys.
2. **Admin Registry (`/admins/{uid}`)**: Only the bootstrapped owner (`edigius.alberson@gmail.com` with `email_verified == true`) or existing registered admins may read or modify admin records. Users cannot self-assign admin privileges.
3. **User Identity (`/users/{uid}`)**: Bound strictly to `request.auth.uid == uid`. Non-admins may only set `role: 'student'` and may never change `role` after creation.
4. **Classrooms (`/classrooms/{classId}`)**: Strictly managed by admins. Signed-in verified users may read classroom metadata matching `schoolCode == '50304109'`.
5. **Student Records (`/students/{studentId}`) & Claims (`/studentClaims/{nisn}`)**:
   - Students may only read/list their own `/students` document where `authUid == request.auth.uid`.
   - Students may never `list` all `/studentClaims`; they may only `get` a specific `/studentClaims/{nisn}` doc and claim it once (`claimedUid == null` or already `request.auth.uid`).
6. **Questions (`/questions/{questionId}`)**: Only admins may `list`, `create`, `update`, or `delete` questions. Signed-in students may only `get` individual questions by ID during an exam.
7. **Exams (`/exams/{examId}`)**: Only admins may `create`, `update`, or `delete` exams. Students may only `list` or `get` exams with `status == 'aktif'`.
8. **Exam Sessions (`/sessions/{sessionId}`)**:
   - Must reference an existing `/exams/{examId}` on creation.
   - `studentUid` is immutable and must equal `request.auth.uid`.
   - Terminal states (`submitted`, `locked`) block all further student updates; only admins may unlock or override scores.
   - `createdAt` / `startedAt` and `updatedAt` are bound to server timestamps (`request.time`) or immutable on update.
9. **Violations (`/violations/{violationId}`)**:
   - Must reference an existing `/sessions/{sessionId}` on creation.
   - Students may only create unresolved (`resolved == false`) logs for their own `studentUid == request.auth.uid`. Only admins may resolve or delete violations.
10. **Leaderboard (`/leaderboard/{studentId}`)**:
    - Contains zero PII (`nisn`, `email`, `pinHash` excluded).
    - Students may only create/update their own leaderboard record where `authUid == request.auth.uid`.

## 2. "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Write**: Creating `/exams/exam-hack` without `request.auth`.
2. **Unverified Email Write**: Creating `/sessions/s1` when `request.auth.token.email_verified == false`.
3. **Privilege Escalation on `/users/{uid}`**: Student creating `/users/{uid}` with `role: 'admin'`.
4. **Self-Admin Injection**: Non-admin student writing `/admins/{uid}` to promote themselves.
5. **Ghost/Shadow Field Injection**: Updating `/sessions/{id}` with extra field `isCheatBypassed: true` rejected by `affectedKeys().hasOnly(...)` and `keys().hasOnly(...)`.
6. **Admin Impersonation / Spoofed Email**: Token with `email: 'edigius.alberson@gmail.com'` and `email_verified: false`.
7. **PII / Student List Scraping**: Student executing `list` query on `/students` without `where('authUid', '==', uid)`.
8. **Question Bank Scraping**: Student executing `list` query on `/questions` to steal all answer keys.
9. **Path ID Poisoning**: Creating `/exams/<150-char-invalid-id>` rejected by `isValidId()`.
10. **Terminal State Bypass**: Student updating `/sessions/{id}` answers after `status == 'locked'` or `status == 'submitted'`.
11. **Timestamp Forgery**: Creating `/violations/{id}` with backdated `createdAt` not matching `request.time`.
12. **Orphan Session Creation**: Creating `/sessions/{id}` with nonexistent `examId: 'fake-exam-id'` rejected by `exists(...)`.
