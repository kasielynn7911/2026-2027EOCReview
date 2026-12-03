'use strict';

const classFilter = document.querySelector('#class-filter');
classFilter?.addEventListener('change', () => {
  for (const card of document.querySelectorAll('[data-class]')) {
    card.hidden = Boolean(classFilter.value) && card.dataset.class !== classFilter.value;
  }
});

for (const section of document.querySelectorAll('[data-result-section]')) {
  const key = 'eoc-result-section:' + location.pathname + ':' + section.dataset.resultSection;
  try { section.open = sessionStorage.getItem(key) === 'open'; } catch {}
  section.addEventListener('toggle', () => {
    try { sessionStorage.setItem(key, section.open ? 'open' : 'closed'); } catch {}
  });
}

const focusPanels = [...document.querySelectorAll('[data-live-focus]')];
if (focusPanels.length) {
  let refreshing = false;
  const canUpdate = panel => !panel.contains(document.activeElement) && !panel.querySelector('details[open]');
  window.setInterval(async () => {
    if (document.hidden || refreshing || !focusPanels.some(canUpdate)) return;
    refreshing = true;
    try {
      const response = await fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      if (!response.ok) return;
      const content = new DOMParser().parseFromString(await response.text(), 'text/html');
      for (const panel of focusPanels) {
        const updated = content.querySelector('[data-live-focus="' + panel.dataset.liveFocus + '"]');
        if (updated && canUpdate(panel) && updated.innerHTML !== panel.innerHTML) {
          panel.replaceChildren(...updated.childNodes);
        }
      }
    } catch {
      // Preserve the last activity view during a connection interruption.
    } finally {
      refreshing = false;
    }
  }, 5000);
}

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const input = button.closest('article').querySelector('[data-link]');
    const status = button.nextElementSibling;
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = 'Copied';
    } catch {
      input.select();
      status.textContent = 'Copy the selected link.';
    }
  });
}

const theme = document.querySelector('[data-theme]');
if (theme) {
  for (const color of theme.querySelectorAll('[data-color]')) {
    const text = theme.elements[color.dataset.color];
    color.addEventListener('input', () => { text.value = color.value; });
    text.addEventListener('input', () => {
      if (/^#[0-9a-f]{6}$/i.test(text.value)) color.value = text.value;
    });
  }
  const zoom = theme.elements.zoom;
  for (const button of theme.querySelectorAll('[data-zoom]')) {
    button.addEventListener('click', () => {
      zoom.selectedIndex = Math.max(0, Math.min(zoom.options.length - 1, zoom.selectedIndex + Number(button.dataset.zoom)));
      theme.requestSubmit();
    });
  }
  function encode(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  theme.addEventListener('submit', async event => {
    event.preventDefault();
    const status = theme.querySelector('[data-theme-status]');
    const files = [...theme.querySelectorAll('[data-upload]')];
    try {
      for (const input of files) {
        const file = input.files[0];
        if (file && file.size > 750_000) throw Error('Choose files under 750 KB each.');
        theme.elements[input.dataset.upload].value = file ? await encode(file) : '';
      }
      HTMLFormElement.prototype.submit.call(theme);
    } catch (error) {
      status.textContent = error.message || 'Could not read the file.';
    }
  });
}

for (const log of document.querySelectorAll('[data-makeup-local]')) {
  window.initTeacherMakeupLog?.(log, log.dataset.makeupLocal);
}
window.initTeacherClassHelp?.({ headers: () => ({}), signedIn: () => true });
