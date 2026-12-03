# 2026-2027EOCReview
Tomcat EOC Review

### Tomcat Focus on student activities

For a new on-site game, test, or worksheet, load `classroom/student-focus.js` with a
`data-focus-activity` label. Load it before the review-session script, which
registers the first player on check-in. Standalone activities call
`window.tomcatFocus.start(firstName, block, title)` on check-in and
`window.tomcatFocus.finish()` after submission. Time-based activities should
stop advancing while `window.tomcatFocus.blocked()` is true.

The owner’s dashboard lists paused students under **Tomcat Focus · Pause or
resume students**. Browser visibility and focus changes can trigger a pause.
Pages hosted by other sites cannot run this classroom’s Focus guard.

### Optional student accounts

Students create or sign into their account on the existing class hub. Usernames
are unique within a block. Supported activities read and write named progress
slots through `window.tomcatStudent`, which keeps signed-in work separate from
guest browser storage. Live races and multiplayer rooms still follow their
normal room lifecycle. On a shared device, use **Sign out** on the class hub.

The owner can look up usernames by block and issue temporary passwords under
**Student usernames and password resets**. Temporary passwords expire in 24
hours. The student chooses a new password at sign-in. The account service
stores salted password hashes and revokes older sessions on reset.
