(() => {
  'use strict';

  const get = id => document.getElementById(id);
  const allCards = window.TCT_FORMULA_BANK.map(([standard, topic, prompt, answer, a, b, c, rule]) =>
    ({standard, topic, prompt, answer, distractors: [a, b, c], rule}));
  const courseCards = allCards.filter(card => card.standard !== 'Integer rules');
  const decks = {
    all: courseCards,
    equations: courseCards.filter(card => /^A1\.(N|A)\./.test(card.standard)),
    functions: courseCards.filter(card => card.standard.startsWith('A1.F.')),
    stats: courseCards.filter(card => card.standard.startsWith('A1.S.')),
    integers: allCards.filter(card => card.standard === 'Integer rules'),
  };
  const round = get('round-screen');
  const options = get('options');
  const feedback = get('feedback');
  let deck, queue, current, mastered, missed, points, streak, longest, stage;

  function shuffle(values) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function showScreen(name) {
    for (const screen of ['start', 'round', 'end']) get(screen + '-screen').hidden = screen !== name;
  }

  function updateScore() {
    get('mastered').textContent = mastered.size + ' / ' + deck.length;
    get('points').textContent = points;
    get('streak').textContent = streak;
    get('completion').max = deck.length;
    get('completion').value = mastered.size;
  }

  function begin(key) {
    deck = decks[key];
    queue = shuffle(deck).map(card => ({card, retry: false}));
    mastered = new Set();
    missed = new Set();
    points = streak = longest = 0;
    showScreen('round');
    updateScore();
    nextCard();
  }

  function nextCard() {
    if (!queue.length) {
      finish();
      return;
    }
    current = queue.shift();
    stage = 'recall';
    const {card, retry} = current;
    get('turn-label').textContent = retry ? 'Rematch · Recall the rule again' : 'Recall the formula or rule before you look';
    get('code').textContent = card.standard;
    get('topic').textContent = card.topic;
    get('prompt').textContent = card.prompt;
    options.hidden = true;
    feedback.hidden = true;
    get('next').hidden = true;
    get('show-options').hidden = false;
    get('prompt').focus();
  }

  function showChoices() {
    if (stage !== 'recall') return;
    stage = 'choices';
    get('show-options').hidden = true;
    const {card} = current;
    const buttons = shuffle([card.answer, ...card.distractors]).map((choice, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = (i + 1) + '. ' + choice;
      button.dataset.choice = choice;
      button.addEventListener('click', () => choose(button));
      return button;
    });
    options.replaceChildren(...buttons);
    options.hidden = false;
    buttons[0].focus();
  }

  function choose(button) {
    if (stage !== 'choices') return;
    stage = 'feedback';
    const {card, retry} = current;
    const correct = button.dataset.choice === card.answer;
    if (correct) {
      mastered.add(card);
      streak++;
      longest = Math.max(longest, streak);
      points += retry ? 50 : 100;
    } else {
      missed.add(card);
      queue.push({card, retry: true});
      streak = 0;
      button.classList.add('wrong');
    }
    for (const candidate of options.children) {
      if (candidate.dataset.choice === card.answer) candidate.classList.add('correct');
      candidate.disabled = true;
    }
    updateScore();
    get('result').textContent = correct ? (retry ? 'Rematch won · +50 points' : 'Correct · +100 points') : 'Answer: ' + card.answer;
    get('rule').textContent = card.rule;
    feedback.classList.toggle('retry', !correct);
    feedback.hidden = false;
    get('next').textContent = queue.length ? 'Next card' : 'See results';
    get('next').hidden = false;
    get('next').focus();
  }

  function finish() {
    showScreen('end');
    get('summary').textContent = 'Mastered ' + mastered.size + ' of ' + deck.length + ' cards. '
      + (deck.length - missed.size) + ' correct on the first try. '
      + points + ' points. Best streak: ' + longest + '.';
    get('missed-list').replaceChildren(...[...missed].map(card => {
      const item = document.createElement('li');
      item.textContent = card.topic + ' · ' + card.standard + ' — ' + card.rule;
      return item;
    }));
    get('missed').hidden = !missed.size;
    get('end-heading').focus();
  }

  function home() {
    showScreen('start');
    get('deck').focus();
  }

  get('start').addEventListener('click', () => begin(get('deck').value));
  get('try-again').addEventListener('click', () => begin(get('deck').value));
  get('show-options').addEventListener('click', showChoices);
  get('next').addEventListener('click', nextCard);
  get('return').addEventListener('click', home);
  get('choose-again').addEventListener('click', home);
  document.addEventListener('keydown', event => {
    if (round.hidden || stage !== 'choices' || !/^[1-4]$/.test(event.key)) return;
    event.preventDefault();
    options.children[Number(event.key) - 1].click();
  });
})();
