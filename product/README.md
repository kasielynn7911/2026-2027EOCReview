# Project Dashboard

This pilot runs as a separate Node application with its own SQLite database. Use fictional teacher profiles and student nicknames. It reuses the five existing alternate-number review banks, which are loaded as question data on the server.

## What the live classroom uses

- `classroom/hub.js` reads the fixed block from `?block=1`, `3`, `4`, or `5` (TCT), shows a weekly schedule, and builds review links with `?day=<number>&block=<number>`. Its published links and games use the existing Tomcat Winter API.
- `tomcat-sync.js` saves a browser check-in and submission retry queue locally. Session activity, draft answers, and submissions are sent to the Tomcat EOC Supabase endpoint. `TOMCAT_SUBMISSIONS_README.md` documents server-side scoring and database restrictions. The repository contains the client integration.
- `teacher.html` signs in with an access key or remembered browser token, fetches results and active sessions from that API, and filters by class and assignment. The Winter League and formula-race panels use their own live integrations. The pilot makes no requests to those services.

## Run the pilot

Use Node.js 24 and run these commands from the repository root. Set a different password of at least 16 characters for each fictional teacher. The command reads it from the environment.

```sh
export EOC_DB="$PWD/product/eoc-pilot.sqlite"
read -rs 'EOC_TEACHER_PASSWORD?Password for Coach Cedar: ' # macOS zsh
export EOC_TEACHER_PASSWORD
node product/server.mjs add-teacher cedar "Coach Cedar"
read -rs 'EOC_TEACHER_PASSWORD?Password for Coach Maple: ' # macOS zsh
node product/server.mjs add-teacher maple "Coach Maple"
unset EOC_TEACHER_PASSWORD
node product/server.mjs
```

In Bash, use `read -rsp 'Password: ' EOC_TEACHER_PASSWORD` for each password prompt. Open [the local dashboard](http://127.0.0.1:4170/teacher). Sign in as each teacher in a separate browser profile, create a class, and use **Post an activity** to choose a game, test, or worksheet. Open each class link from a student browser and submit with a made-up nickname. The same class link stays valid when you post more activities.

The hosted class URL can be pasted into **Add → Link** on a [Clever Teacher Page](https://support.clever.com/hc/s/articles/360001158323?language=en_US). Test this with a hosted HTTPS URL. Clever is used as a launcher in this pilot. Students enter their nickname on the class site.

```sh
node --test product/pilot.test.mjs
```

The test provisions two teacher accounts in a temporary database. It checks their separate class links, results and question sets, test freeze and unlock, worksheet responses, game scores, CSV permissions, theme isolation, assistant access and revocation, and persistence across a restart.

## Reuse a question set

Open **Activity builder** from the dashboard. Create a set with 1–40 multiple-choice questions, 2–4 choices per question, and an answer key. Adding a standard or topic tag is optional. To start from a spreadsheet, export it as CSV with the header `prompt,a,b,c,d,correct,standard`. Use A–D in the `correct` column. Leave unused choice columns and tags blank. Choose the file or paste the CSV into the builder, then select **Add CSV questions** and save the set.

On the dashboard, open **Post an activity** in a class, choose the format, and pick a set under **Your question sets**. Reuse the same set across classes and formats. Editing the set updates future postings. Existing assignments and scores keep the questions and answer key they were posted with.

## Pilot features

- Spacious dashboard with class and activity dropdowns, class links, assignment scores, response details, question accuracy, below-70% counts, and CSV.
- Free-throw game, multiple-choice tests, and printable worksheets with space to show work. Each format can use a teacher-created set or a built-in Algebra 1 review bank.
- Review Focus for tests. The teacher sees draft answers, can pause a class or freeze a session, and can unlock it. Switching away after answering a question pauses that browser session. This runs inside the browser and depends on student connectivity.
- Separate read-only assistant account. A teacher can grant and revoke one assistant's access. The assistant can view and download the teacher's class results.
- Per-teacher colors, nine pattern choices, banner upload, installed font names or an uploaded WOFF2 font, and zoom from 80% to 150%. The theme applies to the teacher dashboard and class pages.

The pilot still needs the live formula race, Winter League multiplayer modes and controls, weekly scheduling, original mixed-response packet formats, and offline submission syncing. The public class link uses a fictional nickname workflow.

## Hosting the separate product

Keep GitHub for source. [GitHub Pages usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) exclude commercial SaaS. A paid Render web service can run this Node app with a [persistent disk](https://render.com/docs/disks) under [Render's Terms of Service](https://render.com/terms). For a hosted pilot, bind `HOST=0.0.0.0`, set `EOC_ORIGIN` to the service's HTTPS origin, and set `EOC_DB` to the dedicated mounted disk. Provision teacher accounts using a shell on that service. Use this one-instance database with a dedicated backup schedule before accepting persistent customer data. A deployment using temporary storage can lose classes and submissions on restart.

This branch contains no live classroom access keys, accounts, or results. Commercial launch and testing with real student data are separate from this fictional-data pilot.

## Invitation-only teacher preview

Deploy this branch as a separate service and initialize an empty database. Do not
copy the owner's database or existing classroom configuration. Set
`EOC_TEACHER_INVITE_HASH` to the lowercase SHA-256 hex digest of a random
24-character hexadecimal code. Only the hash belongs in the service environment.
Give the original code privately to invited educators, who can create separate
accounts on the teacher sign-in page. This flow only appears when the hash is set.
Limit the preview to fictional data; the free filesystem can reset after idle or a
restart, including test accounts, scores and URLs generated inside this preview.
