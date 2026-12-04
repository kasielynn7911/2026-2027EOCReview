"use strict";

const courtSolutions = {
  "SSE.A.1.b":"Subtract 1 from the growth factor 1.08 to get 0.08. Convert to a percent to find an 8% increase each period.",
  "APR.A.1":"Expand the product: (x + 5)(x + 2) = x² + 2x + 5x + 10. Subtract the removed x² area to leave 7x + 10.",
  "REI.C.4":"Let a count adult tickets. The other 20 − a tickets cost $3 each. Solve 5a + 3(20 − a) = 76 to get 2a = 16 and a = 8.",
  "REI.D.5":"Test the coordinates by substituting x into y = 2x − 1. For x = 3, the output is 5, so (3, 5) is on the line.",
  "F.LE.A.2":"The initial value is 100. Each week’s value is 0.8 times the previous week’s value, so H(t) = 100(0.8)ᵗ.",
  "S.ID.C.5":"The coefficient of x is 2.5, so one more minute adds 2.5 to the predicted score."
};

const get = id => document.getElementById(id);
const arena = get("arena");
const block = get("block");
const colors = { Purple: "#530f70", Red: "#982d36", Green: "#1b5a42", Navy: "#153e68" };
const players = ["Avery", "Jordan", "Morgan", "Taylor"];
const teams = ["Black Ice", "Rim Reapers", "Frost Vipers", "Whiteout Wolves"];
const teamColors = ['#153e68', '#8b292f', '#195442', '#554265'];
const teammates = [3, 5, 2, 4];
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const sampleWeek = ["Systems practice", "Quadratic review", "Snowcourt Shootout", "Operation Whiteout", "Mixed Algebra I review"];
let state = null;

function readSaved(key) {
  try {
    return JSON.parse(localStorage.getItem("winter-preview-" + key) ?? "[]");
  } catch {
    return [];
  }
}

function save(key, items) {
  localStorage.setItem("winter-preview-" + key, JSON.stringify(items));
}

function safe(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function assignments() {
  get("week-class").textContent = block.value;
  const rescueLink = "whiteout/index.html?block=" + encodeURIComponent(block.value);
  get("rescue-link").href = rescueLink;
  const additions = readSaved("week").filter(item => item.block === block.value);
  get("assignments").innerHTML = days.map((day, index) => {
    let title = sampleWeek[index];
    if (index === 2) title = '<a data-game="basketball" href="#arena">' + title + '</a>';
    if (index === 3) title = '<a href="' + rescueLink + '">' + title + '</a>';
    const items = additions.filter(item => item.day === day).map(item => '<div>' + safe(item.title) + '</div>').join("");
    return '<li><strong>' + day + '</strong><div>' + title + items + '</div></li>';
  }).join("");
}

function refreshTeacher() {
  const rows = readSaved("answers").filter(item => item.block === block.value).reverse();
  get("records").innerHTML = rows.length ? '<div class="records"><table><thead><tr><th scope="col">Game</th><th scope="col">Question</th><th scope="col">Answer and work</th><th scope="col">Result</th></tr></thead><tbody>' +
    rows.map(row => '<tr><td>' + safe(row.game) + '</td><td>' + safe(row.question) + '</td><td>' + safe(row.answer) +
      (row.work ? '<br><small>' + safe(row.work) + '</small>' : '') + '</td><td>' +
      (row.game === "Operation Whiteout" ? (row.correct ? 'Road opened' : 'Detour') :
        row.game === "Full-Court Relay" && row.correct && !row.points ? 'Pass completed' : (row.correct ? 'Correct' : 'Miss') + ' · ' + row.points + ' pts') +
      (row.game === "Full-Court Relay" ? '<br><small>Work for teacher review</small>' : '') + '</td></tr>').join("") +
    '</tbody></table></div>' : '<p>No answers submitted for this block yet.</p>';
  const total = rows.reduce((sum, row) => sum + row.points, 0);
  if (rows.length) get("records").insertAdjacentHTML("afterbegin", '<p><strong>' + rows.length + ' submitted · ' + total + ' total points across preview rounds</strong></p>');
  const active = state?.phase === "playing";
  get("focus-control").disabled = !active || !state.frozen;
  get("test-focus").disabled = !active || state.frozen;
  get("reset").disabled = !state;
  get("focus-status").textContent = active ? (state.frozen ? "Frozen · teacher release required" : "Player active") : "No game in progress";
}

function portrait(index) {
  if (index === 2) {
    return '<span class="portrait" style="background-image:url(morgan.webp);background-size:cover" aria-hidden="true"></span>';
  }
  const x = index % 2 ? 100 : 0;
  const y = index > 1 ? 100 : 0;
  return '<span class="portrait" style="--position:' + x + '% ' + y + '%" aria-hidden="true"></span>';
}

function renderUniform() {
  const form = get("build-player");
  const chosen = Number(form.elements.player.value);
  const jersey = form.elements.jersey.value;
  const number = form.elements.number.value;
  const gear = form.elements.gear.value;
  get("uniform-sample").innerHTML = '<div class="player-card custom" style="--jersey:' + colors[jersey] + '">' + portrait(chosen) +
    '<div><strong>' + players[chosen] + '</strong><br><span class="uniform" style="--jersey:' + colors[jersey] + '">#' +
    safe(number || "0") + '</span> · ' + safe(jersey) + ' · ' + safe(gear) + '</div></div>';
}

function startPreview(game) {
  state = { game, phase: "setup", index: 0, points: 0, passes: 0, frozen: false, answered: false, avatar: 0 };
  const name = game === "basketball" ? "Snowcourt Shootout" : "Full-Court Relay";
  arena.hidden = false;
  arena.innerHTML = '<p class="overline">' + safe(block.value) + ' · PRACTICE GAME</p><h2 id="arena-title">' + name + '</h2><div id="round"></div>';
  if (game === "basketball") {
    get("round").innerHTML = '<form id="build-player"><fieldset class="roster"><legend><strong>Choose your player</strong></legend>' +
      players.map((player, index) => '<label class="person">' + portrait(index) + '<span>' + player +
        '</span><input type="radio" name="player" value="' + index + '"' + (index === 0 ? ' checked' : '') + '></label>').join("") +
      '</fieldset><div class="controls"><label>Jersey color <select name="jersey">' + Object.keys(colors).map(color => '<option>' + color + '</option>').join("") +
      '</select></label><label>Number <input name="number" type="number" min="0" max="99" value="23" required></label>' +
      '<label>Gear <select name="gear"><option>Wristband</option><option>Headband</option><option>Arm sleeve</option></select></label></div>' +
      '<div id="uniform-sample" aria-live="polite"></div><div class="controls"><button type="submit">Tip off</button></div></form>';
    const form = get("build-player");
    form.addEventListener("input", renderUniform);
    form.addEventListener("submit", event => {
      event.preventDefault();
      state.avatar = Number(form.elements.player.value);
      state.jersey = form.elements.jersey.value;
      state.gear = form.elements.gear.value;
      state.number = Number(form.elements.number.value);
      begin();
    });
    renderUniform();
  } else {
    get("round").innerHTML = '<p class="question">Pick a team with an open seat. Complete a pass by solving the problem and showing your work. Three completed passes earn your team a three-pointer.</p><div class="team-grid">' +
      teams.map((team, index) => '<div class="team" style="--team-color:' + teamColors[index] + '"><h3>' + team + '</h3><p>' + teammates[index] + ' of 5 seats filled</p><button type="button" data-team="' + index +
        '"' + (teammates[index] === 5 ? ' disabled>Team full' : '>Join ' + team) + '</button></div>').join("") + '</div>';
    get("round").querySelectorAll("[data-team]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.dataset.team);
      if (teammates[index] >= 5) return;
      state.team = index;
      begin();
    }));
  }
  refreshTeacher();
  arena.focus();
  arena.scrollIntoView({ block: "start" });
}

function begin() {
  state.phase = "playing";
  drawRound();
  refreshTeacher();
}

function rankings(progress = state.index) {
  const isBasketball = state.game === "basketball";
  const scripted = isBasketball ? [19, 16, 13] : [9, 6, 3];
  const rivals = isBasketball ? ["Skyler", "Cameron", "Quinn"] : teams.filter((team, index) => index !== state.team);
  const name = isBasketball ? players[state.avatar] : teams[state.team];
  return [{ name, points: state.points, yourself: true }, ...rivals.map((rival, index) => ({
    name: rival, points: isBasketball ? Math.floor(scripted[index] * progress / 10) : 3 * Math.floor(scripted[index] * progress / 30), yourself: false
  }))].sort((left, right) => right.points - left.points);
}

function showScores(progress) {
  const list = rankings(progress);
  get("scores").innerHTML = list.map(row => '<li><span>' +
    (list.findIndex(entry => entry.points === row.points) + 1) + '. ' + row.name +
    (row.yourself ? ' <small>(you)</small>' : '') + '</span><strong>' + row.points + '</strong></li>').join("");
}

function choices(values, name) {
  return '<div class="choices">' + values.split("|").map((value, index) =>
    '<label><input type="radio" name="' + name + '" value="' + index + '" required><span>' + safe(value) + '</span></label>').join("") + '</div>';
}

function questionGraph(basketballGame) {
  return '<figure class="quadratic"><canvas id="parabola" width="410" height="190" role="img" aria-label="' +
    (basketballGame ? 'Downward parabola crossing the horizontal axis at x equals 2 and 8' :
      'Upward parabola crossing the horizontal axis at x equals 3 and 7') + '"></canvas><figcaption>Graph of the related quadratic</figcaption></figure>';
}

function paintGraph(basketballGame) {
  const canvas = get("parabola");
  const ctx = canvas.getContext("2d");
  const middle = basketballGame ? 2 : 3;
  const xPixel = x => x * 35 + 29;
  const yPixel = y => 94 - y * 6;
  ctx.strokeStyle = "#dde4dc";
  ctx.fillStyle = "#254638";
  ctx.font = "12px system-ui";
  for (let x = 0; x <= 10; x++) {
    ctx.beginPath();
    ctx.moveTo(xPixel(x), 11);
    ctx.lineTo(xPixel(x), 166);
    ctx.stroke();
    ctx.fillText(x, xPixel(x) - 3, 183);
  }
  for (let y = -10; y <= 10; y += 5) {
    ctx.beginPath();
    ctx.moveTo(xPixel(0), yPixel(y));
    ctx.lineTo(xPixel(10), yPixel(y));
    ctx.stroke();
    ctx.fillText(y, 2, yPixel(y) + 4);
  }
  ctx.beginPath();
  ctx.moveTo(xPixel(0), 10);
  ctx.lineTo(xPixel(0), 166);
  ctx.moveTo(xPixel(0), yPixel(0));
  ctx.lineTo(xPixel(10), yPixel(0));
  ctx.strokeStyle = "#254638";
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#8b292f";
  ctx.save();
  ctx.beginPath();
  ctx.rect(xPixel(0), 11, xPixel(10) - xPixel(0), 155);
  ctx.clip();
  ctx.beginPath();
  for (let i = 0; i <= 200; i++) {
    const x = i / 20;
    const y = (x - middle) * (x - (10 - middle)) * (basketballGame ? -1 : 1);
    ctx.lineTo(xPixel(x), yPixel(y));
  }
  ctx.stroke();
  ctx.restore();
}

function drawRound() {
  const isBasketball = state.game === "basketball";
  const item = (isBasketball ? basketball : relay)[state.index];
  const standard = 'A1.' + (/^(SSE|APR|REI)/.test(item[0]) ? 'A.' : '') + item[0];
  get("round").innerHTML = '<div class="freeze-banner" id="freeze" hidden><strong>Tomcat Focus froze this game.</strong> Ask your teacher to unfreeze it.</div>' +
    '<div class="game-grid"><div id="question-area"><p class="overline">' + (isBasketball ? 'POSSESSION ' : 'TURN ') + (state.index + 1) +
    ' OF 10 · DOK ' + item[1] + '</p><form id="answer-form"><fieldset id="answer-fields" class="answer-fields">' +
    '<p class="question" id="prompt">' + safe(item[2]) + '</p>' + (state.index === 3 ? questionGraph(isBasketball) : '') +
    (isBasketball ? choices(item[3], "answer") + (item[5] ? '<p><strong>' + safe(item[5]) + '</strong></p>' + choices(item[6], "reason") : '') :
      '<label class="question-field">Your answer <input name="answer" inputmode="decimal" required aria-describedby="prompt"></label>' +
      '<label class="question-field">' + safe(item[4]) + '<textarea name="work" minlength="5" required maxlength="400" placeholder="Enter an equation step or short explanation"></textarea></label>') +
    '<button type="submit">' + (isBasketball ? 'Take the shot' : 'Pass the ball') + '</button></fieldset></form>' +
    '<p class="game-status" id="answer-feedback" role="status"></p><button class="secondary" type="button" id="next-round" hidden>Next ' +
    (isBasketball ? 'possession' : 'turn') + '</button><small>' + safe(standard) + '</small></div>' +
    '<aside><h3>Scoreboard</h3><ol class="scoreboard" id="scores"></ol>' + (isBasketball ? '<div class="player-card custom" style="--jersey:' + colors[state.jersey] + '">' + portrait(state.avatar) +
        '<div><span class="uniform" style="--jersey:' + colors[state.jersey] + '">#' + state.number + '</span><br><small>' +
        safe(state.jersey) + ' · ' + safe(state.gear) + '</small></div></div><div class="court-shot" id="shot"><span class="ball" aria-hidden="true"></span></div>' :
      '<p class="question">' + teams[state.team] + ' · ' + (teammates[state.team] + 1) + ' of 5 seats filled</p>' +
      '<div class="drive" id="drive"><strong>Passes toward the next basket</strong><progress id="passes" aria-label="Passes toward the next basket" max="3" value="' +
      (state.passes % 3) + '"></progress><span id="pass-count">' + (state.passes % 3) + ' of 3</span></div>' +
      '<div class="court-shot" id="shot"><span class="ball" aria-hidden="true"></span></div>') + '</aside></div>';
  showScores(state.index);
  if (state.index === 3) paintGraph(isBasketball);
  get("answer-form").addEventListener("submit", event => {
    event.preventDefault();
    if (state.frozen || state.answered) return;
    const data = new FormData(event.currentTarget);
    const raw = String(data.get("answer")).trim();
    const work = String(data.get("work") ?? "").trim();
    const reason = data.get("reason");
    if ((!isBasketball && (work.replace(/[\s.]/g, "").length < 4 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))) || !raw) {
      get("answer-feedback").textContent = "Enter a number and an algebra step or a short explanation.";
      return;
    }
    const right = isBasketball
      ? Number(raw) === item[4] && (!item[5] || Number(reason) === item[7])
      : Number(raw) === item[3];
    if (right && !isBasketball) state.passes++;
    const madeRelayShot = right && !isBasketball && state.passes % 3 === 0;
    const points = right ? (isBasketball ? item[1] : madeRelayShot ? 3 : 0) : 0;
    state.answered = true;
    state.points += points;
    const rows = readSaved("answers");
    rows.push({
      block: block.value, game: isBasketball ? "Snowcourt Shootout" : "Full-Court Relay",
      question: item[2], answer: isBasketball ? item[3].split("|")[Number(raw)] : raw,
      work: isBasketball && reason !== null ? item[6].split("|")[Number(reason)] : work,
      correct: right, points
    });
    save("answers", rows);
    get("answer-fields").disabled = true;
    if ((right && isBasketball) || madeRelayShot) get("shot").classList.add("shoot");
    if (!isBasketball) {
      const completed = madeRelayShot ? 3 : state.passes % 3;
      get("passes").value = completed;
      get("pass-count").textContent = completed + " of 3";
    }
    get("answer-feedback").textContent = isBasketball
      ? (right ? "Bucket! +" + points + " points." : "Miss. Correct answer: " + item[3].split("|")[item[4]] +
          (item[5] ? " " + item[6].split("|")[item[7]] : ""))
      : (madeRelayShot ? "Three passes and a bucket! +3 team points." : right ? "Pass complete." : "Turnover. The answer was " + item[3] + ".") + " " + item[5];
    if (!right) {
      const answer = isBasketball ? item[3].split("|")[item[4]] : item[3];
      const reasons = isBasketball && item[5] ? item[6].split("|") : null;
      const review = get("answer-feedback");
      const changed = isBasketball ? relay.find(example => example[0]===item[0]) :
        basketball.find(example => example[0]===item[0]);
      const solution = isBasketball ? (
        reasons?.[item[7]] || courtSolutions[item[0]] || ('The correct answer is '+answer+'.')
      ) : item[5];
      window.GameCoach.show(review,{
        solution,
        prompt:changed?.[2]||item[2],
        choices:!isBasketball&&changed ? changed[3].split("|") : [],
        answer:changed ? (isBasketball ? changed[3] : changed[3].split("|")[changed[4]]) : answer,
        rework:!changed,blocked:()=>state.frozen
      });
    }
    get("next-round").hidden = false;
    if (state.index === 9) get("next-round").textContent = "See final standings";
    showScores(state.index + 1);
    refreshTeacher();
  });
  get("next-round").addEventListener("click", () => {
    if (state.frozen || !state.answered) return;
    state.index++;
    state.answered = false;
    if (state.index < 10) {
      drawRound();
      arena.focus({ preventScroll: true });
      return;
    }
    state.phase = "finished";
    const list = rankings(10);
    const leaders = list.filter(row => row.points === list[0].points).map(row => row.name);
    get("round").innerHTML = '<p class="question"><strong>' + leaders.join(" and ") +
      (leaders.length > 1 ? " tie for first" : " wins") + '!</strong> You earned ' + state.points +
      ' points.</p><ol class="scoreboard" id="scores"></ol><button data-game="' + state.game + '">Play again</button>';
    showScores(10);
    refreshTeacher();
    arena.focus({ preventScroll: true });
  });
}

function setFrozen(frozen) {
  if (state?.phase !== "playing" || state.frozen === frozen) return;
  state.frozen = frozen;
  get("freeze").hidden = !frozen;
  get("answer-fields").disabled = frozen || state.answered;
  get("next-round").disabled = frozen;
  get("question-area").classList.toggle("is-frozen", frozen);
  refreshTeacher();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) setFrozen(true);
});
window.addEventListener("blur", () => setFrozen(true));
document.addEventListener("click", event => {
  const button = event.target.closest("[data-game]");
  if (!button) return;
  event.preventDefault();
  if (state?.frozen) {
    arena.focus();
    arena.scrollIntoView({ block: "start" });
    return;
  }
  startPreview(button.dataset.game);
});
get("test-focus").addEventListener("click", () => setFrozen(true));
get("focus-control").addEventListener("click", () => setFrozen(false));
get("reset").addEventListener("click", () => {
  if (state) startPreview(state.game);
});
get("teacher-role").addEventListener("change", event => {
  const name = event.target.value;
  get("teacher-heading").textContent = name + "’s Dashboard";
});
block.addEventListener("change", () => {
  state = null;
  arena.hidden = true;
  assignments();
  refreshTeacher();
  get("added").textContent = "";
});
get("add-assignment").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const title = String(data.get("title")).trim();
  if (!title) return;
  const items = readSaved("week");
  items.push({ day: data.get("day"), block: block.value, title });
  save("week", items);
  form.reset();
  assignments();
  get("added").textContent = "Added to " + block.value + " in this preview.";
});
assignments();
refreshTeacher();
