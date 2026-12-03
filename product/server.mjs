import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createAssessments } from './assessment.mjs';
import { banks, formats } from './bank.mjs';
import { importQuestions, maxQuestions, readQuestionDraft, validateQuestions } from './question-sets.mjs';
import {
  assignmentPage, builderPage, classPage, dashboardPage, escapeHtml, loginPage, page, patterns, receiptPage, resultsPage,
} from './views.mjs';

const env = process.env;
const publicOrigin = new URL(env.EOC_ORIGIN || 'http://127.0.0.1:' + (env.PORT || '4170'));
if (!['https:', 'http:'].includes(publicOrigin.protocol) ||
    (publicOrigin.protocol === 'http:' && publicOrigin.hostname !== '127.0.0.1')) {
  throw Error('EOC_ORIGIN must use HTTPS, or HTTP on 127.0.0.1 for a local test.');
}
const db = new DatabaseSync(env.EOC_DB || 'eoc-pilot.sqlite');
const sessionSeconds = 8 * 60 * 60;
const cookieName = publicOrigin.protocol === 'https:' ? '__Host-eoc_session' : 'eoc_session';
const secure = publicOrigin.protocol === 'https:' ? '; Secure' : '';
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS teachers (
    id TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    salt TEXT NOT NULL, password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES teachers(id),
    expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS assistants (
    owner_id TEXT PRIMARY KEY REFERENCES teachers(id),
    assistant_id TEXT UNIQUE NOT NULL REFERENCES teachers(id)
  );
  CREATE TABLE IF NOT EXISTS themes (
    owner_id TEXT PRIMARY KEY REFERENCES teachers(id), settings TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES teachers(id),
    join_token TEXT UNIQUE NOT NULL, name TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS classes_by_teacher ON classes(teacher_id);
  CREATE TABLE IF NOT EXISTS class_game_locks (
    class_id TEXT PRIMARY KEY REFERENCES classes(id)
  );
  CREATE TABLE IF NOT EXISTS class_makeup_links (
    id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id),
    date TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS makeup_by_class ON class_makeup_links(class_id, date);
  CREATE TABLE IF NOT EXISTS class_help (
    id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id),
    token_hash TEXT NOT NULL, nickname TEXT NOT NULL,
    messages TEXT NOT NULL, updated TEXT NOT NULL, UNIQUE(class_id, token_hash)
  );
  CREATE TABLE IF NOT EXISTS assignments (
    id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), title TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('game', 'test', 'worksheet')),
    bank INTEGER NOT NULL CHECK (bank BETWEEN 1 AND 5)
  );
  CREATE INDEX IF NOT EXISTS assignments_by_class ON assignments(class_id);
  CREATE TABLE IF NOT EXISTS review_sessions (
    id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id),
    token_hash TEXT NOT NULL, first_name TEXT NOT NULL, started_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL, finished_at TEXT, UNIQUE(class_id, token_hash)
  );
  CREATE INDEX IF NOT EXISTS review_sessions_by_class ON review_sessions(class_id,last_seen_at);
  CREATE TABLE IF NOT EXISTS review_attempts (
    session_id TEXT NOT NULL REFERENCES review_sessions(id), assignment_id TEXT NOT NULL REFERENCES assignments(id),
    receipt TEXT NOT NULL, question INTEGER NOT NULL, activity TEXT NOT NULL, standard TEXT NOT NULL,
    prompt TEXT NOT NULL, response TEXT NOT NULL, expected TEXT NOT NULL, correct INTEGER NOT NULL, recorded_at TEXT NOT NULL,
    PRIMARY KEY (session_id,assignment_id,receipt,question)
  );
  CREATE TABLE IF NOT EXISTS question_sets (
    id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES teachers(id),
    title TEXT NOT NULL, questions TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS question_sets_by_teacher ON question_sets(teacher_id);
  CREATE TABLE IF NOT EXISTS assignment_questions (
    assignment_id TEXT PRIMARY KEY REFERENCES assignments(id), questions TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS results (
    assignment_id TEXT NOT NULL REFERENCES assignments(id), receipt TEXT NOT NULL,
    nickname TEXT NOT NULL, responses TEXT NOT NULL,
    score INTEGER NOT NULL, total INTEGER NOT NULL, submitted_at TEXT NOT NULL,
    departures INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (assignment_id, receipt)
  );
  CREATE TABLE IF NOT EXISTS focus_classes (
    assignment_id TEXT PRIMARY KEY REFERENCES assignments(id)
  );
  CREATE TABLE IF NOT EXISTS activity (
    assignment_id TEXT NOT NULL REFERENCES assignments(id), receipt TEXT NOT NULL,
    nickname TEXT NOT NULL, answered INTEGER NOT NULL, responses TEXT NOT NULL,
    departures INTEGER NOT NULL, paused INTEGER NOT NULL, seen INTEGER NOT NULL,
    PRIMARY KEY (assignment_id, receipt)
  );
`);

if (['add-teacher', 'ensure-teacher'].includes(process.argv[2])) {
  const [, , command, rawHandle = '', name = ''] = process.argv;
  const handle = rawHandle.trim().toLowerCase();
  const password = env.EOC_TEACHER_PASSWORD || '';
  if (!/^[a-z0-9-]{3,40}$/.test(handle) || !name.trim() || name.length > 60 ||
      password.length < 16 || password.length > 128) {
    throw Error('Use a handle (3–40 letters, digits or hyphens), a display name and an EOC_TEACHER_PASSWORD of 16–128 characters.');
  }
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  const insert = 'INSERT INTO teachers VALUES (?, ?, ?, ?, ?)';
  const statement = command === 'ensure-teacher' ? insert + ' ON CONFLICT(handle) DO NOTHING' : insert;
  db.prepare(statement).run(randomUUID(), handle, name.trim(), salt, hash);
  process.exit(0);
}

const digest = value => createHash('sha256').update(value).digest('hex');
const now = () => Math.floor(Date.now() / 1000);
const idPattern = '[0-9a-f-]{36}';
const classRoute = new RegExp('^/class/([a-f0-9]{48})(?:/(' + idPattern + '))?$');
const teacherClassRoute = new RegExp('^/teacher/classes/(' + idPattern + ')/assignments$');
const teacherAccessRoute = new RegExp('^/teacher/classes/(' + idPattern + ')/(game-lock|makeup)$');
const teacherResultRoute = new RegExp('^/teacher/results/(' + idPattern + ')$');
const teacherBuilderRoute = new RegExp('^/teacher/builder(?:/(' + idPattern + '))?$');
const assessments = createAssessments(db);
const assessmentPage = readFileSync(new URL('./assessment-page.html', import.meta.url), 'utf8');
const assessmentRoute = /^\/class\/([a-f0-9]{48})\/tests$/;
const assets = new Map([
  ['/assessment-reading.js', ['text/javascript', readFileSync(new URL('./public/assessment-reading.js', import.meta.url))]],
  ['/assessment-teacher.js', ['text/javascript', readFileSync(new URL('./public/assessment-teacher.js', import.meta.url))]],
  ['/assessment-student.js', ['text/javascript', readFileSync(new URL('./public/assessment-student.js', import.meta.url))]],
  ['/assessment.css', ['text/css', readFileSync(new URL('./public/assessment.css', import.meta.url))]],
  ['/style.css', ['text/css', readFileSync(new URL('./public/style.css', import.meta.url))]],
  ['/game.js', ['text/javascript', readFileSync(new URL('./public/game.js', import.meta.url))]],
  ['/dashboard.js', ['text/javascript', readFileSync(new URL('./public/dashboard.js', import.meta.url))]],
  ['/focus.js', ['text/javascript', readFileSync(new URL('./public/focus.js', import.meta.url))]],
  ['/builder.js', ['text/javascript', readFileSync(new URL('./public/builder.js', import.meta.url))]],
  ['/teacher-makeup.js', ['text/javascript', readFileSync(new URL('./public/teacher-makeup.js', import.meta.url))]],
  ['/class-help.js', ['text/javascript', readFileSync(new URL('./public/class-help.js', import.meta.url))]],
  ['/class-help.css', ['text/css', readFileSync(new URL('./public/class-help.css', import.meta.url))]],
  ['/game-access.js', ['text/javascript', readFileSync(new URL('./public/game-access.js', import.meta.url))]],
  ['/review-dashboard.js', ['text/javascript', readFileSync(new URL('./public/review-dashboard.js', import.meta.url))]],
  ['/review-dashboard.css', ['text/css', readFileSync(new URL('./public/review-dashboard.css', import.meta.url))]],
  ['/review-session.js', ['text/javascript', readFileSync(new URL('./public/review-session.js', import.meta.url))]],
]);
const loginAttempts = new Map();
const unknownSalt = randomBytes(16).toString('hex');

function themeFor(ownerId) {
  const row = db.prepare('SELECT settings FROM themes WHERE owner_id = ?').get(ownerId);
  return row ? JSON.parse(row.settings) : {};
}

const patternStyles = {
  grid: 'linear-gradient(#23585a22 1px, transparent 1px), linear-gradient(90deg, #23585a22 1px, transparent 1px); background-size:24px 24px',
  dots: 'radial-gradient(#23585a44 1px, transparent 1.5px); background-size:16px 16px',
  diagonal: 'repeating-linear-gradient(40deg, transparent 0 10px, #23585a22 10px 12px)',
  checkerboard: 'conic-gradient(#23585a22 25%, transparent 0 50%, #23585a22 0 75%, transparent 0); background-size:32px 32px',
  waves: 'repeating-radial-gradient(ellipse at 50% 100%, transparent 0 11px, #23585a22 12px 13px); background-size:48px 27px',
  topographic: 'repeating-radial-gradient(ellipse at 25% 30%, transparent 0 11px, #23585a22 12px 13px); background-size:98px 64px',
  stripes: 'repeating-linear-gradient(90deg, transparent 0 9px, #23585a22 9px 11px)',
  hexagon: 'linear-gradient(30deg, transparent 48%, #23585a22 49% 51%, transparent 52%), linear-gradient(-30deg, transparent 48%, #23585a22 49% 51%, transparent 52%), linear-gradient(90deg, transparent 48%, #23585a22 49% 51%, transparent 52%); background-size:31px 18px',
};

function paintTheme(res, ownerId) {
  const settings = themeFor(ownerId);
  if (!settings.accent) return respond(res, 200, '', 'text/css');
  function contrast(color) {
    const rgb = color.match(/[a-f0-9]{2}/gi).map(value => parseInt(value, 16) / 255);
    const linear = rgb.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2] > .179 ? '#000' : '#fff';
  }
  const font = settings.fontFile ? 'PilotCustom' : '"' + settings.font + '"';
  const fontSource = settings.fontFile ?
    '@font-face{font-family:PilotCustom;src:url(data:font/woff2;base64,' + settings.fontFile + ') format("woff2");font-display:swap}' : '';
  const banner = settings.image ? 'url(data:image/' + settings.imageType + ';base64,' + settings.image + ')' : 'none';
  const pattern = patternStyles[settings.pattern] || 'none';
  return respond(res, 200, fontSource +
    ':root{--accent:' + settings.accent + ';--background:' + settings.background + ';--on-accent:' + contrast(settings.accent) +
    ';--on-background:' + contrast(settings.background) +
    ';--banner:' + banner + ';font-family:' + font + ',system-ui,sans-serif;font-size:' + settings.zoom + '%}' +
    'body{background-image:' + pattern + '}', 'text/css');
}

function settingsFrom(values, before) {
  const accent = values.get('accent');
  const background = values.get('background');
  const pattern = values.get('pattern');
  const font = values.get('font')?.trim() || 'system-ui';
  const zoom = Number(values.get('zoom'));
  if (![accent, background].every(color => /^#[a-f0-9]{6}$/i.test(color || '')) ||
      !patterns.includes(pattern) || !/^[\p{L}\p{M}\p{N} ._-]{1,80}$/u.test(font) ||
      ![80,90,100,110,125,150].includes(zoom)) return null;
  const image = values.get('image');
  const fontFile = values.get('fontFile');
  const validBase64 = input => input.length <= 1_000_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(input);
  let imageType = before.imageType;
  if (image) {
    if (!validBase64(image)) return null;
    const bytes = Buffer.from(image, 'base64');
    if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') imageType = 'png';
    else if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') imageType = 'jpeg';
    else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') imageType = 'webp';
    else return null;
  }
  if (fontFile && (!validBase64(fontFile) || Buffer.from(fontFile, 'base64').toString('ascii', 0, 4) !== 'wOF2')) return null;
  return {
    accent, background, pattern, font, zoom, imageType,
    image: image || (values.has('removeImage') ? '' : before.image || ''),
    fontFile: fontFile || (values.has('removeFont') ? '' : before.fontFile || ''),
  };
}

function respond(res, status, body, type = 'text/html') {
  res.writeHead(status, {
    'Content-Type': type + '; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src data:; font-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(body);
}

function redirect(res, url, token) {
  const headers = { Location: url, 'Cache-Control': 'no-store' };
  if (token !== undefined) {
    headers['Set-Cookie'] = cookieName + '=' + token + '; Max-Age=' +
      (token ? sessionSeconds : 0) + '; Path=/; HttpOnly; SameSite=Strict' + secure;
  }
  res.writeHead(303, headers).end();
}

function sessionToken(req) {
  const cookie = (req.headers.cookie || '').split(';').map(value => value.trim())
    .find(value => value.startsWith(cookieName + '='));
  const token = cookie?.slice(cookieName.length + 1) || '';
  return /^[a-f0-9]{64}$/.test(token) ? token : '';
}

function signedInTeacher(req) {
  const token = sessionToken(req);
  if (!token) return null;
  return db.prepare(`
    SELECT teachers.id, teachers.name, assistants.owner_id FROM sessions
    JOIN teachers ON teachers.id = sessions.teacher_id
    LEFT JOIN assistants ON assistants.assistant_id = teachers.id
    WHERE token_hash = ? AND expires > ?
  `).get(digest(token), now());
}

async function form(req, limit = 96_000) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    throw Object.assign(Error('Use the form on this page.'), { status: 415 });
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) throw Object.assign(Error('The submission is too large.'), { status: 413 });
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString());
}

function login(req, res, values) {
  const handle = (values.get('handle') || '').trim().toLowerCase().slice(0, 40);
  const password = values.get('password') || '';
  const time = now();
  for (const [address, attempt] of loginAttempts) {
    if (attempt.until <= time) loginAttempts.delete(address);
  }
  // Use the connection address locally. Set EOC_TRUST_PROXY=1 only behind an
  // ingress that appends the actual client IP and blocks direct connections.
  const address = (env.EOC_TRUST_PROXY === '1' &&
    req.headers['x-forwarded-for']?.split(',').at(-1)?.trim()) || req.socket.remoteAddress;
  const attempt = loginAttempts.get(address) || { count: 0, until: time + 300 };
  if (attempt.count >= 20) return respond(res, 429, loginPage('Try again in a few minutes.'));
  const teacher = db.prepare('SELECT * FROM teachers WHERE handle = ?').get(handle);
  const hash = scryptSync(password.slice(0, 128), teacher?.salt || unknownSalt, 64);
  if (!teacher || password.length > 128 || !timingSafeEqual(hash, Buffer.from(teacher.password_hash, 'hex'))) {
    attempt.count++;
    loginAttempts.set(address, attempt);
    return respond(res, 401, loginPage('Check your username and password.'));
  }
  loginAttempts.delete(address);
  db.prepare('DELETE FROM sessions WHERE expires <= ? OR token_hash = ?').run(time, digest(sessionToken(req)));
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), teacher.id, time + sessionSeconds);
  return redirect(res, '/teacher', token);
}

function privateDashboard(res, teacher, error = '', status = 200) {
  const ownerId = teacher.owner_id || teacher.id;
  const classes = db.prepare('SELECT * FROM classes WHERE teacher_id = ? ORDER BY rowid DESC').all(ownerId)
    .map(classroom => ({ ...classroom, locked: gamesLocked(classroom.id), makeup: makeupLinks(classroom.id) }));
  const assignments = db.prepare(`
    SELECT assignments.*, COUNT(results.receipt) AS submissions,
      ROUND(AVG(100.0 * results.score / results.total)) AS average
    FROM assignments JOIN classes ON classes.id = assignments.class_id
    LEFT JOIN results ON results.assignment_id = assignments.id
    WHERE classes.teacher_id = ? GROUP BY assignments.id ORDER BY assignments.rowid DESC
  `).all(ownerId);
  const assistant = db.prepare(`
    SELECT handle FROM assistants JOIN teachers ON teachers.id = assistant_id WHERE owner_id = ?
  `).get(ownerId);
  respond(res, status, dashboardPage({ ...teacher, assistant: Boolean(teacher.owner_id),
    assistantHandle: assistant?.handle, theme: themeFor(ownerId) }, classes, assignments,
    teacher.owner_id ? [] : listQuestionSets(ownerId), publicOrigin.origin, error));
}

function gamesLocked(classId) {
  return Boolean(db.prepare('SELECT 1 FROM class_game_locks WHERE class_id = ?').get(classId));
}

const reviewInactivity=12*60*1000;
const reviewTokenPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const reviewNamePattern=/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '’-]{0,39}$/u;
function reviewSession(classId, token, name) {
  if(!reviewTokenPattern.test(token||'')||!reviewNamePattern.test(name||'')) return null;
  const time=new Date().toISOString(),key=digest(token);
  db.prepare(`
    INSERT INTO review_sessions (id,class_id,token_hash,first_name,started_at,last_seen_at)
    VALUES (?,?,?,?,?,?) ON CONFLICT(class_id,token_hash) DO NOTHING
  `).run(randomUUID(),classId,key,name,time,time);
  return db.prepare('SELECT * FROM review_sessions WHERE class_id=? AND token_hash=?').get(classId,key);
}
function reviewClosed(session) {
  return session.finished_at || Date.now()-Date.parse(session.last_seen_at)>=reviewInactivity;
}
function updateReview(session, finish=false) {
  const time=new Date().toISOString();
  db.prepare('UPDATE review_sessions SET last_seen_at=?,finished_at=? WHERE id=? AND finished_at IS NULL')
    .run(time,finish?time:null,session.id);
}
function saveReviewAnswer(session,assignment,receipt,index,choice,question) {
  db.prepare(`
    INSERT INTO review_attempts VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(session_id,assignment_id,receipt,question) DO UPDATE SET
      response=excluded.response,correct=excluded.correct,recorded_at=excluded.recorded_at
    WHERE review_attempts.response<>excluded.response
  `).run(session.id,assignment.id,receipt,index,assignment.title,question.standard||'',question.prompt,
    question.choices[choice],question.choices[question.correct],Number(choice===question.correct),new Date().toISOString());
}
function review(res,req,values) {
  const send=(status,payload)=>respond(res,status,JSON.stringify(payload),'application/json');
  const action=values.get('action');
  if(action==='teacher_sessions') {
    const teacher=signedInTeacher(req);
    if(!teacher)return send(401,{error:'Teacher sign-in required.'});
    const classroom=db.prepare('SELECT id FROM classes WHERE id=? AND teacher_id=?')
      .get(values.get('classId')||'',teacher.owner_id||teacher.id);
    if(!classroom)return send(404,{error:'Choose a class you can access.'});
    const rows=db.prepare(`
      SELECT id,first_name,started_at,last_seen_at,finished_at FROM review_sessions
      WHERE class_id=? AND last_seen_at>=? ORDER BY last_seen_at DESC LIMIT 100
    `).all(classroom.id,new Date(Date.now()-36*3600000).toISOString());
    const activity=db.prepare(`
      SELECT activity,standard,prompt,response,expected,correct,recorded_at FROM review_attempts
      WHERE session_id=? ORDER BY recorded_at, question
    `);
    return send(200,{sessions:rows.map(row=>({...row,status:row.finished_at?'Finished':reviewClosed(row)?'Ended after inactivity':'Active',
      events:activity.all(row.id).map(event=>({...event,correct:Boolean(event.correct)}))}))});
  }
  if(!['review_ping','review_event','review_finish'].includes(action))return send(400,{error:'Unknown review action.'});
  const classroom=db.prepare('SELECT id FROM classes WHERE join_token=?').get(values.get('classToken')||'');
  if(!classroom)return send(404,{error:'Open review from your class link.'});
  const session=reviewSession(classroom.id,values.get('token'),values.get('name')?.trim());
  if(!session)return send(400,{error:'Start a review session first.'});
  if(reviewClosed(session))return send(200,{closed:true});
  if(action==='review_event'){
    if(gamesLocked(classroom.id))return send(423,{error:'Games are locked for this class.'});
    const assignment=db.prepare("SELECT * FROM assignments WHERE id=? AND class_id=? AND format='game'")
      .get(values.get('assignment')||'',classroom.id);
    const receipt=values.get('receipt'), index=Number(values.get('index')), choice=Number(values.get('choice'));
    const question=assignment&&assignmentQuestions(assignment)[index];
    if(!question||!reviewTokenPattern.test(receipt||'')||!/^[0-9]$/.test(values.get('choice')||'')||
      !/^[0-9]{1,2}$/.test(values.get('index')||'')||choice>=question.choices.length){
      return send(400,{error:'Enter a valid game answer.'});
    }
    if(db.prepare('SELECT 1 FROM results WHERE assignment_id=? AND receipt=?').get(assignment.id,receipt)){
      return send(200,{ok:true});
    }
    saveReviewAnswer(session,assignment,receipt,index,choice,question);
  }
  updateReview(session,action==='review_finish');
  return send(200,{ok:true});
}
function makeupLinks(classId) {
  return db.prepare('SELECT date, title, url FROM class_makeup_links WHERE class_id = ? ORDER BY date DESC, rowid DESC').all(classId);
}

function help(res, req, values) {
  const send = (status, payload) => respond(res, status, JSON.stringify(payload), 'application/json');
  const action = values.get('action');
  const teacherAction = ['teacher_help_list','teacher_help_thread','teacher_help_send'].includes(action);
  if (!teacherAction && !['help_thread','help_send'].includes(action)) return send(400,{error:'Unknown conversation action.'});
  const teacher = teacherAction ? signedInTeacher(req) : null;
  if (teacherAction && (!teacher || teacher.owner_id)) return send(401,{error:'Teacher sign-in required.'});
  if (action === 'teacher_help_list') {
    const rows=db.prepare(`
      SELECT class_help.*, classes.name AS class_name FROM class_help JOIN classes ON classes.id=class_help.class_id
      WHERE classes.teacher_id=? ORDER BY updated DESC LIMIT 60
    `).all(teacher.id);
    return send(200,{threads:rows.map(row=>{
      const recent=JSON.parse(row.messages).findLast(message=>message.kind==='student');
      return {id:row.id,className:row.class_name,nickname:row.nickname,lastStudentAt:recent?.at,preview:recent?.text};
    })});
  }
  let classId, tokenHash, row;
  if (teacherAction) {
    row=db.prepare(`
      SELECT class_help.* FROM class_help JOIN classes ON classes.id=class_help.class_id
      WHERE class_help.id=? AND classes.teacher_id=?
    `).get(values.get('threadId') || '',teacher.id);
    if (!row) return send(404,{error:'Conversation not found.'});
  } else {
    const classroom=db.prepare('SELECT id FROM classes WHERE join_token=?').get(values.get('classToken') || '');
    const token=values.get('chatToken') || '';
    if (!classroom || !new RegExp('^'+idPattern+'$').test(token)) return send(400,{error:'Open a conversation from the class page.'});
    classId=classroom.id;
    tokenHash=digest(token);
    row=db.prepare('SELECT * FROM class_help WHERE class_id=? AND token_hash=?').get(classId,tokenHash);
  }
  const messages=row?JSON.parse(row.messages):[];
  if (!['teacher_help_send','help_send'].includes(action)) return send(200,{messages});
  const text=values.get('message')?.trim();
  if (!text || text.length>600) return send(422,{error:'Enter a message up to 600 characters.'});
  const kind=teacherAction?'teacher':'student';
  const latest=messages.findLast(message=>message.kind===kind);
  if (latest && Date.now()-Date.parse(latest.at)<1800) return send(429,{error:'Wait a moment before sending another message.'});
  const at=new Date().toISOString();
  const updated=[...messages,{text,kind,at}].slice(-80);
  if (row) db.prepare('UPDATE class_help SET messages=?,updated=? WHERE id=?').run(JSON.stringify(updated),at,row.id);
  else db.prepare('INSERT INTO class_help VALUES (?,?,?,?,?,?)').run(randomUUID(),classId,tokenHash,
    values.get('nickname')?.trim().slice(0,36)||'Student',JSON.stringify(updated),at);
  return send(200,{messages:updated});
}

function listQuestionSets(teacherId) {
  return db.prepare(`
    SELECT id, title, json_array_length(questions) AS count FROM question_sets
    WHERE teacher_id = ? ORDER BY title COLLATE NOCASE, id
  `).all(teacherId);
}

async function questionBuilder(req, res, teacher, setId, saved) {
  const existing = setId ? db.prepare('SELECT * FROM question_sets WHERE id = ? AND teacher_id = ?')
    .get(setId, teacher.id) : null;
  if (setId && !existing) return missing(res);
  const sets = listQuestionSets(teacher.id);
  if (req.method === 'GET') {
    const draft = existing ? JSON.parse(existing.questions).map(question =>
      ({ ...question, correct: 'ABCD'[question.correct] })) : [];
    return respond(res, 200, builderPage(sets, setId, existing?.title || '', draft, { saved }));
  }

  const values = await form(req, 650_000);
  const title = values.get('title')?.trim() || '';
  const draft = readQuestionDraft(values);
  const importing = values.get('action') === 'import';
  const csv = importing ? values.get('csv') || '' : '';
  let questions;
  try {
    if (importing) {
      const current = draft.filter(row => row.prompt || row.standard || row.correct || row.choices.some(Boolean));
      const imported = importQuestions(csv);
      if (current.length + imported.length > maxQuestions) throw Error('A set can hold up to ' + maxQuestions + ' questions.');
      return respond(res, 200, builderPage(sets, setId, title, [...current, ...imported],
        { notice: imported.length + ' questions added. Save the set when you’re ready.' }));
    }
    if (!title || title.length > 90) throw Error('Enter a set title of up to 90 characters.');
    questions = validateQuestions(draft);
  } catch (error) {
    return respond(res, 422, builderPage(sets, setId, title, draft.slice(0, maxQuestions), { error: error.message, csv }));
  }
  const id = setId || randomUUID();
  if (existing) {
    db.prepare('UPDATE question_sets SET title = ?, questions = ? WHERE id = ? AND teacher_id = ?')
      .run(title, JSON.stringify(questions), id, teacher.id);
  } else {
    db.prepare('INSERT INTO question_sets VALUES (?, ?, ?, ?)').run(id, teacher.id, title, JSON.stringify(questions));
  }
  return redirect(res, '/teacher/builder/' + id + '?saved=1');
}

function assignmentQuestions(assignment) {
  const snapshot = db.prepare('SELECT questions FROM assignment_questions WHERE assignment_id = ?').get(assignment.id);
  return snapshot ? JSON.parse(snapshot.questions) : banks[assignment.bank];
}

function ownedAssignment(teacher, assignmentId) {
  return db.prepare(`
    SELECT assignments.*, classes.name AS class_name FROM assignments
    JOIN classes ON classes.id = assignments.class_id
    WHERE assignments.id = ? AND classes.teacher_id = ?
  `).get(assignmentId, teacher.owner_id || teacher.id);
}

function classPaused(assignmentId) {
  return Boolean(db.prepare('SELECT 1 FROM focus_classes WHERE assignment_id = ?').get(assignmentId));
}

function ownedResults(res, teacher, assignmentId, csv) {
  const assignment = ownedAssignment(teacher, assignmentId);
  if (!assignment) return missing(res);
  const results = db.prepare(`
    SELECT nickname, responses, score, total, submitted_at, departures FROM results
    WHERE assignment_id = ? ORDER BY submitted_at DESC
  `).all(assignment.id);
  if (csv) {
    const cell = value => {
      const text = String(value);
      return '"' + (/^[=+\-@\t\r]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
    };
    res.setHeader('Content-Disposition', 'attachment; filename="eoc-results.csv"');
    return respond(res, 200, ['Nickname,Correct,Total,Submitted UTC,Departures', ...results.map(row =>
      [row.nickname, row.score, row.total, row.submitted_at, row.departures].map(cell).join(','))].join('\r\n'), 'text/csv');
  }
  const active = db.prepare('SELECT * FROM activity WHERE assignment_id = ? AND (seen > ? OR paused = 1) ORDER BY seen DESC')
    .all(assignment.id, now() - 180);
  return respond(res, 200, resultsPage(assignment, assignmentQuestions(assignment), results, active,
    classPaused(assignment.id), !teacher.owner_id));
}

function missing(res) {
  return respond(res, 404, page('Page unavailable', '<p>Check the link and try again.</p>'));
}

async function handle(req, res) {
  const { pathname, searchParams } = new URL(req.url, publicOrigin);
  const method = req.method;
  if (method === 'GET' && assets.has(pathname)) {
    const [type, bytes] = assets.get(pathname);
    return respond(res, 200, bytes, type);
  }
  if (!['GET', 'POST'].includes(method)) return respond(res, 405, page('Method unavailable', ''));
  if (method === 'POST' && req.headers.origin !== publicOrigin.origin) {
    return respond(res, 403, page('Request blocked', '<p>Open the form from your class or dashboard link.</p>'));
  }
  if (method === 'GET' && pathname === '/') return redirect(res, '/teacher');
  if (method === 'GET' && pathname === '/health') return respond(res, 200, 'ok', 'text/plain');
  if (method === 'POST' && pathname === '/login') return login(req, res, await form(req));
  if (method === 'POST' && pathname === '/api/help') return help(res,req,await form(req,10_000));
  if (method === 'POST' && pathname === '/api/tests') {
    const chunks=[];let length=0;
    for await(const chunk of req){
      length+=chunk.length;if(length>10000)return respond(res,413,'{"error":"Request too large."}','application/json');
      chunks.push(chunk);
    }
    let input;
    try{input=JSON.parse(Buffer.concat(chunks).toString());}
    catch{return respond(res,400,'{"error":"Invalid request."}','application/json');}
    const result=assessments(input,signedInTeacher(req));
    return respond(res,result.status,JSON.stringify(result.data),'application/json');
  }
  const testClass=pathname.match(assessmentRoute);
  if(method==='GET'&&testClass){
    const row=db.prepare('SELECT 1 FROM classes WHERE join_token=?').get(testClass[1]);
    return row?respond(res,200,assessmentPage.replaceAll('{{CLASS_TOKEN}}',testClass[1])):missing(res);
  }
  if (method === 'POST' && pathname === '/api/review') return review(res,req,await form(req,10_000));

  if (pathname === '/teacher' || pathname.startsWith('/teacher/')) {
    const teacher = signedInTeacher(req);
    if (method === 'GET' && pathname === '/teacher/theme.css') {
      return teacher ? paintTheme(res, teacher.owner_id || teacher.id) : missing(res);
    }
    if (!teacher) return respond(res, method === 'GET' ? 200 : 401, loginPage());
    if (method === 'GET' && pathname === '/teacher') return privateDashboard(res, teacher);
    if (method === 'POST' && pathname === '/teacher/logout') {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(sessionToken(req)));
      return redirect(res, '/teacher', '');
    }
    if (method === 'POST' && teacher.owner_id) return missing(res);
    const accessMatch = pathname.match(teacherAccessRoute);
    if (method === 'POST' && accessMatch) {
      const classroom=db.prepare('SELECT id FROM classes WHERE id=? AND teacher_id=?').get(accessMatch[1],teacher.id);
      if (!classroom) return missing(res);
      const values=await form(req);
      if (accessMatch[2]==='game-lock') {
        if (values.get('locked')==='1') db.prepare('INSERT OR IGNORE INTO class_game_locks VALUES (?)').run(classroom.id);
        else if (values.get('locked')==='0') db.prepare('DELETE FROM class_game_locks WHERE class_id=?').run(classroom.id);
      } else {
        const title=values.get('title')?.trim(),date=values.get('date')||'';
        let url;
        try { url=new URL(values.get('url')); } catch {}
        const time=new Date(date+'T00:00:00Z');
        if (!title||title.length>90||!/^\d{4}-\d{2}-\d{2}$/.test(date)||
            !Number.isFinite(time.valueOf())||time.toISOString().slice(0,10)!==date||
            url?.protocol!=='https:'||url.username||url.password||url.href.length>500) {
          return privateDashboard(res,teacher,'Enter a title, date and HTTPS link for the make-up work.',422);
        }
        db.prepare('INSERT INTO class_makeup_links VALUES (?,?,?,?,?)').run(randomUUID(),classroom.id,date,title,url.href);
      }
      return redirect(res,'/teacher');
    }
    const builderMatch = pathname.match(teacherBuilderRoute);
    if (builderMatch) {
      if (teacher.owner_id) return missing(res);
      return questionBuilder(req, res, teacher, builderMatch[1], searchParams.get('saved') === '1');
    }
    if (method === 'POST' && pathname === '/teacher/theme') {
      const settings = settingsFrom(await form(req, 3_000_000), themeFor(teacher.id));
      if (!settings) return privateDashboard(res, teacher, 'Check the colors, font name and uploaded file formats.', 422);
      db.prepare('INSERT INTO themes VALUES (?, ?) ON CONFLICT(owner_id) DO UPDATE SET settings = excluded.settings')
        .run(teacher.id, JSON.stringify(settings));
      return redirect(res, '/teacher');
    }
    if (method === 'POST' && pathname === '/teacher/assistant') {
      const values = await form(req);
      const handle = values.get('handle')?.trim().toLowerCase() || '';
      const name = values.get('name')?.trim();
      const password = values.get('password') || '';
      if (!/^[a-z0-9-]{3,40}$/.test(handle) || !name || name.length > 60 || password.length < 16 || password.length > 128) {
        return privateDashboard(res, teacher, 'Check the assistant username, name and password length.', 422);
      }
      if (db.prepare('SELECT 1 FROM teachers WHERE handle = ?').get(handle) ||
          db.prepare('SELECT 1 FROM assistants WHERE owner_id = ?').get(teacher.id)) {
        return privateDashboard(res, teacher, 'That username is in use or this teacher already has an assistant.', 409);
      }
      const id = randomUUID();
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(password, salt, 64).toString('hex');
      db.exec('BEGIN');
      try {
        db.prepare('INSERT INTO teachers VALUES (?, ?, ?, ?, ?)').run(id, handle, name, salt, hash);
        db.prepare('INSERT INTO assistants VALUES (?, ?)').run(teacher.id, id);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return redirect(res, '/teacher');
    }
    if (method === 'POST' && pathname === '/teacher/assistant/revoke') {
      const assistant = db.prepare('SELECT assistant_id FROM assistants WHERE owner_id = ?').get(teacher.id);
      if (assistant) {
        db.exec('BEGIN');
        try {
          db.prepare('DELETE FROM sessions WHERE teacher_id = ?').run(assistant.assistant_id);
          db.prepare('DELETE FROM assistants WHERE owner_id = ?').run(teacher.id);
          db.prepare('DELETE FROM teachers WHERE id = ?').run(assistant.assistant_id);
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
      return redirect(res, '/teacher');
    }
    if (method === 'POST' && pathname === '/teacher/classes') {
      const name = (await form(req)).get('name')?.trim();
      if (!name || name.length > 70) return privateDashboard(res, teacher, 'Enter a class name of up to 70 characters.', 422);
      db.prepare('INSERT INTO classes VALUES (?, ?, ?, ?)').run(randomUUID(), teacher.id, randomBytes(24).toString('hex'), name);
      return redirect(res, '/teacher');
    }
    const assignmentMatch = pathname.match(teacherClassRoute);
    if (method === 'POST' && assignmentMatch) {
      const owned = db.prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?').get(assignmentMatch[1], teacher.id);
      if (!owned) return missing(res);
      const values = await form(req);
      const title = values.get('title')?.trim();
      const format = values.get('format');
      const source = values.get('bank') || '';
      const builtIn = Object.hasOwn(banks, source);
      const custom = !builtIn && db.prepare('SELECT questions FROM question_sets WHERE id = ? AND teacher_id = ?')
        .get(source, teacher.id);
      if (!title || title.length > 90 || !Object.hasOwn(formats, format) || (!builtIn && !custom)) {
        return privateDashboard(res, teacher, 'Choose an activity type and question set, then enter a title.', 422);
      }
      const id = randomUUID();
      const questions = builtIn ? JSON.stringify(banks[source]) : custom.questions;
      db.exec('BEGIN');
      try {
        // The original schema requires a built-in bank number. New assignments
        // always use the saved snapshot, including those based on built-in banks.
        db.prepare('INSERT INTO assignments VALUES (?, ?, ?, ?, ?)').run(id, owned.id, title, format, builtIn ? Number(source) : 1);
        db.prepare('INSERT INTO assignment_questions VALUES (?, ?)').run(id, questions);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return redirect(res, '/teacher');
    }
    const resultMatch = pathname.match(teacherResultRoute);
    if (method === 'GET' && resultMatch) return ownedResults(res, teacher, resultMatch[1], searchParams.get('export') === 'csv');
    if (method === 'POST' && resultMatch) {
      const assignment = ownedAssignment(teacher, resultMatch[1]);
      if (!assignment || assignment.format !== 'test') return missing(res);
      const values = await form(req);
      const action = values.get('action');
      if (action === 'pause') {
        db.prepare('INSERT OR IGNORE INTO focus_classes VALUES (?)').run(assignment.id);
      } else if (action === 'resume') {
        db.prepare('DELETE FROM focus_classes WHERE assignment_id = ?').run(assignment.id);
      } else if (action === 'unlock' || action === 'freeze') {
        db.prepare('UPDATE activity SET paused = ? WHERE assignment_id = ? AND receipt = ?')
          .run(action === 'freeze' ? 1 : 0, assignment.id, values.get('receipt') || '');
      } else return missing(res);
      return redirect(res, pathname);
    }
    return missing(res);
  }

  const customTheme = pathname.match(/^\/class\/([a-f0-9]{48})\/theme\.css$/);
  if (method === 'GET' && customTheme) {
    const owner = db.prepare('SELECT teacher_id FROM classes WHERE join_token = ?').get(customTheme[1]);
    return owner ? paintTheme(res, owner.teacher_id) : missing(res);
  }
  const classMatch = pathname.match(classRoute);
  if (!classMatch) return missing(res);
  const classroom = db.prepare('SELECT id, name, join_token FROM classes WHERE join_token = ?').get(classMatch[1]);
  if (!classroom) return missing(res);
  const locked=gamesLocked(classroom.id);
  if (method === 'GET' && !classMatch[2]) {
    if (searchParams.has('gameAccess')) return respond(res,200,JSON.stringify({locked}),'application/json');
    const assignments = db.prepare('SELECT id, title, format FROM assignments WHERE class_id = ? ORDER BY rowid DESC').all(classroom.id);
    return respond(res, 200, classPage({ ...classroom, locked, makeup:makeupLinks(classroom.id) },
      locked ? assignments.filter(item=>item.format!=='game') : assignments));
  }
  const assignment = db.prepare('SELECT * FROM assignments WHERE id = ? AND class_id = ?').get(classMatch[2] || '', classroom.id);
  if (!assignment) return missing(res);
  if (assignment.format==='game' && locked) return respond(res,423,page('Games are locked',
    '<p>Your teacher will unlock games when it’s time to play.</p><a href="/class/'+classroom.join_token+'">Back to class work</a>',
    { help:'student' }));
  const questions = assignmentQuestions(assignment);
  if (method === 'GET') return respond(res, 200, assignmentPage(classroom, assignment, questions, randomUUID()));

  const values = await form(req, 200_000);
  const nickname = values.get('nickname')?.trim().normalize('NFC');
  const receipt = values.get('receipt') || '';
  const responses = questions.map((question, index) => {
    const choice = values.get('answer-' + index);
    return { choice: /^[0-9]$/.test(choice || '') ? Number(choice) : -1,
      work: assignment.format === 'worksheet' ? (values.get('work-' + index) || '').trim() : '' };
  });
  const validIdentity = nickname && /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '’-]{0,39}$/u.test(nickname) &&
    new RegExp('^' + idPattern + '$').test(receipt);
  if (searchParams.has('activity')) {
    if (assignment.format !== 'test' || !validIdentity) return respond(res, 422, '{"error":"Check nickname"}', 'application/json');
    const submitted = db.prepare('SELECT 1 FROM results WHERE assignment_id = ? AND receipt = ?').get(assignment.id, receipt);
    if (submitted) return respond(res, 200, '{"paused":false}', 'application/json');
    const departed = values.get('departed') === '1' ? 1 : 0;
    const draft = responses.map(({ choice }, index) => choice >= 0 && choice < questions[index].choices.length ? choice : null);
    db.prepare(`
      INSERT INTO activity VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(assignment_id, receipt) DO UPDATE SET
        nickname = excluded.nickname, answered = excluded.answered, responses = excluded.responses,
        departures = activity.departures + excluded.departures,
        paused = MAX(activity.paused, excluded.paused), seen = excluded.seen
    `).run(assignment.id, receipt, nickname, draft.filter(choice => choice !== null).length,
      JSON.stringify(draft), departed, departed, now());
    const active = db.prepare('SELECT paused FROM activity WHERE assignment_id = ? AND receipt = ?').get(assignment.id, receipt);
    return respond(res, 200, JSON.stringify({ paused: classPaused(assignment.id) || Boolean(active.paused) }), 'application/json');
  }
  if (!validIdentity || responses.some(({ choice, work }, index) => choice < 0 || choice >= questions[index].choices.length || work.length > 400)) {
    return respond(res, 422, assignmentPage(classroom, assignment, questions, randomUUID(),
      'Use a fictional nickname and answer every question. Keep written work within 400 characters per question.', values));
  }
  const active = db.prepare('SELECT paused, departures FROM activity WHERE assignment_id = ? AND receipt = ?').get(assignment.id, receipt);
  if (assignment.format === 'test' && (active?.paused || classPaused(assignment.id))) {
    return respond(res, 409, assignmentPage(classroom, assignment, questions, receipt, 'Review Focus is paused. Wait for your teacher to resume.', values));
  }
  const score = responses.filter(({ choice }, index) => choice === questions[index].correct).length;
  db.prepare(`
    INSERT INTO results VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(assignment_id, receipt) DO NOTHING
  `).run(assignment.id, receipt, nickname, JSON.stringify(responses), score, questions.length,
    new Date().toISOString(), active?.departures || 0);
  const saved = db.prepare('SELECT score, total, responses FROM results WHERE assignment_id = ? AND receipt = ?').get(assignment.id, receipt);
  const session=reviewSession(classroom.id,values.get('reviewToken'),nickname);
  if(session&&!reviewClosed(session)){
    JSON.parse(saved.responses).forEach(({choice},index)=>saveReviewAnswer(session,assignment,receipt,index,choice,questions[index]));
    updateReview(session);
  }
  db.prepare('DELETE FROM activity WHERE assignment_id = ? AND receipt = ?').run(assignment.id, receipt);
  return respond(res, 200, receiptPage(classroom, assignment, saved));
}

createServer((req, res) => {
  handle(req, res).catch(error => {
    if (!error.status) console.error(error);
    if (!res.headersSent && !res.destroyed) {
      respond(res, error.status || 500, page('Request unavailable',
        '<p>' + escapeHtml(error.status ? error.message : 'Try again in a moment.') + '</p>'));
    }
  });
}).listen(Number(env.PORT || 4170), env.HOST || '127.0.0.1', () => {
  console.log('Level Up Lab pilot at ' + publicOrigin.origin);
});
