# Tomcat EOC automatic score dashboard

**Student assignment:** https://kasielynn7911.github.io/2026-2027EOCReview/?day=1&block=1 (change day and block for the fifteen Clever links)

**Teacher results:** https://kasielynn7911.github.io/2026-2027EOCReview/teacher.html

## What happens
- On each assignment launch, a student enters their **first name only**. The browser keeps a separate check-in ID for that class and assignment. No last names, emails, or school IDs are requested.
- Link parameters determine day and block (1/3/4). They are not trusted Clever identities. First names are self-entered. The dashboard shows a short check-in ID to distinguish students with the same first name.
- The question answers are scored server-side (answer index zero is the correct option in the underlying question data).
- First name, check-in ID, scores, class block, date, individual answers, and screen departures are sent over HTTPS to the standalone Tomcat Supabase project. Browser retries unsent data when back online; a pending receipt is not a saved submission.
- The separate password-protected teacher dashboard displays live results and exports CSV. It refreshes approximately every 20 seconds.
- Leaving an active assignment freezes the page and increments departures. The teacher must unlock the student from the dashboard.
- Previously completed assignments that were never transmitted cannot be retrospectively recovered from the server.

## Privacy and operations
- Teacher access requires a private high-entropy key. **Never store the key in the public repository or share it with students.**
- The database has row-level security enabled, and anonymous database read/write permissions are revoked. Access to records goes only through server endpoints.
- This is a separately billed Supabase database project under the same organization as Make It Click; it is *not* the Make It Click app database.
- The existing Google Sheets template is **not** automatically synchronized with this project; export results from the teacher dashboard if a Sheet copy is needed.
- Codes entered by students do not provide verified Clever SSO or verified identity. The first name is returned only to the authenticated teacher dashboard and is omitted from CSV exports.
- **Confirm any off-campus/off-district storage of educational records is compliant with local rules before using with real student assessment data.**

## Operating notes
- If the student sees *Saved to your teacher dashboard*, the server acknowledged receipt. If it says *Saved on this device — waiting to sync*, do not treat that as submitted; retain that browser session and retry.
- Use the same device and browser for the full assignment. Separate browsers receive separate check-in IDs, even when first names match.
- Results are accessible through the private teacher key, not via the public GitHub Pages source code.

## TCT review links
TCT uses `block=5` for distinct score grouping. All five days contain alternate-number questions. Friday has 14 questions in both versions.
- Day 1: https://kasielynn7911.github.io/2026-2027EOCReview/?day=1&block=5
- Day 2: https://kasielynn7911.github.io/2026-2027EOCReview/?day=2&block=5
- Day 3: https://kasielynn7911.github.io/2026-2027EOCReview/?day=3&block=5
- Day 4: https://kasielynn7911.github.io/2026-2027EOCReview/?day=4&block=5
- Day 5: https://kasielynn7911.github.io/2026-2027EOCReview/?day=5&block=5

## Teacher-controlled pause and unlock (Nov 30)

- If a student leaves an active assignment tab, the page pauses and saves an associated **paused session** under their check-in ID, class and day.
- The student cannot click Resume to clear the pause. The teacher visits `teacher.html`, enters the private teacher access key, selects the class and day, and selects **Unlock** beside that student.
- The student page checks authorization approximately every three seconds and resumes without clearing browser-session answers once the teacher unlocks it. The dashboard refreshes about every five seconds.
- Students already running an old cached page must **refresh their original assignment tab**, continue with their first-name check-in. Keep the original tab open to preserve unsynced work.
- Remote unlocking depends on both pages having working internet access; offline student pages remain paused until they can verify an unlock.
- Self-entered names do not verify Clever identities.

## Live assignment activity

- The teacher dashboard refreshes about every five seconds. Active assignment tabs report the approximate visible question, answered count and last activity, including a heartbeat about every ten seconds. Individual answers continue to be transmitted on submission.
- The live view uses the same day and class filters as the scores and freeze controls.

## 20-question anchor chart packet

Use `?day=6&block=1`, `?day=6&block=3`, `?day=6&block=4`, or `?day=6&block=5`. The packet has its own dashboard filter and the same first-name check-in, live activity and teacher unlock. Twelve objective items receive an automatic score. The eight written responses and all submitted work are available under Responses. The printable packet is separate from the online submission flow.

## 25-question deliberate practice

Use `?day=7&block=1`, `?day=7&block=3`, `?day=7&block=4`, or `?day=7&block=5`. Fifteen objective questions are scored automatically. The dashboard shows the ten written responses and all submitted work.

Choose **Live answers** beside a student to open their current answers and written work. The panel checks for updates every three seconds. Earlier assignments will show draft responses after students reload to pick up the live-answer update. Submitted work is available in the usual Responses column.
