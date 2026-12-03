(() => {
  'use strict';

  const storageKey = 'tomcat-ms-young-appearance-v1';
  const defaults = {
    accent: '#49216d', secondary: '#087c84', background: '#f6f4fa',
    pattern: 'none', font: 'system-ui', zoom: '100', image: '', fontFile: '',
  };
  const colors = ['accent', 'secondary', 'background'];
  const form = document.querySelector('#appearance-form');
  const fields = form.elements;
  const status = document.querySelector('#appearance-status');
  const banner = document.querySelector('#dashboard-banner');
  const root = document.documentElement;
  const fontRule = document.createElement('style');
  document.head.append(fontRule);
  const hex = /^#[a-f0-9]{6}$/i;
  const imageData = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i;
  const fontData = /^data:font\/woff2;base64,[a-z0-9+/]+={0,2}$/i;
  let settings = { ...defaults };
  let saving = false;

  function foreground(color) {
    const rgb = color.slice(1).match(/../g).map(component => parseInt(component, 16) / 255);
    const linear = rgb.map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
    const luminance = .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
    return luminance > .179 ? '#000' : '#fff';
  }

  function apply() {
    root.dataset.teacherPattern = settings.pattern;
    for (const name of colors) {
      root.style.setProperty('--teacher-' + name, settings[name]);
      fields[name].value = settings[name];
      document.querySelector('#teacher-' + name).value = settings[name];
    }
    root.style.setProperty('--teacher-accent-text', foreground(settings.accent));
    root.style.setProperty('--teacher-secondary-text', foreground(settings.secondary));
    root.style.setProperty('--teacher-zoom', Number(settings.zoom) / 100);
    const generic = ['system-ui', 'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy'].includes(settings.font);
    const family = generic ? settings.font : JSON.stringify(settings.font);
    fontRule.textContent = settings.fontFile ?
      '@font-face{font-family:TeacherUploaded;src:url(' + settings.fontFile + ') format("woff2");font-display:swap}' : '';
    root.style.setProperty('--teacher-font', (settings.fontFile ? 'TeacherUploaded,' : '') + family + ',system-ui,sans-serif');
    if (settings.image) banner.src = settings.image;
    else banner.removeAttribute('src');
    banner.hidden = !settings.image;
    for (const name of ['pattern', 'font', 'zoom']) fields[name].value = settings[name];
    fields.image.value = '';
    fields.fontFile.value = '';
    fields.removeImage.checked = false;
    fields.removeFont.checked = false;
  }

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    for (const name of colors) if (hex.test(saved[name] || '')) settings[name] = saved[name];
    for (const name of ['pattern', 'zoom']) {
      if (Array.from(fields[name].options).some(option => option.value === saved[name])) settings[name] = saved[name];
    }
    if (typeof saved.font === 'string' && saved.font.length > 0 && saved.font.length <= 80) settings.font = saved.font;
    if (imageData.test(saved.image || '')) settings.image = saved.image;
    if (fontData.test(saved.fontFile || '')) settings.fontFile = saved.fontFile;
  } catch {
    status.textContent = 'Saved appearance could not be loaded.';
  }
  apply();

  function read(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(String(reader.result)), { once: true });
      reader.addEventListener('error', () => reject(Error('The file could not be opened.')), { once: true });
      reader.readAsDataURL(file);
    });
  }

  function save(next, message) {
    settings = next;
    apply();
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
      status.textContent = message;
    } catch {
      status.textContent = 'Appearance applied for this visit. This browser did not save it.';
    }
  }

  for (const name of colors) {
    const picker = document.querySelector('#teacher-' + name);
    picker.addEventListener('input', () => { fields[name].value = picker.value; });
    fields[name].addEventListener('input', () => {
      if (hex.test(fields[name].value)) picker.value = fields[name].value;
    });
  }
  for (const button of form.querySelectorAll('[data-zoom-step]')) {
    button.addEventListener('click', () => {
      if (saving) return;
      const zoom = fields.zoom;
      zoom.selectedIndex = Math.min(zoom.options.length - 1, Math.max(0, zoom.selectedIndex + Number(button.dataset.zoomStep)));
      form.requestSubmit();
    });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    try {
      const next = { ...settings };
      for (const name of [...colors, 'pattern', 'font', 'zoom']) next[name] = fields[name].value.trim() || defaults[name];
      const image = fields.image.files[0];
      const font = fields.fontFile.files[0];
      if ([image, font].some(file => file && file.size > 750_000)) throw Error('Choose files under 750 KB each.');
      if (image) {
        next.image = await read(image);
        if (!imageData.test(next.image)) throw Error('Choose a PNG, JPG or WebP banner.');
        const preview = new Image();
        preview.src = next.image;
        await preview.decode().catch(() => {
          throw Error('The banner could not be opened.');
        });
      } else if (fields.removeImage.checked) next.image = '';
      if (font) {
        if (!/\.woff2$/i.test(font.name)) throw Error('Choose a WOFF2 font file.');
        next.fontFile = 'data:font/woff2;base64,' + (await read(font)).split(',')[1];
        const face = new FontFace('TeacherUploadCheck', 'url(' + next.fontFile + ')');
        await face.load().catch(() => { throw Error('The font file could not be opened.'); });
      } else if (fields.removeFont.checked) next.fontFile = '';
      save(next, 'Appearance saved on this device.');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      saving = false;
    }
  });

  document.querySelector('#reset-appearance').addEventListener('click', () => {
    if (!saving) save({ ...defaults }, 'Default appearance restored.');
  });
})();
