# Tomcat EOC automatic score dashboard

**Student assignment:** https://kasielynn7911.github.io/2026-2027EOCReview/?day=1&block=1 (change day and block for the fifteen Clever links)

**Teacher results:** https://kasielynn7911.github.io/2026-2027EOCReview/teacher.html

## What happens
- On each assignment launch, a student enters their teacher-issued **pseudonymous code** (4–24 uppercase letters, digits, hyphens). No names, emails or school IDs.
- Link parameters determine day and block (1/3/4). They are not trusted Clever identities. A student can type a different code or edit link parameters; assign and check codes carefully.
- The question answers are scored server-side (answer index zero is the correct option in the underlying question data).
- Scores, pseudonymous code, class block, date, individual answers, and screen departures are sent over HTTPS to the standalone Tomcat Supabase project. Browser retries unsent data when back online; a pending receipt is not a saved submission.
- The separate password-protected teacher dashboard displays live results and exports CSV. It refreshes approximately every 20 seconds.
- Leaving an active assignment freezes the page and increments departures. The teacher must unlock the student from the dashboard.
- Previously completed assignments that were never transmitted cannot be retrospectively recovered from the server.

## Privacy and operations
- Teacher access requires a private high-entropy key. **Never store the key in the public repository or share it with students.**
- The database has row-level security enabled, and anonymous database read/write permissions are revoked. Access to records goes only through server endpoints.
- This is a separately billed Supabase database project under the same organization as Make It Click; it is *not* the Make It Click app database.
- The existing Google Sheets template is **not** automatically synchronized with this project; export results from the teacher dashboard if a Sheet copy is needed.
- Codes entered by students do not provide verified Clever SSO or verified identity. Keep any identity mapping off this public GitHub Pages website.
- **Confirm any off-campus/off-district storage of educational records is compliant with local rules before using with real student assessment data.**

## Operating notes
- If the student sees *Saved to your teacher dashboard*, the server acknowledged receipt. If it says *Saved on this device — waiting to sync*, do not treat that as submitted; retain that browser session and retry.
- If two students use the same code in the same block on the same day, the second submission will be rejected. Never use one common code for all students.
- Results are accessible through the private teacher key, not via the public GitHub Pages source code.

## TCT review links
TCT uses `block=5` for distinct score grouping; students reuse their Block 1 teacher-issued codes. All five days contain alternate-number questions. Friday has 14 questions in both versions.
- Day 1: https://kasielynn7911.github.io/2026-2027EOCReview/?day=1&block=5
- Day 2: https://kasielynn7911.github.io/2026-2027EOCReview/?day=2&block=5
- Day 3: https://kasielynn7911.github.io/2026-2027EOCReview/?day=3&block=5
- Day 4: https://kasielynn7911.github.io/2026-2027EOCReview/?day=4&block=5
- Day 5: https://kasielynn7911.github.io/2026-2027EOCReview/?day=5&block=5

## Teacher-controlled pause and unlock (Nov 30)

- If a student leaves an active assignment tab, the page pauses and saves an associated **paused session** under their teacher-issued code, class and day.
- The student cannot click Resume to clear the pause. The teacher visits `teacher.html`, enters the private teacher access key, selects the class and day, and selects **Unlock** beside that student code.
- The student page checks authorization approximately every three seconds and resumes without clearing browser-session answers once the teacher unlocks it. The dashboard refreshes about every five seconds.
- Students already running an old cached page must **refresh their original assignment tab**, re-enter the same code and resume their preserved browser-session work. Do **not** click Start new student session; closing the session may lose unsynced work.
- Remote unlocking depends on both pages having working internet access; offline student pages remain paused until they can verify an unlock.
- Pseudonymous student codes do not verify real identities. Use unique codes per student within each class/day.

## Live assignment activity

- The teacher dashboard refreshes about every five seconds. Active assignment tabs report the approximate visible question, answered count and last activity, including a heartbeat about every ten seconds. Individual answers continue to be transmitted on submission.
- The live view uses the same day and class filters as the scores and freeze controls.
