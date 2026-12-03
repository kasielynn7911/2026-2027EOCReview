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
