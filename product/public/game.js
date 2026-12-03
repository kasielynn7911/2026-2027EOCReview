'use strict';

const questions = [...document.querySelectorAll('.question')];
const progress = document.querySelector('#game-progress');
const meter = document.querySelector('#game-meter');
const previous = document.querySelector('#previous-shot');
const next = document.querySelector('#next-shot');
const finish = document.querySelector('#submit-practice');
let shot = 0;

function display() {
  questions.forEach((question, index) => { question.hidden = index !== shot; });
  previous.disabled = shot === 0;
  next.hidden = shot === questions.length - 1;
  next.disabled = !questions[shot].querySelector('input:checked');
  finish.hidden = shot !== questions.length - 1;
  meter.value = questions.filter(question => question.querySelector('input:checked')).length;
  progress.textContent = 'Free throw ' + (shot + 1) + ' of ' + questions.length;
}

function move(direction) {
  shot += direction;
  display();
  questions[shot].querySelector('input').focus();
}

document.querySelector('.game-nav').hidden = false;
previous.addEventListener('click', () => move(-1));
next.addEventListener('click', () => { window.levelUpReview?.record(shot); move(1); });
for (const question of questions) question.addEventListener('change', display);
document.querySelector('.practice').addEventListener('invalid', event => {
  const index = questions.indexOf(event.target.closest('.question'));
  if (index < 0 || index === shot) return;
  shot = index;
  display();
}, true);
display();
