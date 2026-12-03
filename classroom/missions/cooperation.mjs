const cell = (title, detail = '', tone = '', action) => ({ title, detail, tone, action });
const choice = (id, label) => ({ id, label });

const rooms = [
  { name: 'Clockwork study', code: '246', clues: [
    ['Clock face', 'The first digit is 2. The last digit is 6.'],
    ['Desk drawer', 'The middle digit is halfway between the first and last digits.'],
  ] },
  { name: 'Map gallery', code: '584', clues: [
    ['Map legend', 'Read North, East, then South. North is 5. East is 3 more than North.'],
    ['Compass note', 'South is half of East.'],
  ] },
  { name: 'Archive exit', code: '732', clues: [
    ['Archive card', 'The first digit is 7. The second is 4 less than the first.'],
    ['Door plate', 'The last digit is one less than the second.'],
  ] },
];
export const escape = {
  title: 'Escape Room', area: 'Locked rooms', accent: '#efc994', competitive: false,
  intro: 'Use correct answers to inspect clues, work out each keypad code, and open three rooms. The clues stay in your notebook.',
  initialize: () => ({ room: 0, clues: [[], [], []] }),
  scene(data, side, phase) {
    const room = rooms[data.room];
    const clues = data.clues[data.room] || [];
    const active = phase === 'action' && room;
    return {
      summary: room ? room.name + ' · Reveal the clues and type the three-digit code.' : 'The exit is open. Finish the review to see your results.',
      metrics: ['Rooms unlocked: ' + data.room + '/' + rooms.length],
      cells: rooms.flatMap((item, i) => {
        if (i > data.room) return [cell(item.name, 'Locked', 'locked')];
        return item.clues.map(([label, clue], index) => cell(item.name + ' · ' + label,
          data.clues[i].includes(index) ? clue : 'Uninspected', i === data.room ? 'clue' : 'done',
          active && i === data.room && !clues.includes(index) ? String(index) : undefined));
      }),
      actions: active && clues.length < room.clues.length ? [] : phase === 'action' ? [choice('continue', 'Keep the notebook and continue')] : [],
      decision: room && clues.length === room.clues.length ? { title: 'Use the two clues to unlock this room.',
        label: 'Three-digit code', submit: 'Try code', digits: 3 } : null,
    };
  },
  act(data, side, id) {
    if (id === 'continue') return 'Notebook saved.';
    const index = Number(id);
    data.clues[data.room].push(index);
    return 'Clue recorded: ' + rooms[data.room].clues[index][1];
  },
  decide(data, values) {
    if (values.get('decision')?.trim() !== rooms[data.room].code) return 'The code did not open the lock. Check both clues.';
    data.room++;
    return data.room === rooms.length ? 'Exit unlocked. You escaped!' : 'Room unlocked. The next room is ready.';
  },
  outcome: data => data.room === rooms.length ? 'You escaped all three rooms.' : 'You unlocked ' + data.room + ' of 3 rooms.',
};

const evidence = [
  { id: 'log', title: 'Checkout log', text: 'The presentation model was signed out at 3:10 p.m. by the event crew.' },
  { id: 'scan', title: 'Crate scan', text: 'At 3:18 p.m. the same model tag was scanned into storage crate C17.' },
  { id: 'map', title: 'Floor map', text: 'Crates marked C are in the auditorium supply room.' },
  { id: 'photo', title: 'Lobby photo', text: 'At 2:45 p.m. the display was still in the lobby.' },
  { id: 'pass', title: 'Key log', text: 'The event crew had the supply-room key until 4 p.m.' },
  { id: 'note', title: 'Desk note', text: 'An unrelated delivery was rescheduled for Friday.' },
];
const theories = [
  ['storage', 'The event crew moved it into auditorium storage.'],
  ['lobby', 'The model stayed in the lobby the entire afternoon.'],
  ['shipment', 'The model left campus in the Friday delivery.'],
];
export const investigation = {
  title: 'Case Closed', area: 'Evidence file', accent: '#e8c3cb', competitive: false,
  intro: 'Recover the missing exhibition model. Earn access to records, reconstruct the timeline, and support your conclusion with two pieces of evidence.',
  initialize: () => ({ reviewed: [], solved: false }),
  scene(data, side, phase) {
    const active = phase === 'action' && data.reviewed.length < evidence.length;
    return {
      summary: data.solved ? 'Your finding is recorded. Complete the remaining review questions.' : 'What happened to the missing exhibition model?',
      metrics: ['Records opened: ' + data.reviewed.length + '/' + evidence.length, data.solved ? 'Case resolved' : 'Investigation open'],
      columns: 2,
      cells: evidence.map(item => cell(item.title, data.reviewed.includes(item.id) ? item.text : 'Unreviewed', 'clue',
        active && !data.reviewed.includes(item.id) ? item.id : undefined)),
      actions: phase === 'action' && !active ? [choice('continue', 'Continue the review')] : [],
      decision: !data.solved && data.reviewed.length >= 3 ? {
        title: 'Choose a finding and two pieces of evidence that establish both the model’s crate and its location.',
        label: 'Finding', submit: 'Submit finding', options: theories,
        evidence: evidence.filter(item => data.reviewed.includes(item.id)).map(item => [item.id, item.title]),
      } : null,
    };
  },
  act(data, side, id) {
    if (id === 'continue') return 'Evidence file kept.';
    data.reviewed.push(id);
    return evidence.find(item => item.id === id).text;
  },
  decide(data, values) {
    const proof = values.getAll('evidence');
    if (proof.length !== 2) return 'Select exactly two records.';
    if (values.get('decision') !== 'storage' || !proof.includes('scan') || !proof.includes('map')) {
      return 'Compare the record that locates the model inside a crate with the record that locates that crate.';
    }
    data.solved = true;
    return 'Case closed. The crate scan ties the model to C17, and the floor map places C17 in auditorium storage.';
  },
  outcome: data => data.solved ? 'You located the model and supported your finding.' : 'The case remains open. Check your evidence file.',
};

const protocol = [
  { title: 'Intake', task: 'The simulation chart says SIM-47. Select the matching mannequin wristband.',
    options: [['Wristband SIM-47', true], ['Wristband SIM-74', false]] },
  { title: 'Monitoring', task: 'Socket A says “training signal.” Socket B says “demo loop.” Select the socket that records the mannequin’s baseline.',
    options: [['Connect to socket A', true], ['Connect to socket B', false]] },
  { title: 'Preparation', task: 'The simulator checklist calls for a marker, a practice guide, and a sensor. Pick the matching tray.',
    options: [['Tray A · marker, guide, sensor', true], ['Tray B · marker, guide, cable', false]] },
  { title: 'Simulator procedure', task: 'The removable guide has two triangle marks. The mannequin’s test plate has triangle and circle anchors.',
    options: [['Align with both triangle marks', true], ['Align with both circle marks', false]] },
  { title: 'Recheck', task: 'The display says “Guide check complete” and “Session log open.” Which item is still waiting?',
    options: [['Complete the session log', true], ['Repeat the completed guide check', false]] },
  { title: 'Handoff', task: 'The session report says SIM-47, guide check complete. File it under the matching record.',
    options: [['File completed report for SIM-47', true], ['File completed report for SIM-74', false]] },
];
export const patient = {
  title: 'Operation: Patient Ready', area: 'Patient simulator', accent: '#bce9e2', competitive: false,
  intro: 'Run a fictional mannequin lab from intake to handoff. Correct answers unlock work at the training station. Follow the on-screen checklist.',
  initialize: () => ({ stage: 0, rechecks: 0 }),
  scene(data, side, phase) {
    const stage = protocol[data.stage];
    const options = stage?.options.slice(data.stage % 2).concat(stage.options.slice(0, data.stage % 2));
    return {
      summary: stage ? stage.task : 'Simulation completed. Finish the review questions to wrap up the session.',
      metrics: ['Checklist: ' + data.stage + '/' + protocol.length, 'Training rechecks: ' + data.rechecks],
      columns: 2,
      cells: protocol.map((entry, i) => cell(entry.title, i < data.stage ? 'Complete' : i === data.stage ? 'Current station' : 'Waiting',
        i < data.stage ? 'done' : i === data.stage ? 'checkpoint' : 'locked')),
      actions: phase !== 'action' ? [] : options ? options.map(([label, correct]) => choice(correct ? 'step' : 'recheck', label)) :
        [choice('continue', 'Continue post-simulation review')],
    };
  },
  act(data, side, id) {
    if (id === 'continue') return 'Simulation record kept.';
    if (id === 'recheck') { data.rechecks++; return 'That does not match the current checklist item. Recheck the step on your next correct answer.'; }
    return protocol[data.stage++].title + ' completed.';
  },
  outcome: data => data.stage === protocol.length ? 'The fictional patient simulation is complete.' :
    'You completed ' + data.stage + ' of ' + protocol.length + ' simulator checklist steps.',
};
