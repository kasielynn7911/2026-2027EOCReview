'use strict';

window.initTeacherActivityTiles = () => {
  const winter = document.querySelector('#winter-league');
  const race = document.querySelector('#tct-race');
  if (!winter || !race) return;
  const { cards, addContents, linkFor, thumbnailFor } = window.tomcatGameCards;

  const shelf = document.createElement('section');
  shelf.className = 'panel';
  shelf.innerHTML = '<div class="activity-toolbar"><h2>Games and activities</h2></div>' +
    '<ul class="activity-grid" aria-label="Games and activities"></ul><p class="activity-feedback" role="status"></p>';
  winter.before(shelf);
  const toolbar = shelf.querySelector('.activity-toolbar');
  const grid = shelf.querySelector('.activity-grid');
  const feedback = shelf.querySelector('.activity-feedback');
  const controls = document.createElement('div');
  controls.className = 'activity-controls';
  shelf.after(controls);

  const block = winter.querySelector('#winter-class');
  const mode = winter.querySelector('#winter-mode');
  const heading = winter.querySelector('h2');
  const winterStatus = winter.querySelector('#winter-status');
  const form = winter.querySelector('#winter-assignment');
  const post = form.closest('details');
  post.id = 'teacher-post-activity';
  post.classList.add('panel');
  form.before(Object.assign(document.createElement('h2'), { textContent: 'Post an activity' }));
  form.after(Object.assign(document.createElement('p'), { className: 'activity-status', role: 'status' }));
  new MutationObserver(() => { post.querySelector('.activity-status').textContent = winterStatus.textContent; })
    .observe(winterStatus, { childList: true });

  toolbar.append(block.closest('label'), winter.querySelector('#winter-link'));
  const oldSelector = mode.closest('.row');
  oldSelector.hidden = true;
  controls.append(winter, race, post);

  function tile(element, title, detail, image) {
    const item = document.createElement('li');
    element.className = 'activity-tile';
    addContents(element, title, detail, image);
    item.append(element);
    grid.append(item);
    return item;
  }

  const panels = [winter, race, post];
  const buttons = [];
  function select(button, panel, title, game) {
    const show = button.getAttribute('aria-expanded') !== 'true';
    for (const item of buttons) item.setAttribute('aria-expanded', String(show && item === button));
    for (const item of panels) {
      item.open = show && item === panel;
      item.hidden = !item.open;
    }
    if (show && game) {
      heading.textContent = title;
      mode.value = game;
      mode.dispatchEvent(new Event('change'));
    }
  }

  function addControl(title, detail, panel, game, image) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', panel.id);
    button.addEventListener('click', () => select(button, panel, title, game));
    buttons.push(button);
    tile(button, title, detail, image);
  }

  for (const option of mode.options) addControl(option.text, 'Game controls', winter, option.value, cards[option.value]?.image);
  addControl(cards.races.title, cards.races.detail, race, null, cards.races.image);
  const directGames = new Map();
  for (const [key, card] of Object.entries(cards)) {
    if (key === 'races' || [...mode.options].some(option => option.value === key)) continue;
    const link = document.createElement('a');
    link.href = linkFor(key, block.value);
    link.target = '_blank';
    link.rel = 'noopener';
    directGames.set(key, link);
    tile(link, card.title, card.detail, card.image);
  }
  addControl('Post an activity', 'Add a link to the class page', post);
  for (const panel of panels) { panel.open = false; panel.hidden = true; }

  let catalogRequest;
  async function loadCatalog() {
    catalogRequest?.abort();
    const request = new AbortController();
    catalogRequest = request;
    for (const item of grid.querySelectorAll('[data-posted-activity]')) item.remove();
    feedback.textContent = '';
    try {
      const response = await fetch('https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'catalog', block: Number(block.value) }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
      });
      if (!response.ok) throw Error();
      const { schedule } = await response.json();
      if (request.signal.aborted) return;
      for (const entry of schedule) {
        let url;
        try { url = new URL(entry.url, document.baseURI); } catch { continue; }
        if (!['http:', 'https:'].includes(url.protocol)) continue;
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener';
        const date = new Date(entry.date + 'T12:00:00Z');
        const label = Number.isNaN(date.valueOf()) ? 'Posted activity' :
          date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
        tile(link, entry.title, label, thumbnailFor(url)).dataset.postedActivity = '';
      }
    } catch {
      if (!request.signal.aborted) feedback.textContent = 'Posted activities could not be loaded.';
    }
  }

  block.addEventListener('change', () => {
    for (const [key, link] of directGames) link.href = linkFor(key, block.value);
    loadCatalog();
  });
  post.addEventListener('winter-activity-posted', event => {
    if (event.detail.block === block.value) loadCatalog();
  });
  loadCatalog();
};
