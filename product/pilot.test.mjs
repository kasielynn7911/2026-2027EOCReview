import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { banks } from './bank.mjs';

test('fictional classes isolate results, reusable sets, assistant access, appearance and Review Focus', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'eoc-pilot-'));
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const script = fileURLToPath(new URL('./server.mjs', import.meta.url));
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', EOC_ORIGIN: origin, EOC_DB: join(folder, 'pilot.sqlite') };
  const firstPassword = 'Fictional-coach-cedar-98';
  const secondPassword = 'Fictional-coach-maple-23';
  const assistantPassword = 'Fictional-assistant-willow-73';
  let server;

  async function start() {
    server = spawn(process.execPath, [script], { env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 50; attempt++) {
      const response = await fetch(origin + '/health').catch(() => null);
      if (response?.ok) return;
      await setTimeout(30);
    }
    throw Error('Pilot server did not start');
  }
  async function stop() {
    if (server && server.exitCode === null && server.signalCode === null) {
      const end = once(server, 'exit');
      server.kill();
      await end;
    }
  }
  function get(path, cookie = '') {
    return fetch(origin + path, { headers: { Cookie: cookie }, redirect: 'manual' });
  }
  function post(path, values, cookie = '', requestOrigin = origin) {
    return fetch(origin + path, { method: 'POST', redirect: 'manual',
      headers: { Origin: requestOrigin, Cookie: cookie }, body: new URLSearchParams(values) });
  }
  async function signIn(handle, password) {
    const response = await post('/login', { handle, password });
    assert.equal(response.status, 303);
    return response.headers.get('set-cookie').split(';')[0];
  }
  async function makeClass(cookie, name) {
    assert.equal((await post('/teacher/classes', { name }, cookie)).status, 303);
    const html = await (await get('/teacher', cookie)).text();
    return { id: html.match(/data-class="([^"]+)"/)[1], link: html.match(/href="(\/class\/[0-9a-f]+)"/)[1] };
  }
  async function makeAssignment(cookie, classroom, title, format, bank = '5') {
    assert.equal((await post('/teacher/classes/' + classroom.id + '/assignments', { title, format, bank }, cookie)).status, 303);
    const html = await (await get(classroom.link)).text();
    const path = html.match(/href="(\/class\/[a-f0-9]+\/[a-f0-9-]+)"/)[1];
    return { path, result: '/teacher/results/' + path.split('/').at(-1) };
  }
  async function responseForm(path, nickname, correct) {
    const html = await (await get(path)).text();
    const receipt = html.match(/name="receipt" value="([^"]+)"/)[1];
    return { receipt, nickname, ...Object.fromEntries(banks[5].map((item, index) =>
      ['answer-' + index, correct ? item.correct : (item.correct + 1) % item.choices.length])) };
  }

  try {
    for (const [handle, name, password] of [['cedar', 'Coach Cedar', firstPassword], ['maple', 'Coach Maple', secondPassword]]) {
      const result = spawnSync(process.execPath, [script, 'add-teacher', handle, name], {
        env: { ...env, EOC_TEACHER_PASSWORD: password }, encoding: 'utf8',
      });
      assert.equal(result.status, 0, result.stderr);
    }
    await start();
    const cedar = await signIn('cedar', firstPassword);
    const maple = await signIn('maple', secondPassword);
    const first = await makeClass(cedar, 'Cedar Algebra');
    const second = await makeClass(maple, 'Maple Algebra');
    assert.notEqual(first.link, second.link);
    assert.doesNotMatch(await (await get('/teacher', cedar)).text(), /Maple Algebra/);
    assert.doesNotMatch(await (await get('/teacher', maple)).text(), /Cedar Algebra/);
    const game = await makeAssignment(cedar, first, 'Free Throw Review', 'game');
    const worksheet = await makeAssignment(cedar, first, 'Show Your Work', 'worksheet');
    const quiz = await makeAssignment(maple, second, 'Function Test', 'test');
    const lockPath = '/teacher/classes/' + first.id + '/game-lock';
    assert.equal((await post(lockPath, {locked:'1'}, maple)).status, 404);
    assert.equal((await post(lockPath, {locked:'1'}, cedar)).status, 303);
    assert.equal((await get(game.path)).status, 423);
    assert.equal((await get(worksheet.path)).status, 200);
    assert.doesNotMatch(await (await get(first.link)).text(), /Free Throw Review/);
    assert.equal((await post('/teacher/classes/' + first.id + '/makeup',
      {title:'Thursday assignment', date:'2026-12-03', url:'https://example.com/worksheet'}, cedar)).status,303);
    assert.match(await (await get(first.link)).text(),/Thursday assignment/);
    assert.doesNotMatch(await (await get(second.link)).text(),/Thursday assignment/);
    const chat = { classToken:first.link.split('/').at(-1), chatToken:globalThis.crypto.randomUUID() };
    assert.equal((await post('/api/help', {...chat,action:'help_send',message:'What is the first step?'})).status,200);
    const inbox = await (await post('/api/help', {action:'teacher_help_list'}, cedar)).json();
    const mapleInbox = await (await post('/api/help', {action:'teacher_help_list'}, maple)).json();
    assert.equal(mapleInbox.threads.length,0);
    assert.equal(inbox.threads[0].preview,'What is the first step?');
    assert.equal((await post('/api/help', {action:'teacher_help_send',threadId:inbox.threads[0].id,message:'Find the slope first.'},cedar)).status,200);
    assert.equal((await (await post('/api/help', {...chat,action:'help_thread'})).json()).messages[1].text,'Find the slope first.');
    assert.equal((await post(lockPath, {locked:'0'}, cedar)).status, 303);
    assert.equal((await get(game.path)).status, 200);
    assert.equal((await get(first.link + '/' + quiz.path.split('/').at(-1))).status, 404);
    assert.equal((await post('/teacher/classes/' + second.id + '/assignments', {}, cedar)).status, 404);
    assert.equal((await post('/teacher/classes', { name: 'Wrong origin' }, cedar, 'https://example.com')).status, 403);

    assert.match(await (await get('/teacher', cedar)).text(), /Level Up Lab/);
    const manual = {
      title: 'Earth and space',
      prompt: 'What is the closest star to Earth?',
      'option-A': 'Sirius', 'option-B': 'The Sun', 'option-C': '', 'option-D': '',
      correct: 'B', standard: 'Astronomy',
    };
    const invalidKey = await post('/teacher/builder', { ...manual, correct: 'D' }, cedar);
    assert.equal(invalidKey.status, 422);
    assert.match(await invalidKey.text(), /Choose a correct answer/);
    const csv = 'prompt,a,b,c,d,correct,standard\r\n"What orbits Earth, and reflects sunlight?",The Moon,Mars,,,A,"Space ""science"""';
    const imported = await post('/teacher/builder', { ...manual, action: 'import', csv }, cedar);
    assert.equal(imported.status, 200);
    const editorHtml = await imported.text();
    assert.match(editorHtml, /What orbits Earth, and reflects sunlight\?/);
    assert.match(editorHtml, /Space &quot;science&quot;/);
    const savedSet = await post('/teacher/builder', manual, cedar);
    assert.equal(savedSet.status, 303);
    const editor = savedSet.headers.get('location').split('?')[0];
    const setId = editor.split('/').at(-1);
    assert.match(await (await get(editor, cedar)).text(), /The Sun/);
    assert.equal((await get(editor, maple)).status, 404);
    assert.equal((await post(editor, { ...manual, title: 'Unauthorized edit' }, maple)).status, 404);
    assert.equal((await post('/teacher/classes/' + second.id + '/assignments',
      { title: 'Unauthorized post', format: 'test', bank: setId }, maple)).status, 422);

    const secondCedarClass = await makeClass(cedar, 'Cedar Science');
    const reused = [];
    for (const format of ['game', 'test', 'worksheet']) {
      const posted = await makeAssignment(cedar, format === 'test' ? secondCedarClass : first,
        'Space ' + format, format, setId);
      const html = await (await get(posted.path)).text();
      assert.match(html, /What is the closest star to Earth\?/);
      assert.doesNotMatch(html, /selected|correct-choice/);
      reused.push({ ...posted, receipt: html.match(/name="receipt" value="([^"]+)"/)[1] });
    }
    assert.equal((await post(editor, { ...manual, prompt: 'Which of these is a star?', correct: 'A' }, cedar)).status, 303);
    for (const posted of reused) {
      const reply = await post(posted.path, { receipt: posted.receipt, nickname: 'Aurora', 'answer-0': '1' });
      assert.match(await reply.text(), /1 of 1 correct/);
      assert.match(await (await get(posted.result, cedar)).text(), /What is the closest star to Earth\?/);
    }
    const updated = await makeAssignment(cedar, secondCedarClass, 'Updated space review', 'test', setId);
    assert.match(await (await get(updated.path)).text(), /Which of these is a star\?/);

    const gameForm = await responseForm(game.path, 'Nova', true);
    assert.match(await (await post(game.path, gameForm)).text(), /28 points/);
    assert.equal((await post(game.path, gameForm)).status, 200);
    const worksheetForm = await responseForm(worksheet.path, 'Sage', true);
    assert.equal((await post(worksheet.path, { ...worksheetForm, 'work-0': 'I isolated x.' })).status, 200);
    const quizForm = await responseForm(quiz.path, 'River', false);
    assert.deepEqual(await (await post(quiz.path + '?activity=1', { ...quizForm, departed: '1' })).json(), { paused: true });
    assert.equal((await post(quiz.path, quizForm)).status, 409);
    assert.match(await (await get(quiz.result, maple)).text(), /Review Focus[\s\S]*River/);
    assert.equal((await post(quiz.result, { action: 'unlock', receipt: quizForm.receipt }, cedar)).status, 404);
    assert.equal((await post(quiz.result, { action: 'unlock', receipt: quizForm.receipt }, maple)).status, 303);
    assert.deepEqual(await (await post(quiz.path + '?activity=1', quizForm)).json(), { paused: false });
    assert.equal((await post(quiz.result, { action: 'pause' }, maple)).status, 303);
    assert.equal((await post(quiz.path, quizForm)).status, 409);
    assert.equal((await post(quiz.result, { action: 'resume' }, maple)).status, 303);
    assert.match(await (await post(quiz.path, quizForm)).text(), /0 of 14 correct/);
    assert.equal((await get(quiz.result + '?export=csv', cedar)).status, 404);
    assert.equal((await get(game.result, maple)).status, 404);
    assert.doesNotMatch(await (await get(quiz.result)).text(), /River/);
    assert.match(await (await get(worksheet.result, cedar)).text(), /I isolated x\./);

    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLkQAAAAASUVORK5CYII=';
    assert.equal((await post('/teacher/theme', { accent: '#fe00b4', background: '#e3ffff', pattern: 'dots',
      font: 'Georgia', zoom: '125', image: pixel }, cedar)).status, 303);
    const style = await (await get(first.link + '/theme.css')).text();
    for (const value of ['#fe00b4', '125%', 'Georgia', 'data:image/png', 'radial-gradient']) assert.ok(style.includes(value));
    assert.doesNotMatch(await (await get(second.link + '/theme.css')).text(), /#fe00b4/);

    assert.equal((await post('/teacher/assistant', { handle: 'willow', name: 'Willow', password: assistantPassword }, cedar)).status, 303);
    const willow = await signIn('willow', assistantPassword);
    assert.equal((await get('/teacher/builder', willow)).status, 404);
    assert.equal((await post(editor, manual, willow)).status, 404);
    assert.match(await (await get(game.result, willow)).text(), /Nova/);
    assert.equal((await get(quiz.result, willow)).status, 404);
    assert.equal((await post('/teacher/classes', { name: 'Assistant class' }, willow)).status, 404);
    assert.equal((await post('/teacher/assistant/revoke', {}, cedar)).status, 303);
    assert.doesNotMatch(await (await get(game.result, willow)).text(), /Nova/);
    assert.equal((await post('/login', { handle: 'willow', password: assistantPassword })).status, 401);

    await stop();
    await start();
    const replayed = await (await get(game.result + '?export=csv', cedar)).text();
    assert.equal(replayed.split('\r\n').length, 2);
    assert.match(replayed, /"Nova","14","14"/);
    assert.match(await (await get(quiz.result, maple)).text(), /River/);
    assert.match(await (await get(editor, cedar)).text(), /Which of these is a star\?/);
    assert.match(await (await get(reused[0].result, cedar)).text(), /What is the closest star to Earth\?/);
  } finally {
    await stop();
    await rm(folder, { recursive: true, force: true });
  }
});
