"use strict";

const stations = [
  {
    name: "Firehouse", standard: "A1.A.SSE.A.1.b", dok: 2,
    prompt: "A warming station estimates weekly demand using D(t) = 32(1.25)ᵗ. Which plan correctly uses the 1.25?",
    options: ["Add 25 packs every week.", "Increase the previous week’s count by 25%.", "Start at 1.25 packs and add 32 weekly."],
    answer: "1", proof: "Use the factor to explain the percent change.",
    dispatch: "A factor of 1.25 keeps the original 100% and adds 25% each week."
  },
  {
    name: "Bridge", standard: "A1.A.APR.A.1", dok: 2,
    prompt: "A temporary platform measures (x + 6) by (x + 2). Subtract the original x-by-x platform. Which expression gives the added area?",
    options: ["8x + 12", "12x + 8", "x² + 8x + 12"],
    answer: "0", proof: "Show the product or the terms that combine.",
    dispatch: "(x + 6)(x + 2) − x² = x² + 2x + 6x + 12 − x² = 8x + 12."
  },
  {
    name: "Lift Station", standard: "A1.A.REI.B.3.a", dok: 3,
    prompt: "A supply lift’s height above the base is h(t) = −t² + 5t + 6. Enter the time, in seconds, when it returns to the base after launch.",
    answer: "6", proof: "Find both zeros and explain which one the crew should use.",
    dispatch: "The zeros are −1 and 6. Only 6 seconds comes after launch."
  },
  {
    name: "Weather Tower", standard: "A1.A.REI.B.3.b", dok: 3, graph: true,
    prompt: "The road is safe when the plotted clearance C(t) is strictly positive. Which time window should dispatch use?",
    options: ["Before t = 2 or after t = 8", "From t = 2 through t = 8, including both endpoints", "After t = 2 and before t = 8"],
    answer: "2", proof: "Explain what the graph and horizontal axis tell you about t = 2 and t = 8.",
    dispatch: "The curve is above the axis for 2 < t < 8. At either endpoint clearance is zero."
  },
  {
    name: "Supply Depot", standard: "A1.A.REI.C.4", dok: 2,
    prompt: "The depot loads 16 crates. Water crates carry 5 bottles and food crates carry 2 boxes. There are 50 items total. How many water crates are loaded?",
    answer: "6", proof: "Write the two equations or show the elimination step.",
    dispatch: "w + f = 16 and 5w + 2f = 50. Subtract twice the first equation to get 3w = 18."
  },
  {
    name: "Radio Ridge", standard: "A1.A.REI.D.5", dok: 2,
    prompt: "A radio scanner reads a road given by y = 2x − 3. Which beacon coordinate is on the road?",
    options: ["(4, 11)", "(5, 4)", "(4, 5)", "(−4, 5)"],
    answer: "2", proof: "Substitute one coordinate to verify the beacon.",
    dispatch: "When x = 4, 2(4) − 3 gives y = 5. The point (4, 5) lies on the road."
  },
  {
    name: "Power Substation", standard: "A1.A.REI.D.6", dok: 3, table: true,
    prompt: "Dispatch can transfer power when both circuits have the same output. Use the table to find the transfer time.",
    answer: "4", proof: "Explain why the input, rather than the shared output, is the solution.",
    dispatch: "At input 4, both outputs are 12. The intersection (4, 12) gives t = 4 as the solution."
  },
  {
    name: "Plow Garage", standard: "A1.F.LE.A.2", dok: 2,
    prompt: "The plow clears 6 meters in round 0, 12 in round 1, and 24 in round 2. Which exponential model matches?",
    options: ["P(t) = 6 + 6t", "P(t) = 2(6)ᵗ", "P(t) = 6(2)ᵗ"],
    answer: "2", proof: "Find the common ratio and identify the initial value.",
    dispatch: "Both ratios equal 2 and the initial value is 6. The model is P(t) = 6(2)ᵗ."
  },
  {
    name: "Shelter", standard: "A1.S.ID.C.5", dok: 3,
    prompt: "Two volunteers interpret the shelter model ŷ = 10 + 3x, where x is the number of hours and ŷ is the number of blankets delivered. Whose prediction is supported?",
    options: ["Riley: 10 blankets at hour 0 and 3 more per hour.", "Sam: 3 blankets at hour 0 and 10 more per hour."],
    answer: "0", proof: "Use the model to show how many blankets arrive by hour 4.",
    dispatch: "Riley is correct. The model starts at 10 and predicts 10 + 3(4) = 22 blankets by hour 4."
  }
];

const stationArt = [
  "firehouse", "bridge", "lift-station", "weather-tower", "supply-depot",
  "radio-ridge", "power-substation", "plow-garage", "shelter"
];
const teams = ["Black Ice", "Rim Reapers", "Frost Vipers", "Whiteout Wolves"];
const colors = ["#9addff", "#f6969f", "#afedbe", "#ddc1fc"];
const occupants = [3, 5, 2, 4];
const get = id => document.getElementById(id);
const safe = value => String(value).replace(/[&<>"']/g, letter => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[letter]);
const key = "winter-preview-answers";
const startPacks = 14;
let state = null;

function allRecords() {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

function refreshTeacher() {
  const active = Boolean(state && !state.finished);
  get("test-freeze").disabled = !active || state.frozen;
  get("release").disabled = !active || !state.frozen;
  get("reset").disabled = !state;
  const logs = allRecords().filter(log => log.block === get("block").value && log.game === "Operation Whiteout").reverse();
  get("records").innerHTML = logs.length
    ? '<div class="report"><table><thead><tr><th scope="col">Station</th><th scope="col">Answer and work</th><th scope="col">Outcome</th></tr></thead><tbody>' +
      logs.map(log => '<tr><td>' + safe(log.station) + '</td><td>' + safe(log.answer) + '<br><small>' + safe(log.work) + '</small></td><td>' +
        (log.correct ? 'Road opened' : 'Detour · 1 pack used') + '</td></tr>').join("") + '</tbody></table></div>'
    : '<p>No dispatches for this block yet.</p>';
}

function teamPicker() {
  get("teams").innerHTML = teams.map((team, index) => '<article class="team" style="--team:' + colors[index] + '"><h3>' + team +
    '</h3><p>' + occupants[index] + ' of 5 seats filled</p><button data-team="' + index + '"' + (occupants[index] === 5 ? " disabled>Team full" : ">Join crew") +
    '</button></article>').join("");
  get("teams").addEventListener("click", event => {
    const button = event.target.closest("[data-team]");
    if (!button) return;
    const team = Number(button.dataset.team);
    if (occupants[team] >= 5) return;
    state = { team, position: -1, visited: new Map(), packs: startPacks, frozen: false, finished: false, pending: false };
    get("setup").hidden = true;
    get("mission").hidden = false;
    get("crew").textContent = teams[team] + " · " + get("block").value;
    renderMap();
    refreshTeacher();
    get("map").querySelector("button:not(:disabled)").focus();
  });
}

function adjacent(position, next) {
  return Math.abs(position % 3 - next % 3) + Math.abs(Math.floor(position / 3) - Math.floor(next / 3)) === 1;
}

function canMove(index) {
  return state.position < 0 ? index === 0 : adjacent(state.position, index);
}

function renderMap() {
  get("cleared").textContent = state.visited.size + " / 9";
  get("packs").textContent = state.packs;
  get("freeze-message").hidden = !state.frozen;
  get("map").innerHTML = stations.map((station, index) => {
    const status = state.visited.get(index);
    const ready = canMove(index) && !state.pending && !state.frozen && !state.finished;
    const current = state.position === index;
    const description = current ? "Your location" : status === "open" ? "Checked · open" : status === "detour" ? "Checked · detour" : ready ? "Route open" : "Unchecked";
    return '<button type="button" class="station' + (ready ? ' open' : '') + (status ? ' done' : '') + (current ? ' current' : '') +
      '" data-station="' + index + '" style="--station-art:url(art/' + stationArt[index] + '.webp)"' + (!ready ? ' disabled' : '') + (current ? ' aria-current="location"' : '') + '><span class="station-label">' + station.name + '<small>' + description + '</small></span></button>';
  }).join("");
  const form = get("challenge-form");
  if (form) get("challenge-fields").disabled = state.frozen;
}

function arrive(index) {
  if (!state || state.pending || state.frozen || state.finished || !canMove(index)) return;
  if (state.position >= 0) state.packs = Math.max(0, state.packs - 1);
  state.position = index;
  if (state.visited.has(index)) {
    renderMap();
    get("map-message").textContent = "You moved to " + stations[index].name + ".";
    if (state.visited.size === 9 && index === 8) finishMission();
    else {
      get("challenge").innerHTML = "<h3>" + stations[index].name + " is already checked</h3><p>Choose an adjacent station on the map.</p>";
      get("map").querySelector("button:not(:disabled)")?.focus();
    }
    return;
  }
  state.pending = true;
  get("map-message").textContent = "Solve the dispatch problem to check " + stations[index].name + ".";
  showChallenge(index);
  renderMap();
}

function evidence(item) {
  if (item.graph) {
    return '<figure class="station-data"><canvas id="road-graph" width="350" height="160" role="img" aria-label="Downward-opening parabola above the time axis between the labeled crossings at 2 and 8"></canvas><figcaption>Clearance C(t) by hour</figcaption></figure>';
  }
  if (item.table) {
    return '<table class="station-data"><thead><tr><th scope="col">Time</th><th scope="col">Circuit A</th><th scope="col">Circuit B</th></tr></thead><tbody><tr><td>3</td><td>10</td><td>9</td></tr><tr><td>4</td><td>12</td><td>12</td></tr><tr><td>5</td><td>14</td><td>15</td></tr></tbody></table>';
  }
  return "";
}

function drawClearance() {
  const ctx = get("road-graph").getContext("2d");
  const x = t => 26 + 29 * t;
  const y = clearance => 94 - clearance * 7;
  ctx.fillStyle = "#e8f4fc";
  ctx.fillRect(0, 0, 350, 160);
  ctx.fillStyle = ctx.strokeStyle = "#344b5c";
  ctx.font = "12px system-ui";
  ctx.beginPath();
  ctx.moveTo(x(0), 15);
  ctx.lineTo(x(0), 145);
  ctx.moveTo(x(0), y(0));
  ctx.lineTo(x(10), y(0));
  ctx.stroke();
  for (let time = 0; time <= 10; time += 2) {
    ctx.fillText(time, x(time) - 3, y(0) + 18);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x(0), 8, x(10) - x(0), 140);
  ctx.clip();
  ctx.beginPath();
  for (let step = 0; step <= 200; step++) {
    const time = step / 20;
    ctx.lineTo(x(time), y(-(time - 2) * (time - 8)));
  }
  ctx.strokeStyle = "#005b81";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function showChallenge(index) {
  const item = stations[index];
  const choices = item.options ? '<div class="options">' + item.options.map((option, position) =>
    '<label><input type="radio" name="answer" value="' + position + '" required><span>' + option + '</span></label>').join("") + '</div>'
    : '<label class="proof">Your number <input name="answer" type="number" step="any" required></label>';
  get("challenge").innerHTML = '<div class="station-banner" style="--station-art:url(art/' + stationArt[index] + '.webp)" aria-hidden="true"></div>' +
    '<p class="eyebrow">' + item.standard + ' · DOK ' + item.dok + '</p><h3>' + item.name + ' dispatch</h3><p>' +
    item.prompt + '</p>' + evidence(item) + '<form id="challenge-form"><fieldset id="challenge-fields">' + choices + '<label class="proof">' +
    item.proof + '<textarea name="work" minlength="5" maxlength="400" required></textarea></label><button type="submit">Send dispatch</button>' +
    '</fieldset><p id="entry-status" role="status"></p></form><p class="route-note">One scored dispatch per station.</p>';
  if (item.graph) drawClearance();
  get("challenge").focus();
  get("challenge-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!state.pending || state.frozen || state.position !== index) return;
    const data = new FormData(event.currentTarget);
    const answer = String(data.get("answer") ?? "").trim();
    const work = String(data.get("work") ?? "").trim();
    if (!answer || work.replace(/[\s.]/g, "").length < 4) {
      get("entry-status").textContent = "Enter an answer and show a step before dispatching.";
      return;
    }
    const correct = Number(answer) === Number(item.answer);
    if (!correct) state.packs = Math.max(0, state.packs - 1);
    state.visited.set(index, correct ? "open" : "detour");
    state.pending = false;
    const saved = allRecords();
    saved.push({
      block: get("block").value, game: "Operation Whiteout", team: teams[state.team], station: item.name, question: item.prompt,
      answer: item.options ? item.options[Number(answer)] : answer, work, correct, points: 0
    });
    localStorage.setItem(key, JSON.stringify(saved));
    renderMap();
    refreshTeacher();
    get("challenge").innerHTML = '<h3 class="' + (correct ? 'status-good' : '') + '">' + (correct ? 'Road opened' : 'Detour · one supply pack used') +
      '</h3><p>' + item.dispatch + '</p><p class="route-note" id="route-next">' + (state.visited.size === 9 ?
        'All stations checked. Finish at the Shelter.' : 'Choose your next adjacent station on the map.') + '</p>';
    get("map-message").textContent = item.name + (correct ? " checked." : " checked via detour.");
    if (state.visited.size === 9 && index === 8) finishMission();
    if(!correct){
      const anchor=document.createElement('p');
      get("challenge").append(anchor);
      window.GameCoach.show(anchor,{
        solution:item.dispatch,prompt:item.graph||item.table ? item.proof : item.prompt,
        choices:item.graph||item.table ? [] : item.options,
        answer:item.graph||item.table ? undefined : item.options?.[Number(item.answer)]||item.answer,
        rework:true,blocked:()=>state.frozen
      });
    }else get("challenge").focus();
  });
}

function finishMission() {
  state.finished = true;
  renderMap();
  refreshTeacher();
  const scores = [{ title: teams[state.team] + " (you)", packs: state.packs }, ...teams.filter((_, i) => i !== state.team)
    .map((title, i) => ({ title, packs: [5, 3, 2][i] }))].sort((a, b) => b.packs - a.packs);
  const top = scores[0].packs;
  const tied = scores.filter(score => score.packs === top).length > 1;
  const result = state.packs === top ? (tied ? "Tied for first!" : "Your crew wins!") : "Supplies delivered!";
  get("map-message").textContent = "Rescue complete.";
  get("challenge").innerHTML = '<h3>' + result + '</h3><p>All nine stations checked. Your crew delivered ' + state.packs +
    ' supply packs.</p><h3 class="route-note">Standings against sample crews</h3><ol>' +
    scores.map(score => '<li>' + score.title + ' · ' + score.packs + ' packs</li>').join("") + '</ol>';
}

function freeze(value) {
  if (!state || state.finished || state.frozen === value) return;
  state.frozen = value;
  renderMap();
  get("challenge").hidden = value;
  refreshTeacher();
}

get("map").addEventListener("click", event => {
  const button = event.target.closest("[data-station]");
  if (button) arrive(Number(button.dataset.station));
});
get("test-freeze").addEventListener("click", () => freeze(true));
get("release").addEventListener("click", () => freeze(false));
get("reset").addEventListener("click", () => {
  state = null;
  get("setup").hidden = false;
  get("mission").hidden = true;
  get("challenge").hidden = false;
  get("challenge").innerHTML = "<p>Choose your first station on the map.</p>";
  get("map-message").textContent = "Start at the Firehouse.";
  refreshTeacher();
  get("teams").querySelector("button:not(:disabled)").focus();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) freeze(true);
});
window.addEventListener("blur", () => freeze(true));
get("block").addEventListener("change", refreshTeacher);
const requestedBlock = new URLSearchParams(location.search).get("block");
if (Array.from(get("block").options).some(option => option.value === requestedBlock)) get("block").value = requestedBlock;
teamPicker();
refreshTeacher();
