(() => {
  'use strict';
  const embeddedStudies = null;
  const panel = document.querySelector('#studies');
  const form = panel.querySelector('#study-access');
  const password = panel.querySelector('#study-key');
  const show = panel.querySelector('#study-show');
  const submit = form.querySelector('[type=submit]');
  const status = panel.querySelector('#study-status');
  const library = panel.querySelector('#study-library');
  const list = panel.querySelector('#study-list');
  const lock = panel.querySelector('#study-lock');
  const urls = [];
  let attempt = 0;
  let request;

  function lockLibrary() {
    // Avbryt även upplåsning som pågår när användaren stänger panelen.
    attempt++;
    request?.abort();
    request = undefined;
    while (urls.length) URL.revokeObjectURL(urls.pop());
    list.replaceChildren();
    library.hidden = true;
    form.hidden = false;
    password.value = '';
    password.type = 'password';
    show.textContent = 'Visa';
    status.textContent = '';
    submit.disabled = password.disabled = show.disabled = false;
  }

  function openPanel() {
    if (panel.open) return;
    lockLibrary();
    panel.showModal();
    panel.scrollTop = 0;
    password.focus();
  }
  document.querySelector('#rattsutredningar').addEventListener('click', openPanel);
  panel.querySelector('#study-close').onclick = () => panel.close();
  panel.addEventListener('close', lockLibrary);
  panel.addEventListener('click', event => {
    if (event.target === panel && event.clientX > panel.getBoundingClientRect().right) panel.close();
  });
  window.addEventListener('pagehide', () => {
    panel.close();
    lockLibrary();
  });
  lock.onclick = () => {
    lockLibrary();
    password.focus();
  };
  show.onclick = () => {
    const visible = password.type === 'text';
    password.type = visible ? 'password' : 'text';
    show.textContent = visible ? 'Visa' : 'Dölj';
    password.focus();
  };

  function bytes(data) {
    return Uint8Array.from(atob(data), c => c.charCodeAt(0));
  }
  async function loadBundle(signal) {
    if (embeddedStudies) return bytes(embeddedStudies);
    const response = await fetch('underlag.dat', {signal, cache: 'no-store'});
    if (!response.ok) throw new Error('load');
    return new Uint8Array(await response.arrayBuffer());
  }
  async function decrypt(bundle, material) {
    // TL01 | 16 byte salt | 12 byte IV | AES-GCM med autentiseringstagg.
    const header = bundle.subarray(0, 4);
    if (bundle.length < 48 || new TextDecoder().decode(header) !== 'TL01') throw new Error('format');
    const key = await crypto.subtle.deriveKey({
      name: 'PBKDF2', hash: 'SHA-256', iterations: 1200000, salt: bundle.subarray(4, 20)
    }, material, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
    const clear = await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: bundle.subarray(20, 32), additionalData: header
    }, key, bundle.subarray(32));
    return JSON.parse(new TextDecoder().decode(clear));
  }
  function entry(doc) {
    const li = document.createElement('li');
    const title = document.createElement('h3');
    const info = document.createElement('p');
    title.textContent = doc.title;
    info.textContent = doc.detail;
    const url = URL.createObjectURL(new Blob([bytes(doc.pdf)], {type: 'application/pdf'}));
    urls.push(url);
    const actions = document.createElement('div');
    actions.className = 'study-links';
    const read = document.createElement('a');
    read.href = url;
    read.target = '_blank';
    read.rel = 'noopener noreferrer';
    read.textContent = 'Öppna PDF';
    read.setAttribute('aria-label', 'Öppna PDF i ny flik, ' + doc.title);
    const save = document.createElement('a');
    save.href = url;
    save.download = doc.file;
    save.textContent = 'Hämta PDF';
    save.setAttribute('aria-label', 'Hämta PDF, ' + doc.title);
    actions.append(read, save);
    li.append(title, info, actions);
    return li;
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!window.crypto?.subtle) {
      password.value = '';
      status.textContent = 'Använd en modern webbläsare med stöd för Web Crypto via HTTPS eller offlinefilen.';
      return;
    }
    const current = ++attempt;
    request = new AbortController();
    const raw = new TextEncoder().encode(password.value);
    password.value = '';
    password.type = 'password';
    show.textContent = 'Visa';
    submit.disabled = password.disabled = show.disabled = true;
    status.textContent = 'Låser upp …';
    try {
      const [bundle, material] = await Promise.all([
        loadBundle(request.signal),
        crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey'])
      ]);
      if (current !== attempt) return;
      const documents = await decrypt(bundle, material);
      if (current !== attempt || !panel.open) return;
      list.replaceChildren(...documents.map(entry));
      status.textContent = '';
      form.hidden = true;
      library.hidden = false;
      list.querySelector('a').focus({preventScroll:true});
      panel.scrollTop = 0;
    } catch (error) {
      if (current !== attempt || !panel.open) return;
      lockLibrary();
      status.textContent = error.name === 'OperationError'
        ? 'Fel lösenord eller skadad fil. Försök igen.'
        : 'Det gick inte att läsa dokumenten. Ladda om sidan och försök igen.';
      password.focus();
    } finally {
      raw.fill(0);
    }
  };
  function openLinkedPanel() {
    if (location.hash === '#rattsutredningar') openPanel();
  }
  window.addEventListener('hashchange', openLinkedPanel);
  openLinkedPanel();
})();
