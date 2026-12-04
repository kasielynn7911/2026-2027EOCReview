'use strict';

(() => {
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api';
  const validBlocks = [1, 3, 4, 5];
  const script = document.currentScript;
  const selected = Number(new URLSearchParams(location.search).get('block'));

  function watch(initialBlock, onStatus) {
    let block;
    let generation = 0;
    let running = false;
    async function refresh() {
      if (running || !validBlocks.includes(block)) return;
      const request = ++generation;
      running = true;
      try {
        const response = await fetch(api, {
          method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'section_status', block }),
          signal: AbortSignal.timeout(6500),
        });
        if (!response.ok) throw Error();
        const status = await response.json();
        if (typeof status.gamesLocked !== 'boolean') throw Error();
        if (request === generation) onStatus(status.gamesLocked ? 'locked' : 'open');
      } catch {
        if (request === generation) onStatus('unavailable');
      } finally {
        if (request === generation) running = false;
      }
    }
    function setBlock(next) {
      if (block === next) return;
      generation++;
      running = false;
      block = next;
      onStatus(validBlocks.includes(block) ? 'checking' : 'class');
      refresh();
    }
    setBlock(initialBlock);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    setInterval(() => { if (!document.hidden) refresh(); }, 3000);
    return { setBlock, refresh };
  }

  window.tomcatClassLock = { watch };
  if (!script.hasAttribute('data-guard')) return;
  const copy = {
    checking: ['Checking game access', 'This game will open when access is confirmed.'],
    'game-locked': ['This game is locked','Return to your class page to see which games are open.'],
    paused: ['Game paused','Your teacher will resume the game when it is time.'],
    frozen: ['Your game is frozen','Ask your teacher to unfreeze your game.'],
    locked: ['Games are locked', 'Your teacher will unlock games when it’s time to play. You can still open assignments and make-up work.'],
    unavailable: ['Reconnecting to your class', 'The game will reopen when we can confirm game access.'],
    class: ['Open your class link', 'Choose your class in Clever before opening a game.'],
  };
  const main = document.querySelector('main');
  const dialog = document.createElement('dialog');
  const name = document.createElement('h2'), note = document.createElement('p');
  const back = document.createElement('a');
  dialog.className = 'class-game-lock';
  name.id = 'class-game-lock-title';
  note.id = 'class-game-lock-description';
  dialog.setAttribute('aria-labelledby', name.id);
  dialog.setAttribute('aria-describedby', note.id);
  back.textContent = 'Back to class work';
  dialog.append(name, note, back);
  document.body.append(dialog);
  dialog.addEventListener('cancel', event => event.preventDefault());
  const base = new URL('./', script.src);
  const initial = validBlocks.includes(selected) ? selected : script.dataset.guard === 'race' ? 5 : 1;
  let currentState;
  let activeBlock = initial;
  function display(status) {
    if (status === currentState) return;
    currentState = status;
    const blocked = status !== 'open';
    main.inert = blocked;
    if(document.documentElement.dataset.studentAccess==='required'){dialog.close();return;}
    if (blocked) {
      [name.textContent, note.textContent] = copy[status];
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) dialog.close();
  }
  let classState='checking',gameState=window.ClassroomGames?'checking':'open';
  const redraw=()=>display(classState==='open'?gameState:classState);
  const watcher=watch(initial,status=>{classState=status;redraw();});
  const controls=window.ClassroomGames?.guard(initial,status=>{gameState=status;redraw();});
  const setLink = () => { back.href = new URL('?block=' + activeBlock, base); };
  setLink();
  window.tomcatPlayGate = {
    blocked: () => Boolean(document.documentElement.dataset.studentAccess==='required') || currentState !== 'open' || Boolean(window.tomcatFocus?.blocked()),
    setBlock(value) {
      const numeric = Number(value);
      activeBlock = numeric === 0 ? 5 : numeric;
      setLink();
      watcher.setBlock(activeBlock);
      controls?.setBlock(activeBlock);
    },
    locked(value) {
      this.setBlock(value);
      classState='locked';redraw();
    },
  };
})();
