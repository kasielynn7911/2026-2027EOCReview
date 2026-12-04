'use strict';
(() => {
  const script = document.currentScript;
  const activity = script.dataset.focusActivity;
  const confirmFocusLoss = script.hasAttribute('data-confirm-focus-loss');
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api';
  const dialog = document.createElement('dialog');
  const heading = document.createElement('h2');
  const message = document.createElement('p');
  heading.id = 'classroom-focus-title';
  dialog.className = 'class-game-lock';
  dialog.setAttribute('aria-labelledby', heading.id);
  dialog.append(heading, message);
  document.body.append(dialog);
  dialog.addEventListener('cancel', event => event.preventDefault());
  let session, sending, blurTimer, automatic = true, awayNotified = false;
  const memory = new Map();
  const read = key => {
    try { return localStorage.getItem(key) ?? memory.get(key); }
    catch { return memory.get(key); }
  };
  function write(key, value) {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {}
  }

  function draw() {
    const paused = Boolean(session && (session.pending || session.paused || session.connecting));
    if (!paused) {
      dialog.close();
      return;
    }
    heading.textContent = session.connecting && !session.pending ? 'Connecting to Tomcat Focus' : 'Your work is paused';
    message.textContent = session.connecting && !session.pending ? 'The activity will open when it connects to your class.' :
      session.pending ? 'This page lost focus. Reconnecting to your teacher’s dashboard…' :
      session.reason === 'away' ? 'This page lost focus. Ask your teacher to resume your work.' :
      'Your teacher paused your work. Ask your teacher to resume.';
    if (!dialog.open) dialog.showModal();
  }

  const request = (person, departure) => ({
    action: departure ? 'focus_depart' : 'focus_presence',
    block: person.block, token: person.token, name: person.name, activity: person.activity,
    ...(departure ? {departure} : {})
  });

  async function sync() {
    if (!session || sending === session || document.hidden) return;
    const person = session;
    const departure = person.pending;
    sending = person;
    try {
      const reply = await fetch(api, {
        method:'POST', cache:'no-store', keepalive:Boolean(departure), signal:AbortSignal.timeout(6500),
        headers:{'Content-Type':'text/plain'}, body:JSON.stringify(request(person, departure))
      });
      if (!reply.ok) return;
      const data = await reply.json();
      if (session !== person || person.pending !== departure || data.revision < person.revision) return;
      if (departure && data.ack === departure) {
        person.pending = null;
        if (read(person.pendingKey) === departure) write(person.pendingKey, null);
      }
      person.connecting = false;
      person.paused = data.paused === true;
      person.reason = data.reason;
      person.revision = data.revision;
      draw();
    } catch {
      // Keep the pause in place and retry when this page reconnects.
    } finally {
      if (sending === person) sending = null;
    }
  }

  function away() {
    clearTimeout(blurTimer);
    const person = session;
    if (!person || !automatic) return;
    const alreadyPaused = person.pending || person.paused;
    if(!alreadyPaused)person.pending=crypto.randomUUID();
    if(!awayNotified){
      awayNotified=true;
      document.dispatchEvent(new Event('tomcat-focus-departure'));
    }
    if(alreadyPaused)return;
    write(person.pendingKey, person.pending);
    const body = JSON.stringify(request(person, person.pending));
    if (!navigator.sendBeacon?.(api, body)) {
      fetch(api, {method:'POST',keepalive:true,headers:{'Content-Type':'text/plain'},body}).catch(()=>{});
    }
    draw();
    void sync();
  }

  function start(name, block, label = activity) {
    if (window.tomcatStudent?.signInRequired()) return;
    if (typeof name !== 'string' || !name.trim() || ![1,3,4,5].includes(Number(block))) return;
    const clean = name.trim().normalize('NFC');
    const key = 'tomcat-focus:' + block + ':' + clean.toLowerCase();
    if (session?.key === key && session.activity === label) return;
    const token = read(key) || crypto.randomUUID();
    const pendingKey = key + ':departure';
    write(key, token);
    awayNotified=false;
    session = {key, token, pendingKey, pending:read(pendingKey), block:Number(block), name:clean,
      activity:label, paused:false, reason:'', revision:0, connecting:true};
    draw();
    void sync();
  }

  function back(){
    clearTimeout(blurTimer);
    if(!document.hidden&&document.hasFocus())awayNotified=false;
    void sync();
  }
  document.addEventListener('visibilitychange', () => document.hidden ? away() : back());
  window.addEventListener('blur', event => {
    if (!confirmFocusLoss) {
      away();
      return;
    }
    if (event.target !== window || !session || !automatic) return;
    const person = session;
    clearTimeout(blurTimer);
    // Moving between the course and its question dialog can briefly shift focus.
    blurTimer = setTimeout(() => {
      if (session === person && (document.hidden || !document.hasFocus())) away();
    }, 350);
  });
  window.addEventListener('focus', back);
  window.addEventListener('pagehide', away);
  window.addEventListener('pageshow', () => void sync());
  window.addEventListener('online', () => void sync());
  window.addEventListener('storage', event => {
    if (!session || event.key !== session.pendingKey) return;
    session.pending = event.newValue;
    if (!event.newValue) session.connecting = true;
    draw();
    void sync();
  });
  setInterval(() => void sync(), 2200);
  window.tomcatFocus = {
    start,
    active: () => Boolean(session),
    blocked: () => Boolean(session && (session.pending || session.paused)),
    setAutomatic: enabled => { automatic = enabled; },
    finish() { session = null; draw(); }
  };
})();
