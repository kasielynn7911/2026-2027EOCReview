'use strict';

const practice = document.querySelector('.practice');
const notice = document.createElement('p');
notice.className = 'notice';
notice.setAttribute('role', 'status');
notice.hidden = true;
practice.before(notice);
const classURL = location.pathname.split('/').slice(0,3).join('/');
let checking = false;

async function refreshAccess() {
  if (checking || document.hidden) return;
  checking = true;
  let message = '';
  try {
    const response = await fetch(classURL+'?gameAccess=1', {
      cache:'no-store', signal:AbortSignal.timeout(6500),
    });
    if (!response.ok) throw Error();
    const data = await response.json();
    if (data.locked) message = 'Games are locked for this class. Your activity will stay here until the teacher unlocks games.';
  } catch {
    message = 'Checking with your class. Game access will resume when the connection returns.';
  } finally {
    checking = false;
    practice.inert = Boolean(message);
    notice.hidden = !message;
    notice.textContent = message;
  }
}
refreshAccess();
setInterval(refreshAccess,3000);
document.addEventListener('visibilitychange',refreshAccess);
