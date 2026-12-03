'use strict';

const practice = document.querySelector('.practice');
const nickname = practice.elements.nickname;
const receipt = practice.elements.receipt;
const dialog = document.querySelector('#review-focus');
const status = document.querySelector('#focus-status');
const sessionKey = 'eoc-test:' + location.pathname;
const activityURL = location.pathname + '?activity=1';
let queue = Promise.resolve();
let pendingDeparture = false;
let submitting = false;

try {
  const saved = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
  if (saved && !nickname.value) {
    nickname.value = saved.nickname;
    receipt.value = saved.receipt;
    for (const [name, value] of Object.entries(saved.answers)) {
      const group = practice.elements.namedItem(name);
      if (group) group.value = value;
    }
  }
} catch {
  // The test can still be submitted when browser storage is disabled.
}

function sendActivity(departed = false) {
  const values = new URLSearchParams(new FormData(practice));
  if (!nickname.value.trim() || submitting) return;
  pendingDeparture ||= departed;
  if (departed && !dialog.open) dialog.showModal();
  try {
    sessionStorage.setItem(sessionKey, JSON.stringify({
      nickname: nickname.value,
      receipt: receipt.value,
      answers: Object.fromEntries([...values].filter(([key]) => key.startsWith('answer-'))),
    }));
  } catch {}
  queue = queue.then(async () => {
    const sendDeparture = pendingDeparture;
    values.set('departed', sendDeparture ? '1' : '0');
    try {
      const response = await fetch(activityURL, {
        method: 'POST', body: values, keepalive: sendDeparture, signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw Error();
      const body = await response.json();
      if (sendDeparture) pendingDeparture = false;
      if (body.paused || pendingDeparture) {
        status.textContent = 'Waiting for your teacher to resume.';
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) dialog.close();
    } catch {
      if (dialog.open) status.textContent = 'Reconnecting to your teacher’s dashboard…';
    }
  });
}

dialog.addEventListener('cancel', event => event.preventDefault());
practice.addEventListener('change', () => sendActivity());
practice.addEventListener('submit', () => {
  submitting = true;
  try { sessionStorage.removeItem(sessionKey); } catch {}
});
document.addEventListener('visibilitychange', () => sendActivity(document.hidden && Boolean(practice.querySelector('input:checked'))));
window.setInterval(() => { if (!document.hidden) sendActivity(); }, 3000);
sendActivity();
