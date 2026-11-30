# Tomcat EOC automatic submissions — staged, NOT LIVE

This branch has a pseudonymous check-in client, a private PostgreSQL schema, and a write-only Supabase Edge Function. It does NOT modify the active Clever assignment or any existing student session.

## What is complete
- Client-side check-in using teacher-issued 4–24 character codes, stored by block.
- Offline-safe queued submissions, with retry when internet returns.
- Isolated, RLS-protected submission table draft and insert-only server endpoint draft.
- Existing live assignment has its own Pause/Resume button, which has not been altered.

## Before activation
1. Create a **new** Supabase project, separate from Make It Click. The user must choose the organization and agree to any cost. Do not use the Make It Click project's production data.
2. Confirm student-code storage, privacy and consent with district policy. School-assigned IDs, student names and school email addresses must NOT be used in this prototype.
3. Apply `private-schema.sql` to the new database, deploy `edge-function/index.ts`, configure the project URL and CORS, and test that anonymous users CANNOT read records.
4. **Security hardening required before student use**: a public write endpoint with CORS checking alone is not authentication. Add anti-abuse/rate limits, teacher-issued one-use enrollment credentials or anonymous authenticated sessions, integrity checks and protected teacher access. Verify answers and scores server-side against the authoritative answer key rather than trusting the browser. Do not trust student-entered blocks or scores.
5. Build a teacher-authenticated read endpoint and private dashboard, then connect that dashboard (or a district-authorized Sheet). Avoid emailing or publicly sharing roster mappings.
6. Integrate `tomcat-sync.js` into `index.html`, call `start` when assignment is ready and `submit` after scoring. Display **Saved to teacher dashboard** only after server acknowledgment; display **Saved on this device — awaiting sync** while queued.
7. End-to-end test with a fictional student in Blocks 1,3,4, including interrupted internet, duplicate submissions, switching tabs, resume, dashboard access and denied unauthorized reads.
8. Only then merge and publish the assignment change. Old submissions stored only in browser sessionStorage are not available to the backend and cannot be recovered automatically.

## Current real-world constraints
- Clever launch links pass day/block, not verified student identities.
- A code entered at check-in is not equivalent to verified Clever SSO.
- Current Google Sheet is in a personal Google account, is a private empty template, and is NOT linked to submissions.
