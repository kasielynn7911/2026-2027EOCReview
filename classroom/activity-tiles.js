'use strict';

window.initTeacherActivityTiles = ({ headers }) => {
  const groups=window.ClassTargets;
  const winter = document.querySelector('#winter-league');
  const race = document.querySelector('#tct-race');
  if (!winter || !race) return;
  const { cards, addContents, linkFor, thumbnailFor } = window.tomcatGameCards;
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api';

  const shelf = document.createElement('section');
  shelf.className = 'panel';
  shelf.innerHTML = '<div class="activity-toolbar"><h2>Games and activities</h2></div>' +
    '<ul class="activity-grid" aria-label="Games and activities"></ul><p class="activity-feedback" role="status"></p>';
  winter.before(shelf);
  const toolbar = shelf.querySelector('.activity-toolbar');
  const grid = shelf.querySelector('.activity-grid');
  const feedback = shelf.querySelector('.activity-feedback');
  const access = document.createElement('button');
  access.type = 'button';
  access.className = 'secondary';
  const accessStatus = Object.assign(document.createElement('span'), { className: 'muted', role: 'status' });
  let locked;
  let changing = false;
  function showAccess(value) {
    locked = value;
    access.disabled = typeof locked !== 'boolean' || changing;
    access.textContent = locked ? 'Unlock games' : 'Lock games';
    accessStatus.textContent = locked === true ? 'Games locked for this class' :
      locked === false ? 'Games open for this class' : 'Checking game access…';
  }
  showAccess();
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

  toolbar.append(block.closest('label'), access, accessStatus, winter.querySelector('#winter-link'));
  const oldSelector = mode.closest('.row');
  oldSelector.hidden = true;
  const skyline = document.createElement('details');
  skyline.id = 'skyline-focus';
  skyline.className = 'panel';
  const skylineSummary = document.createElement('summary');
  skylineSummary.textContent = 'Skyline Obby · Game controls';
  skyline.append(skylineSummary);
  controls.append(winter, skyline, race, post);
  window.initSkylineFocus?.({classSelect:block, headers, panel:skyline});
  const makeup = document.createElement('section');
  makeup.className = 'panel';
  makeup.innerHTML = '<h2>Make-up work</h2><p class="muted">Links posted here appear on this class’s student page.</p>' +
    '<ul class="activity-grid" aria-label="Posted make-up work"></ul><p class="makeup-empty"></p>';
  controls.after(makeup);
  const makeupGrid = makeup.querySelector('ul');
  const makeupEmpty = makeup.querySelector('.makeup-empty');
  window.initTeacherMakeupLog?.(makeup, block);

  const progressPanels = new Map();
  function tile(element, title, detail, image, list = grid, gameKey) {
    const item = document.createElement('li');
    element.className = 'activity-tile';
    addContents(element, title, detail, image);
    item.append(element);
    if (gameKey) {
      item.dataset.gameLock=gameKey;
      item.dataset.gameTitle=title;
      item.classList.add('game-with-progress');
      const details = document.createElement('details');
      details.className = 'game-progress';
      details.name = 'teacher-game-progress';
      const summary = document.createElement('summary');
      summary.textContent = 'Student progress';
      summary.setAttribute('aria-label', title + ' student progress');
      const content = document.createElement('div');
      content.className = 'game-progress-content';
      details.append(summary, content);
      item.append(details);
      progressPanels.set(gameKey, { details, content, summary });
      details.addEventListener('toggle', () => {
        if (details.open) for (const other of progressPanels.values()) {
          if (other.details !== details) other.details.open = false;
        }
      });
    }
    list.append(item);
    return item;
  }

  const panels = [winter, skyline, race, post];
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

  function addControl(title, detail, panel, game, image, progressKey = game) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', panel.id);
    button.addEventListener('click', () => select(button, panel, title, game));
    buttons.push(button);
    tile(button, title, detail, image, grid, progressKey);
  }

  for (const option of mode.options) addControl(option.text, 'Game controls', winter, option.value, cards[option.value]?.image);
  function openWinter() {
    const selected = buttons[mode.selectedIndex];
    if (selected.getAttribute('aria-expanded') !== 'true') selected.click();
    else winter.open = true;
  }
  document.querySelector('[data-winter-controls]')?.addEventListener('click', openWinter);
  addControl(cards.races.title, cards.races.detail, race, null, cards.races.image, 'races');
  addControl(cards.obby.title, 'Freeze, unfreeze, or open the game', skyline, null, cards.obby.image, 'obby');
  const skylineTile = buttons.at(-1);
  const directGames = new Map();
  for (const [key, card] of Object.entries(cards)) {
    if (key === 'races' || key === 'obby' || [...mode.options].some(option => option.value === key)) continue;
    const link = document.createElement('a');
    link.href = linkFor(key, block.value);
    link.target = '_blank';
    link.rel = 'noopener';
    directGames.set(key, link);
    tile(link, card.title, card.detail, card.image, grid, key);
  }
  addControl('Post an activity', 'Add a link to the class page', post);
  for (const panel of panels) { panel.open = false; panel.hidden = true; }
  if (location.hash === '#winter-league') openWinter();
  if (location.hash === '#skyline-focus') skylineTile.click();

  let catalogRequest;
  async function loadCatalog(keepFeedback=false) {
    catalogRequest?.abort();
    const request = new AbortController();
    catalogRequest = request;
    if(!keepFeedback)feedback.textContent = '';
    try {
      const catalogs=await Promise.all(groups.targets(block).map(async option=>{
        const response = await fetch(api, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'catalog', block: Number(option.value) }),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
        });
        if(!response.ok)throw Error();
        return {...await response.json(),label:option.text};
      }));
      const all=block.value==='all';
      const collect=key=>catalogs.flatMap(catalog=>(catalog[key]||[]).map(entry=>({...entry,
        title:all?entry.title+' · '+catalog.label:entry.title})));
      const schedule=collect('schedule'),makeup=collect('makeup'),gamesLocked=catalogs.every(catalog=>catalog.gamesLocked);
      if (request.signal.aborted) return;
      if (!changing) showAccess(gamesLocked);
      for (const item of grid.querySelectorAll('[data-posted-activity]')) item.remove();
      makeupGrid.replaceChildren();
      const renderPost = (entry, list) => {
        let url;
        try { url = new URL(entry.url, document.baseURI); } catch { return; }
        if (!['http:', 'https:'].includes(url.protocol)) return;
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener';
        const date = new Date(entry.date + 'T12:00:00Z');
        const label = Number.isNaN(date.valueOf()) ? 'Posted activity' :
          date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
        tile(link, entry.title, label, thumbnailFor(url), list).dataset.postedActivity = '';
      };
      for (const entry of schedule || []) renderPost(entry, grid);
      for (const entry of [...(makeup || [])].reverse()) renderPost(entry, makeupGrid);
      makeupEmpty.textContent = makeupGrid.children.length ? '' : 'No make-up work posted for this class.';
    } catch {
      if (!request.signal.aborted) {
        feedback.textContent = 'Posted activities could not be loaded.';
        if (locked === undefined) accessStatus.textContent = 'Game access could not be checked.';
      }
    }
  }

  block.addEventListener('change', () => {
    showAccess();
    for (const item of grid.querySelectorAll('[data-posted-activity]')) item.remove();
    makeupGrid.replaceChildren();
    makeupEmpty.textContent = 'Loading make-up work…';
    for (const [key, link] of directGames) {
      if(block.value==='all')link.removeAttribute('href');
      else link.href=linkFor(key,block.value);
    }
    loadCatalog();
  });
  access.addEventListener('click', async () => {
    if (typeof locked !== 'boolean' || changing) return;
    changing = true;
    const target = block.value;
    const desired = !locked;
    showAccess(locked);
    try {
      const outcome=await groups.apply(block,async value=>{
        const response=await fetch(api,{
          method:'POST',cache:'no-store',headers:headers(),signal:AbortSignal.timeout(8000),
          body:JSON.stringify({action:'teacher_section_lock',block:Number(value),locked:desired})
        });
        const data=await response.json();
        if(!response.ok||typeof data.gamesLocked!=='boolean')throw Error(data.error||'Game lock unavailable.');
      });
      if(block.value===target)showAccess(outcome.failed.length?undefined:desired);
      if(block.value===target)feedback.textContent=groups.summary(outcome,desired?'Locked games for':'Unlocked games for');
    } catch {
      feedback.textContent = 'The game lock could not be confirmed. Refresh and try again.';
      if (block.value === target) showAccess(undefined);
    } finally {
      changing = false;
      showAccess(locked);
      if (typeof locked !== 'boolean') loadCatalog(true);
    }
  });
  post.addEventListener('winter-activity-posted', event => {
    if (event.detail.block === block.value) loadCatalog();
  });
  loadCatalog();
  async function enableOnly(target){
    const response=await fetch(api,{method:'POST',headers:headers(),signal:AbortSignal.timeout(8000),
      body:JSON.stringify({action:'teacher_section_lock',block:Number(target),locked:false})});
    if(!response.ok)throw Error('Single-game mode was saved. Use Unlock games to release the class-wide lock.');
    if(block.value===target)showAccess(false);
  }
  return { block, progressPanels, controls, makeup, enableOnly, gameCards:grid };
};
