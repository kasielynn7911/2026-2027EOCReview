import { banks, formats } from './bank.mjs';
import { letters, maxQuestions } from './question-sets.mjs';

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const h = escapeHtml;
const brand = 'Level Up Lab';
export const patterns = ['none', 'grid', 'dots', 'diagonal', 'checkerboard', 'waves', 'topographic', 'stripes', 'hexagon'];

export function page(title, body, { theme = '', script = '', help = '', access = false, review = '' } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(title)} · ${brand}</title>
<link rel="stylesheet" href="/style.css">${theme ? `<link rel="stylesheet" href="${h(theme)}">` : ''}
${help ? '<link rel="stylesheet" href="/class-help.css"><script defer src="/class-help.js"' +
  (help==='student'?' data-student-help':'')+'></script>' : ''}
${help==='teacher'?'<script defer src="/teacher-makeup.js"></script>':''}
${access?'<script defer src="/game-access.js"></script>':''}
${review?'<link rel="stylesheet" href="/review-dashboard.css"><script defer src="/review-'+review+'.js"></script>':''}
${script ? `<script src="/${script}.js" defer></script>` : ''}</head>
<body><header><div class="shell"><p class="brand">${brand}</p><h1>${h(title)}</h1></div></header>
<main class="shell">${body}</main></body></html>`;
}

export function loginPage(message = '') {
  return page('Teacher dashboard', `<section class="panel login">
  <h2>Sign in</h2><p>Use your teacher or assistant account. Use fictional data in this pilot.</p>
  <form method="post" action="/login" class="stack">
  <label>Username <input name="handle" required autocomplete="username" maxlength="40"></label>
  <label>Password <input name="password" type="password" required autocomplete="current-password" maxlength="128"></label>
  ${message ? '<p role="alert">' + h(message) + '</p>' : ''}
  <button>Sign in</button></form></section>`);
}

export function dashboardPage(teacher, classes, assignments, sets, origin, error) {
  const ownedCount = teacher.assistant ? 'Assigned classes' : 'Your classes';
  const options = (items, selected) => items.map(([key, label]) =>
    `<option value="${h(key)}"${key === selected ? ' selected' : ''}>${h(label)}</option>`).join('');
  const theme = teacher.theme || {};
  const testClasses=classes.map(classroom=>({id:classroom.id,name:classroom.name,studentUrl:'/class/'+classroom.join_token+'/tests'}));
  return page('Teacher dashboard', `
  <link rel="stylesheet" href="/assessment.css"><script defer src="/assessment-teacher.js"></script>
  <section data-pilot-tests="${h(JSON.stringify(testClasses))}"></section><div class="toolbar"><p>Signed in as <strong>${h(teacher.name)}</strong>${teacher.assistant ? ' · Assistant' : ''}</p>
  ${teacher.assistant ? '' : '<a class="action-link" href="/teacher/builder">Activity builder</a>'}
  <form method="post" action="/teacher/logout"><button class="secondary">Sign out</button></form></div>
  ${error ? '<p class="notice" role="alert">' + h(error) + '</p>' : ''}
  ${teacher.assistant ? '' : `<div class="tools">
    <details class="panel"><summary>Create a class</summary>
      <form method="post" action="/teacher/classes" class="stack">
        <label>Class name <input name="name" required maxlength="70" placeholder="Algebra 1 · Period 2"></label>
        <button>Create class</button>
      </form>
    </details>
    <details class="panel"><summary>Customize appearance</summary>
      <form method="post" action="/teacher/theme" class="stack" data-theme>
        <div class="form-grid">
        <div><label>Accent color (hex) <input name="accent" value="${h(theme.accent || '#135758')}" pattern="#[0-9a-fA-F]{6}" required></label>
        <input type="color" data-color="accent" value="${h(theme.accent || '#135758')}" aria-label="Pick an accent color"></div>
        <div><label>Background color (hex) <input name="background" value="${h(theme.background || '#f2f7f6')}" pattern="#[0-9a-fA-F]{6}" required></label>
        <input type="color" data-color="background" value="${h(theme.background || '#f2f7f6')}" aria-label="Pick a background color"></div>
        <label>Pattern <select name="pattern">${options(patterns.map(pattern => [pattern, pattern[0].toUpperCase() + pattern.slice(1)]), theme.pattern)}</select></label>
        <label>Font family <input name="font" value="${h(theme.font || 'system-ui')}" maxlength="80"></label>
        <label>Banner image <input type="file" data-upload="image" accept="image/png,image/jpeg,image/webp"></label>
        <label>Custom font file <input type="file" data-upload="fontFile" accept=".woff2"></label>
        <label class="inline"><input type="checkbox" name="removeImage" value="1"> Remove banner</label>
        <label class="inline"><input type="checkbox" name="removeFont" value="1"> Remove custom font file</label>
        </div>
        <input type="hidden" name="image"><input type="hidden" name="fontFile">
        <p class="muted">Choose any installed font by name or upload a WOFF2 file. Use a PNG, JPG or WebP under 750 KB for the banner.</p>
        <div class="toolbar"><label>Zoom <select name="zoom">${options([80,90,100,110,125,150].map(size => [String(size), size + '%']), String(theme.zoom || 100))}</select></label>
        <button type="button" class="secondary" data-zoom="-1" aria-label="Zoom out">−</button>
        <button type="button" class="secondary" data-zoom="1" aria-label="Zoom in">+</button></div>
        <button>Save appearance</button><p role="status" data-theme-status></p>
      </form>
    </details>
    <details class="panel"><summary>Assistant access</summary>
      ${teacher.assistantHandle ? `<p><strong>${h(teacher.assistantHandle)}</strong> can view results for your classes.</p>
      <form method="post" action="/teacher/assistant/revoke"><button class="secondary">Revoke access</button></form>`
      : `<form method="post" action="/teacher/assistant" class="stack">
          <p>Give an assistant a separate sign-in with read-only access to your classes and scores.</p>
          <label>Assistant username <input name="handle" required pattern="[a-z0-9-]{3,40}" maxlength="40" autocomplete="off"></label>
          <label>Assistant name <input name="name" required maxlength="60"></label>
          <label>Assistant password <input name="password" type="password" required minlength="16" maxlength="128" autocomplete="new-password"></label>
          <button>Grant access</button>
      </form>`}
    </details>
  </div>`}
  <section><div class="toolbar"><h2>${ownedCount}</h2>
  ${classes.length > 1 ? `<label>Show class <select id="class-filter"><option value="">All classes</option>
  ${options(classes.map(classroom => [classroom.id, classroom.name]))}</select></label>` : ''}</div>
  ${classes.length ? classes.map(classroom => {
    const link = origin + '/class/' + classroom.join_token;
    const classAssignments = assignments.filter(item => item.class_id === classroom.id);
    return `<article class="panel class-card" data-class="${classroom.id}"><div class="toolbar"><h3>${h(classroom.name)}</h3>
    <a href="/class/${classroom.join_token}" target="_blank" rel="noopener">Open student page</a></div>
    <label>Class link for Clever <input value="${h(link)}" readonly data-link></label>
    <button class="secondary" type="button" data-copy>Copy link</button><span role="status" class="copy-status"></span>
    ${teacher.assistant ? '' : `<form method="post" action="/teacher/classes/${classroom.id}/game-lock">
      <button type="submit" name="locked" value="${classroom.locked?'0':'1'}">${classroom.locked?'Unlock games':'Lock games'}</button>
      <span>Games ${classroom.locked?'locked':'open'} for this class</span>
    </form><details><summary>Make-up work</summary>
      ${classroom.makeup.map(item=>`<p>${h(item.date)} · <a href="${h(item.url)}">${h(item.title)}</a></p>`).join('')}
      <form method="post" action="/teacher/classes/${classroom.id}/makeup" class="stack">
        <label>Date <input type="date" name="date" required></label>
        <label>Title <input name="title" maxlength="90" required></label>
        <label>Link for students <input type="url" name="url" required></label>
        <button>Post make-up work</button>
      </form><div data-makeup-local="${h(teacher.id+':'+classroom.id)}"></div>
    </details><details><summary>Post an activity</summary>
      <form method="post" action="/teacher/classes/${classroom.id}/assignments" class="stack">
        <div class="form-grid">
          <label>Title <input name="title" required maxlength="90"></label>
          <label>Activity type <select name="format">${options(Object.entries(formats))}</select></label>
          <label>Question set <select name="bank" required>
            ${sets.length ? '<optgroup label="Your question sets">' + options(sets.map(set => [set.id, set.title])) + '</optgroup>' : ''}
            <optgroup label="Algebra 1 review">${options(Object.keys(banks).map(day => [day, 'Review day ' + day]))}</optgroup>
          </select></label>
        </div>
        <button>Post to class</button>
      </form>
    </details>`}
    ${classAssignments.length ? `<ul class="activity-grid" aria-label="Activities for ${h(classroom.name)}">
      ${classAssignments.map(item => `<li><a class="activity-tile" href="/teacher/results/${item.id}" aria-label="View results for ${h(item.title)}">
        <strong>${h(item.title)}</strong><span>${formats[item.format]}</span>
        <span>${item.submissions} ${item.submissions === 1 ? 'submission' : 'submissions'}${item.average === null ? '' : ' · ' + item.average + '% average'}</span>
      </a></li>`).join('')}</ul>`
      : '<p class="muted">No activities posted yet.</p>'}</article>`;
  }).join('') : '<p class="panel">No classes yet.</p>'}</section>`, { theme: '/teacher/theme.css', script: 'dashboard', help: teacher.assistant?'':'teacher',review:'dashboard' });
}

function questionEditor(question = {}, number = 1) {
  return `<fieldset class="panel stack" data-question-editor>
    <legend>Question <span data-number>${number}</span></legend>
    <label>Prompt <textarea name="prompt" maxlength="500" rows="2" required>${h(question.prompt)}</textarea></label>
    <div class="form-grid">
      ${letters.map((letter, index) => `<label>Choice ${letter}${index >= 2 ? ' (optional)' : ''}
        <input name="option-${letter}" value="${h(question.choices?.[index])}" maxlength="180"${index < 2 ? ' required' : ''}>
      </label>`).join('')}
      <label>Correct choice <select name="correct" required><option value="">Select</option>
        ${letters.map(letter => `<option value="${letter}"${question.correct === letter ? ' selected' : ''}>${letter}</option>`).join('')}
      </select></label>
      <label>Standard or topic tag (optional) <input name="standard" value="${h(question.standard)}" maxlength="80"></label>
    </div>
    <button type="button" class="secondary" data-remove-question hidden>Remove question</button>
  </fieldset>`;
}

export function builderPage(sets, id, title, draft, { csv = '', notice = '', saved = false, error = '' } = {}) {
  const action = '/teacher/builder' + (id ? '/' + id : '');
  return page('Activity builder', `<a class="back" href="/teacher">← Dashboard</a>
  <div class="builder-layout">
    <aside class="panel"><h2>Your question sets</h2>
      <a href="/teacher/builder">New question set</a>
      ${sets.length ? '<ul class="activity-list">' + sets.map(set =>
        `<li><a href="/teacher/builder/${set.id}"${id === set.id ? ' aria-current="page"' : ''}>${h(set.title)}</a>
        <span>${set.count} ${set.count === 1 ? 'question' : 'questions'}</span></li>`).join('') + '</ul>' : '<p>No saved sets yet.</p>'}
    </aside>
    <form method="post" action="${action}" data-question-builder data-limit="${maxQuestions}">
      <section class="panel stack">
        <h2>${id ? 'Edit question set' : 'New question set'}</h2>
        <p>Write multiple-choice questions once. On the dashboard, use the saved set in a game, test, or worksheet.</p>
        ${saved ? '<p role="status">Question set saved. Choose it when you post an activity.</p>' : ''}
        ${notice ? '<p role="status">' + h(notice) + '</p>' : ''}
        ${error ? '<p class="notice" role="alert">' + h(error) + '</p>' : ''}
        <label>Set title <input name="title" required maxlength="90" value="${h(title)}"></label>
        <details${csv ? ' open' : ''}><summary>Import CSV</summary>
          <div class="stack import-fields">
            <p>Use the header <code>prompt,a,b,c,d,correct,standard</code>. Enter a letter A–D for each answer key. Leave unused columns blank.</p>
            <label class="csv-upload" hidden>Choose CSV file <input type="file" data-csv-file accept=".csv,text/csv"></label>
            <label>CSV text <textarea name="csv" rows="5" maxlength="60000" placeholder='prompt,a,b,c,d,correct,standard&#10;"What is 5 + 2?",6,7,8,,B,Addition'>${h(csv)}</textarea></label>
            <button type="submit" class="secondary" name="action" value="import" formnovalidate>Add CSV questions</button>
            <span role="status" data-import-status></span>
          </div>
        </details>
      </section>
      <div data-question-list>${(draft.length ? draft : [{}]).map((question, index) => questionEditor(question, index + 1)).join('')}</div>
      <template data-question-template>${questionEditor()}</template>
      <div class="actions builder-actions">
        <button type="button" class="secondary" data-add-question hidden>Add question</button>
        <button type="submit" name="action" value="save">Save question set</button>
      </div>
      <p role="status" data-question-count></p>
      ${id ? '<p>Edits apply the next time you post this set. Activities already posted keep their original questions and answer key.</p>' : ''}
    </form>
  </div>`, { theme: '/teacher/theme.css', script: 'builder' });
}

export function classPage(classroom, assignments) {
  return page(classroom.name, `<section class="panel"><h2>Choose an activity</h2>
  <p class="muted">This is a pilot. Use fictional nicknames.</p>
  <details class="panel"><summary>Tests</summary><p><a href="/class/${classroom.join_token}/tests">Open class test</a></p></details>
  ${classroom.locked?'<p>Games are locked. Class activities and make-up work are still available.</p>':''}
  ${assignments.length ? '<ul class="activity-grid">' + assignments.map(item =>
    `<li><a class="activity-tile" href="/class/${classroom.join_token}/${item.id}">
      <strong>${h(item.title)}</strong><span>${formats[item.format]}</span>
    </a></li>`).join('') + '</ul>'
    : '<p>No activities posted yet.</p>'}</section>
    <section class="panel"><h2>Make-up work</h2>
    ${classroom.makeup?.length?'<ul class="activity-grid">'+classroom.makeup.map(item=>`<li><a class="activity-tile" href="${h(item.url)}"><strong>${h(item.title)}</strong><span>${h(item.date)}</span></a></li>`).join('')+'</ul>':'<p>No make-up work posted.</p>'}</section>`,
    { theme: '/class/' + classroom.join_token + '/theme.css', help:'student',review:'session' });
}

export function assignmentPage(classroom, assignment, questions, receipt, error = '', values = new URLSearchParams()) {
  const game = assignment.format === 'game';
  const worksheet = assignment.format === 'worksheet';
  const test = assignment.format === 'test';
  return page(assignment.title, `<a class="back" href="/class/${classroom.join_token}">← ${h(classroom.name)}</a>
  ${error ? '<p class="notice" role="alert">' + h(error) + '</p>' : ''}
  <form method="post" class="practice ${game ? 'game' : ''}">
    <section class="panel setup"><p class="muted">${formats[assignment.format]} · ${questions.length} questions</p>
    <label>Fictional nickname <input name="nickname" value="${h(values.get('nickname'))}" maxlength="40" required autocomplete="off"></label>
    <input type="hidden" name="receipt" value="${receipt}">
    <input type="hidden" name="reviewToken" value="">
    ${game ? '<p>Take one free throw per question. Earn two points for each correct shot.</p><p id="game-progress" aria-live="polite"></p><progress id="game-meter" max="' + questions.length + '" value="0" aria-label="Shots answered"></progress>' : ''}
    ${worksheet ? '<p>Choose an answer and show your work in the space provided. Use your browser’s Print option for a paper copy.</p>' : ''}
    </section>
    ${questions.map((question, index) => `<fieldset class="panel question">
      <legend>${index + 1}. ${h(question.prompt)}</legend>
      ${question.choices.map((choice, option) => `<label class="choice"><input type="radio" name="answer-${index}" value="${option}"
       ${values.get('answer-' + index) === String(option) ? ' checked' : ''} required> ${h(choice)}</label>`).join('')}
      ${worksheet ? `<label class="work">Show your work <textarea name="work-${index}" rows="3" maxlength="400">${h(values.get('work-' + index))}</textarea></label>` : ''}
    </fieldset>`).join('')}
    ${game ? '<nav class="game-nav" hidden aria-label="Move between shots"><button type="button" class="secondary" id="previous-shot">Previous</button><button type="button" id="next-shot">Next shot</button></nav>' : ''}
    <button type="submit" id="submit-practice">${game ? 'Finish game' : 'Submit ' + assignment.format}</button>
    <p role="status" class="activity-status"></p>
  </form>${test ? '<dialog id="review-focus"><h2>Review Focus</h2><p id="focus-status" role="status">Waiting for your teacher to resume.</p></dialog>' : ''}`,
  { theme: '/class/' + classroom.join_token + '/theme.css', script: game ? 'game' : test ? 'focus' : '',help:'student',access:game,review:'session' });
}

export function receiptPage(classroom, assignment, { score, total }) {
  return page('Submitted', `<section class="panel"><h2>${h(assignment.title)}</h2>
  <p class="score">${assignment.format === 'game' ? score * 2 + ' points' : score + ' / ' + total}</p>
  <p>${score} of ${total} correct · ${Math.round(score * 100 / total)}%</p>
  <p>Saved to your teacher’s dashboard.</p><a href="/class/${classroom.join_token}">Return to class</a></section>`,
  { theme: '/class/' + classroom.join_token + '/theme.css' });
}

export function resultsPage(assignment, questions, results, active, paused, canEdit) {
  const rows = results.map(row => ({ ...row, responses: JSON.parse(row.responses) }));
  const count = rows.length;
  const average = count ? Math.round(rows.reduce((total, row) => total + row.score / row.total, 0) * 100 / count) + '%' : '—';
  return page(assignment.title, `<a class="back" href="/teacher">← Dashboard</a>
    <div class="toolbar"><p>${h(assignment.class_name)} · ${formats[assignment.format]}</p><div class="actions">
    <a href="/teacher/results/${assignment.id}">Refresh results</a>
    <a href="/teacher/results/${assignment.id}?export=csv">Download CSV</a></div></div>
    ${assignment.format === 'test' ? `<details class="panel result-dropdown" data-result-section="focus">
    <summary>Review Focus</summary>
    <div class="toolbar" data-live-focus="controls"><p>${paused ? 'Class is paused.' : 'Class is open.'}</p>
    ${canEdit ? `<form method="post"><button name="action" value="${paused ? 'resume' : 'pause'}">${paused ? 'Resume class' : 'Pause class'}</button></form>` : ''}</div></details>
    <details class="panel result-dropdown" data-result-section="activity">
    <summary>Live student activity</summary><div data-live-focus="activity">
    ${active.length ? `<div class="scroll"><table><thead><tr><th>Nickname</th><th>Answered</th><th>Departures</th><th>Current answers</th><th>Access</th></tr></thead><tbody>
    ${active.map(row => `<tr><td>${h(row.nickname)}</td><td>${row.answered}/${questions.length}</td><td>${row.departures}</td>
    <td><details><summary>View answers</summary><ol>${JSON.parse(row.responses).map((choice, i) =>
      '<li>' + h(choice === null ? 'Unanswered' : questions[i].choices[choice]) + '</li>').join('')}</ol></details></td>
    <td>${canEdit ? `<form method="post"><input type="hidden" name="receipt" value="${h(row.receipt)}"><button name="action" value="${row.paused ? 'unlock' : 'freeze'}">${row.paused ? 'Unlock' : 'Freeze'}</button></form>` : row.paused ? 'Paused' : 'Open'}</td></tr>`).join('')}
    </tbody></table></div>` : '<p>No active test sessions.</p>'}
    </div></details>` : ''}
    <div class="form-grid metrics"><div class="panel"><strong>${count}</strong> Submissions</div>
    <div class="panel"><strong>${average}</strong> Average score</div>
    <div class="panel"><strong>${rows.filter(row => row.score / row.total < .7).length}</strong> Below 70%</div>
    ${assignment.format === 'test' ? `<div class="panel"><strong>${rows.reduce((sum, row) => sum + row.departures, 0)}</strong> Screen departures</div>` : ''}</div>
    <details class="panel result-dropdown" data-result-section="submissions"><summary>Submitted assignments</summary>
    ${count ? `<div class="scroll"><table><thead><tr><th>Nickname</th><th>Score</th><th>Departures</th><th>Submitted (UTC)</th><th>Responses</th></tr></thead>
    <tbody>${rows.map(row => `<tr><td>${h(row.nickname)}</td><td>${row.score}/${row.total}</td><td>${row.departures}</td><td>${h(row.submitted_at.slice(0, 16).replace('T', ' '))}</td>
    <td><details><summary>View answers</summary><ol>${row.responses.map((item, index) => `<li>${h(questions[index].choices[item.choice])} ·
    ${item.choice === questions[index].correct ? 'Correct' : 'Incorrect'}${item.work ? '<p>' + h(item.work) + '</p>' : ''}</li>`).join('')}</ol></details></td></tr>`).join('')}</tbody></table></div>` : '<p>Results appear after students submit.</p>'}</details>
    <section class="panel"><h2>Question accuracy</h2>
    <div class="scroll"><table><thead><tr><th>Question</th><th>Standard</th><th>Correct</th></tr></thead><tbody>
    ${questions.map((question, index) => {
      const correct = rows.filter(row => row.responses[index].choice === question.correct).length;
      return `<tr><td>${index + 1}. ${h(question.prompt)}</td><td>${h(question.standard)}</td>
        <td>${count ? correct + '/' + count + ' (' + Math.round(correct * 100 / count) + '%)' : '—'}</td></tr>`;
    }).join('')}</tbody></table></div></section>`, { theme: '/teacher/theme.css', script: 'dashboard' });
}
