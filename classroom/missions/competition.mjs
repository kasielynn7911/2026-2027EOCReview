const cell = (title, detail = '', tone = '', action) => ({ title, detail, tone, action });
const choice = (id, label) => ({ id, label });
const opposite = side => 1 - side;
const team = ['Red', 'Blue'];

const bases = [10, 14];
const rocks = [6, 8, 16, 18];
function neighbors(position) {
  return [position - 5, position % 5 ? position - 1 : -1,
    position % 5 < 4 ? position + 1 : -1, position + 5]
    .filter(value => value >= 0 && value < 25 && !rocks.includes(value));
}
function distance(start, target) {
  const queue = [[start, 0]];
  const visited = new Set([start]);
  for (const [square, steps] of queue) {
    if (square === target) return steps;
    for (const next of neighbors(square)) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([next, steps + 1]);
      }
    }
  }
  return Infinity;
}
function moveFlag(data, side, destination) {
  if (!neighbors(data.positions[side]).includes(destination)) return '';
  const rival = opposite(side);
  data.positions[side] = destination;
  let message = team[side] + ' moved.';
  if (destination === data.positions[rival]) {
    data.positions[rival] = bases[rival];
    if (data.carry[rival]) message = team[side] + ' tagged the carrier and recovered its flag.';
    else message = team[side] + ' tagged the opposing runner.';
    data.carry[rival] = false;
  }
  if (destination === bases[rival] && !data.carry[side]) {
    data.carry[side] = true;
    message = team[side] + ' took the opposing flag. Bring it back to base.';
  } else if (destination === bases[side] && data.carry[side]) {
    data.carry[side] = false;
    data.score[side]++;
    message = team[side] + ' brought the flag home for a capture.';
  }
  return message;
}

export const flag = {
  title: 'Capture the Flag', area: 'Field map', accent: '#f0c277', competitive: true, teams: team,
  intro: 'Earn a move, cross the field, and bring the opposing flag home. A tag sends a runner back to base and recovers a carried flag.',
  initialize: () => ({ positions: [...bases], carry: [false, false], score: [0, 0] }),
  scene(data, side, phase) {
    const available = phase === 'action' ? neighbors(data.positions[side]) : [];
    return {
      summary: 'Move one square horizontally or vertically. Rocks block both teams.',
      metrics: data.score.map((value, i) => team[i] + ' captures: ' + value), columns: 5,
      cells: Array.from({ length: 25 }, (_, square) => {
        const base = bases.indexOf(square);
        const runners = data.positions.flatMap((value, i) => value === square ? [i] : []);
        const coordinate = 'ABCDE'[square % 5] + (Math.floor(square / 5) + 1);
        const title = runners.length ? runners.map(i => team[i] + (data.carry[i] ? ' ⚑' : '')).join(' / ') :
          (base >= 0 ? team[base] + ' base' : rocks.includes(square) ? 'Rock' : coordinate);
        return cell(title, base >= 0 && runners.length ? team[base] + ' base' : '',
          runners.length ? team[runners[0]].toLowerCase() : base >= 0 ? team[base].toLowerCase() :
            rocks.includes(square) ? 'blocked' : 'ground',
          available.includes(square) ? String(square) : undefined);
      }),
    };
  },
  act: (data, side, id) => moveFlag(data, side, Number(id)),
  robot(data) {
    const target = data.carry[1] ? bases[1] : data.carry[0] ? data.positions[0] : bases[0];
    const step = neighbors(data.positions[1]).sort((a, b) => distance(a, target) - distance(b, target))[0];
    return moveFlag(data, 1, step);
  },
  points: data => data.score,
  unit: 'flag captures',
};

const sectors = ['Starting grid', 'Forest straight', 'Gravel bend', 'Ridge approach', 'Ridge hairpin',
  'Pit lane', 'River straight', 'Hillside chicane', 'Final straight', 'Finish gantry'];
const rallyTeams = ['Car 01', 'Car 02'];
function drive(data, side, id) {
  if (id === 'pit') {
    data.grip[side] = 3;
    data.distance[side]++;
    return rallyTeams[side] + ' serviced the tires and advanced one marker.';
  }
  const attack = id === 'attack';
  if (attack && !data.grip[side]) return '';
  const worn = attack && data.grip[side] === 1;
  if (attack) data.grip[side]--;
  const travel = attack && !worn ? 3 : attack ? 2 : 1;
  data.distance[side] += travel;
  return rallyTeams[side] + ' advanced ' + travel + (travel === 1 ? ' marker.' : ' markers.');
}
export const rally = {
  title: 'Pit Stop Rally', area: 'Rally telemetry', accent: '#ffce9b', competitive: true, teams: rallyTeams,
  intro: 'Earn a drive, pick a racing line, and manage tire grip. Use a pit stop before your tires are too worn to attack.',
  initialize: () => ({ distance: [0, 0], grip: [3, 3] }),
  scene(data, side, phase) {
    return {
      summary: 'The outside line protects your tires. The inside line gains ground and costs one grip bar. A pit stop restores grip.',
      metrics: rallyTeams.map((title, i) => title + ' · ' + data.distance[i] + ' markers · Grip ' + data.grip[i] + '/3'),
      columns: 2,
      cells: sectors.map((sector, i) => {
        const present = data.distance.flatMap((value, index) => value % sectors.length === i ? [rallyTeams[index]] : []);
        return cell(sector, present.join(' / ') || (i === 5 ? 'Service area' : ''), present.length ? 'checkpoint' : 'lane');
      }),
      actions: phase !== 'action' ? [] : [choice('safe', 'Outside line · +1'), choice('pit', 'Pit stop · Restore grip'),
        ...(data.grip[side] ? [choice('attack', 'Inside line · +' + (data.grip[side] === 1 ? 2 : 3))] : [])],
    };
  },
  act: drive,
  miss(data, side) {
    data.grip[side] = Math.max(0, data.grip[side] - 1);
    return rallyTeams[side] + ' held its position and lost one grip bar.';
  },
  robot(data) { return drive(data, 1, data.grip[1] ? 'attack' : 'pit'); },
  points: data => data.distance,
  unit: 'track markers',
};

const harbor = ['Harbor A', 'Harbor B'];
const fleets = [
  [[1, 2, 3], [13, 19], [29, 35]],
  [[6, 12, 18], [22, 23], [32, 33]],
  [[3, 9, 15], [19, 20], [28, 34]],
  [[7, 8, 9], [16, 22], [24, 25]],
];
function waterNeighbors(index) {
  return [index - 6, index % 6 ? index - 1 : -1, index % 6 < 5 ? index + 1 : -1, index + 6]
    .filter(value => value >= 0 && value < 36);
}
function coordinate(index) { return 'ABCDEF'[index % 6] + (Math.floor(index / 6) + 1); }
function sunk(data, side) {
  return data.fleets[opposite(side)].filter(vessel => vessel.every(square => data.shots[side].includes(square))).length;
}
function hitAt(data, side, index) {
  return data.fleets[opposite(side)].some(ship => ship.includes(index));
}
function shoot(data, side, index, level) {
  if (!Number.isInteger(index) || index < 0 || index >= 36 || data.shots[side].includes(index)) return '';
  const before = sunk(data, side);
  data.shots[side].push(index);
  const hit = hitAt(data, side, index);
  if (hit) return coordinate(index) + ': hit' + (sunk(data, side) > before ? '. Vessel cleared.' : '.');
  if (level === 3) {
    const signal = waterNeighbors(index).filter(square => !data.shots[side].includes(square) && hitAt(data, side, square));
    return coordinate(index) + ': miss. Sonar found ' + signal.length + ' adjacent signal' + (signal.length === 1 ? '.' : 's.');
  }
  return coordinate(index) + ': open water.';
}
export const battleship = {
  title: 'Battleship Review', area: 'Harbor search grid', accent: '#a9ddeb', competitive: true, teams: harbor,
  intro: 'Earn a shot, search the harbor grid, and find the hidden fleet. A correct DOK 3 answer unlocks a sonar reading on a miss.',
  initialize() {
    const start = Math.floor(Math.random() * fleets.length);
    return { fleets: [fleets[start], fleets[(start + 1) % fleets.length]], shots: [[], []] };
  },
  scene(data, side, phase) {
    return {
      summary: 'The target grid shows your team’s previous shots. Each opponent has three hidden vessels.',
      metrics: harbor.map((title, i) => title + ' vessels cleared: ' + sunk(data, i) + '/3'), columns: 6,
      cells: Array.from({ length: 36 }, (_, index) => {
        const tried = data.shots[side].includes(index);
        const hit = tried && hitAt(data, side, index);
        return cell(coordinate(index), tried ? hit ? 'Hit' : 'Miss' : '', tried ? hit ? 'hit' : 'miss' : 'water',
          phase === 'action' && !tried ? String(index) : undefined);
      }),
    };
  },
  act: (data, side, id, level) => shoot(data, side, Number(id), level),
  robot(data) {
    const unsearched = index => !data.shots[1].includes(index);
    const adjacent = data.shots[1].filter(index => hitAt(data, 1, index)).flatMap(waterNeighbors).filter(unsearched);
    const options = adjacent.length ? adjacent : Array.from({ length: 36 }, (_, i) => i).filter(unsearched);
    return shoot(data, 1, options[Math.floor(Math.random() * options.length)], 2);
  },
  points: data => data.shots.map((shots, side) => shots.filter(index => hitAt(data, side, index)).length),
  unit: 'fleet hits',
};

const vaults = ['Copper', 'Silver', 'Gold', 'Platinum'];
function handleVault(data, side, id) {
  if (id === 'bank') {
    const value = data.streak[side] + 2;
    data.bank[side] += value;
    data.streak[side] = 0;
    return 'Banked ' + value + ' credits.';
  }
  data.streak[side] += 3 + Math.min(3, Math.floor(data.streak[side] / 3));
  return 'Vault advanced. ' + data.streak[side] + ' credits are at risk until banked.';
}
export const vault = {
  title: 'Vault Breakers', area: 'Vault chamber', accent: '#f3d38d', competitive: true, teams: ['Crew A', 'Crew B'],
  intro: 'Earn vault credits, then lock them in or open a deeper vault. Miss before banking and the exposed credits are lost.',
  initialize: () => ({ bank: [0, 0], streak: [0, 0] }),
  scene(data, side, phase) {
    const depth = Math.min(vaults.length - 1, Math.floor(data.streak[side] / 3));
    return {
      summary: 'Bank to make credits safe. Going deeper raises the next payout. Unbanked credits do not count at the end.',
      metrics: this.teams.map((name, i) => name + ' · ' + data.bank[i] + ' banked · ' + data.streak[i] + ' exposed'),
      columns: 2,
      cells: vaults.map((name, i) => cell(name + ' vault', i === depth ? 'Current chamber' : i < depth ? 'Cleared' : 'Locked',
        i === depth ? 'checkpoint' : 'locked')),
      actions: phase !== 'action' ? [] : [choice('bank', 'Bank ' + (data.streak[side] + 2) + ' credits'),
        choice('deeper', 'Go deeper · Add ' + (3 + Math.min(3, Math.floor(data.streak[side] / 3))) + ' exposed credits')],
    };
  },
  act: handleVault,
  miss(data, side) {
    const loss = data.streak[side];
    data.streak[side] = 0;
    return loss ? loss + ' exposed credits were lost.' : 'No exposed credits were lost.';
  },
  robot(data, round) {
    if (round % 5 === 2) return this.miss(data, 1);
    return handleVault(data, 1, data.streak[1] >= 6 || round >= 17 ? 'bank' : 'deeper');
  },
  points: data => data.bank,
  unit: 'banked credits',
};
