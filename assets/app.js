(() => {
  'use strict';

  const FEATURE_LABELS = {
    triggers: 'Adaptive triggers',
    haptics: 'Haptics',
    rumble: 'Rumble',
    lights: 'Lightbar',
  };
  const ECOSYSTEM_LABELS = { DSX: 'DSX Mod System', 'Raw HID': 'Raw HID', Other: 'Other' };
  const LINK_LABELS = { home: 'Mod page', source: 'Source', releases: 'Releases', nexusmods: 'NexusMods' };

  const VIEW_KEY = 'dualsense-pc-mods:view';
  const THEME_KEY = 'dualsense-pc-mods:theme';
  const VIEWS = ['grid', 'list'];
  const SORTS = ['game', 'featured', 'name', 'updated'];
  const STATUSES = ['active', 'archived'];
  const ECOSYSTEMS = ['DSX', 'Raw HID', 'Other'];
  const SKELETON_COUNT = 8;
  const NEW_DAYS = 7;
  const UPDATED_DAYS = 30;

  const $ = (sel) => document.querySelector(sel);
  const grid = $('#grid');
  const empty = $('#empty');
  const count = $('#count');
  const search = $('#search');
  const gameSel = $('#game');
  const ecoSel = $('#ecosystem');
  const statusSel = $('#status');
  const sortSel = $('#sort');
  const resetBtn = $('#reset');
  const viewGridBtn = $('#view-grid');
  const viewListBtn = $('#view-list');
  const themeToggleBtn = $('#theme-toggle');
  const featureBoxes = Array.from(document.querySelectorAll('.features input[type="checkbox"]'));

  let mods = [];
  let loading = true;
  let initialized = false;
  let view = readView();

  function readView() {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      return VIEWS.includes(saved) ? saved : 'grid';
    } catch (_) {
      return 'grid';
    }
  }

  function saveView(value) {
    try {
      localStorage.setItem(VIEW_KEY, value);
    } catch (_) {
      // Storage can be blocked (private mode, file://); the toggle still works.
    }
  }

  function readTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' || saved === 'dark' ? saved : '';
    } catch (_) {
      return '';
    }
  }

  function prefersDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function effectiveTheme() {
    const explicit = document.documentElement.dataset.theme;
    if (explicit === 'light' || explicit === 'dark') return explicit;
    return prefersDark() ? 'dark' : 'light';
  }

  function updateThemeButton() {
    const dark = effectiveTheme() === 'dark';
    const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
    themeToggleBtn.title = label;
    themeToggleBtn.setAttribute('aria-label', label);
  }

  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    updateThemeButton();
  }

  function toggleTheme() {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {
      // Storage can be blocked; the theme still applies for this page view.
    }
    applyTheme(next);
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const child of [].concat(children)) {
      if (child === null || child === undefined) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function initials(mod) {
    const game = mod.games[0] || mod.name;
    const words = game.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || mod.name[0].toUpperCase();
  }

  function coverNode(mod) {
    const wrap = el('div', { class: 'cover' });
    if (mod.cover) {
      wrap.classList.add('is-loading');
      const img = el('img', { src: mod.cover, alt: `${mod.name} cover`, loading: 'lazy', decoding: 'async' });
      img.addEventListener('load', () => {
        // Covers narrower than 3:2 (portrait, square, 4:3) would lose their
        // top under object-fit: cover; show the full image with side bars.
        if (img.naturalWidth / img.naturalHeight < 1.5) wrap.classList.add('is-tall');
        img.classList.add('loaded');
        wrap.classList.remove('is-loading');
      });
      img.addEventListener('error', () => {
        img.remove();
        wrap.classList.remove('is-loading');
      });
      wrap.append(img);
    }
    wrap.append(el('span', { class: 'initials', text: initials(mod) }));
    return wrap;
  }

  function skeletonCard() {
    return el('article', { class: 'card sk-card skeleton', 'aria-hidden': 'true' }, [
      el('div', { class: 'cover sk-cover' }, [el('span', { class: 'sk-block' })]),
      el('div', { class: 'card-body' }, [
        el('div', { class: 'card-head' }, [
          el('span', { class: 'sk-block sk-title' }),
          el('span', { class: 'sk-block sk-badge' }),
        ]),
        el('span', { class: 'sk-block sk-line sk-short' }),
        el('div', { class: 'sk-row' }, [
          el('span', { class: 'sk-block sk-chip' }),
          el('span', { class: 'sk-block sk-chip' }),
        ]),
        el('span', { class: 'sk-block sk-line sk-mid' }),
        el('span', { class: 'sk-block sk-line sk-mid' }),
        el('div', { class: 'sk-row' }, [
          el('span', { class: 'sk-block sk-feat' }),
          el('span', { class: 'sk-block sk-feat' }),
        ]),
        el('div', { class: 'sk-links' }, [
          el('span', { class: 'sk-block' }),
          el('span', { class: 'sk-block' }),
        ]),
      ]),
    ]);
  }

  function skeletonListRow() {
    return el('article', { class: 'list-row sk-list-row skeleton', 'aria-hidden': 'true' }, [
      el('div', { class: 'list-main' }, [
        el('div', { class: 'list-head' }, [
          el('div', { class: 'list-title' }, [
            el('span', { class: 'sk-block sk-game' }),
            el('span', { class: 'sk-block sk-mod' }),
          ]),
          el('span', { class: 'sk-block sk-badge' }),
        ]),
        el('div', { class: 'list-meta' }, [el('span', { class: 'sk-block sk-line sk-short' })]),
        el('span', { class: 'sk-block sk-line sk-mid' }),
        el('span', { class: 'sk-block sk-line sk-short' }),
      ]),
      el('div', { class: 'links list-links sk-links' }, [
        el('span', { class: 'sk-block' }),
        el('span', { class: 'sk-block' }),
      ]),
    ]);
  }

  function renderSkeleton() {
    const make = view === 'list' ? skeletonListRow : skeletonCard;
    grid.replaceChildren(...Array.from({ length: SKELETON_COUNT }, make));
  }

  function setView(next, persist) {
    view = VIEWS.includes(next) ? next : 'grid';
    grid.classList.toggle('view-list', view === 'list');
    viewGridBtn.setAttribute('aria-pressed', String(view === 'grid'));
    viewListBtn.setAttribute('aria-pressed', String(view === 'list'));
    if (persist) saveView(view);
    if (loading) renderSkeleton();
    else if (initialized) render();
  }

  function linkNode(key, url) {
    const label = LINK_LABELS[key] || key;
    return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: `${label} ↗` });
  }

  function recencyBadge(mod) {
    if (!mod.updated) return null;
    const t = Date.parse(`${mod.updated}T00:00:00Z`);
    if (!Number.isFinite(t)) return null;
    const days = Math.floor((Date.now() - t) / 86400000);
    const title = `Updated ${mod.updated}`;
    if (days <= NEW_DAYS) return el('span', { class: 'badge badge-new', text: 'New', title });
    if (days <= UPDATED_DAYS) return el('span', { class: 'badge badge-updated', text: 'Updated', title });
    return null;
  }

  function descriptionNodes(text) {
    const nodes = [];
    let list = null;
    const flush = () => {
      if (list) {
        nodes.push(list);
        list = null;
      }
    };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) {
        flush();
        continue;
      }
      if (/^[-*•]\s+/.test(line)) {
        list = list || el('ul', { class: 'modal-list' });
        list.append(el('li', { text: line.replace(/^[-*•]\s+/, '') }));
        continue;
      }
      flush();
      nodes.push(el('p', { text: line }));
    }
    flush();
    return nodes;
  }

  let dialog = null;
  let dialogTrigger = null;

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = el('dialog', { class: 'modal', 'aria-labelledby': 'modal-title' });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (dialogTrigger && typeof dialogTrigger.focus === 'function') dialogTrigger.focus();
      dialogTrigger = null;
    });
    document.body.append(dialog);
    return dialog;
  }

  function openDetails(mod, trigger) {
    const d = ensureDialog();
    dialogTrigger = trigger || null;

    const closeBtn = el('button', {
      type: 'button',
      class: 'modal-close',
      'aria-label': 'Close details',
      text: '×',
    });
    closeBtn.addEventListener('click', () => d.close());

    const authorParts = ['by '];
    if (mod.author.url) {
      authorParts.push(el('a', { href: mod.author.url, target: '_blank', rel: 'noopener noreferrer', text: mod.author.name }));
    } else {
      authorParts.push(mod.author.name);
    }

    const meta = el('dl', { class: 'modal-meta' });
    const addMeta = (label, value) => {
      if (!value) return;
      meta.append(el('dt', { text: label }), el('dd', { text: value }));
    };
    addMeta('Features', mod.features.map((f) => FEATURE_LABELS[f] || f).join(', '));
    addMeta('Requires', mod.requires && mod.requires.length ? mod.requires.join(' · ') : '');
    addMeta('License', mod.license || '');
    addMeta('Updated', mod.updated || '');

    const links = el('div', { class: 'links modal-links' }, [
      ...Object.entries(mod.links).map(([key, url]) => linkNode(key, url)),
      copyLinkNode(mod),
    ]);

    const content = el('div', { class: 'modal-content' }, [
      el('div', { class: 'modal-badges' }, [
        el('span', {
          class: `badge eco-${mod.ecosystem}`,
          text: ECOSYSTEM_LABELS[mod.ecosystem] || mod.ecosystem,
        }),
        recencyBadge(mod),
        mod.status === 'archived' ? el('span', { class: 'badge archived', text: 'Archived' }) : null,
      ]),
      el('h2', { id: 'modal-title', text: mod.name }),
      el('p', { class: 'author' }, authorParts),
      el('div', { class: 'chips' }, mod.games.map((g) => el('span', { class: 'chip', text: g }))),
      el('p', { class: 'modal-summary', text: mod.summary }),
      el('div', { class: 'modal-description' }, descriptionNodes(mod.description)),
      meta,
      links,
    ]);

    const scroll = el('div', { class: 'modal-scroll' }, [coverNode(mod), content]);
    d.replaceChildren(closeBtn, scroll);
    if (typeof d.showModal === 'function') {
      if (!d.open) d.showModal();
    } else {
      d.setAttribute('open', '');
    }
    scroll.scrollTop = 0;
  }

  function detailsButton(mod) {
    const btn = el('button', { type: 'button', class: 'link-btn', text: 'Details', title: `More about ${mod.name}` });
    btn.addEventListener('click', () => openDetails(mod, btn));
    return btn;
  }

  function copyLinkNode(mod) {
    const btn = el('button', {
      type: 'button',
      class: 'link-btn',
      text: 'Copy link',
      title: 'Copy a direct link to this mod',
    });
    btn.addEventListener('click', async () => {
      const hash = `#mod-${mod.id}`;
      const url = `${location.origin}${location.pathname}${location.search}${hash}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch (_) {
        window.prompt('Copy this link:', url);
        return;
      }
      btn.textContent = 'Copied ✓';
      try {
        if (location.hash !== hash) history.replaceState(null, '', url);
      } catch (_) {}
      setTimeout(() => { btn.textContent = 'Copy link'; }, 1500);
    });
    return btn;
  }

  function cardNode(mod) {
    const head = el('div', { class: 'card-head' }, [
      el('h3', { text: mod.name }),
      el('span', { class: 'card-badges' }, [
        el('span', {
          class: `badge eco-${mod.ecosystem}`,
          text: ECOSYSTEM_LABELS[mod.ecosystem] || mod.ecosystem,
        }),
        recencyBadge(mod),
      ]),
    ]);
    const authorParts = ['by '];
    if (mod.author.url) {
      authorParts.push(el('a', { href: mod.author.url, target: '_blank', rel: 'noopener noreferrer', text: mod.author.name }));
    } else {
      authorParts.push(mod.author.name);
    }
    const author = el('p', { class: 'author' }, authorParts);

    const chips = el('div', { class: 'chips' }, mod.games.map((g) => el('span', { class: 'chip', text: g })));

    const feats = el(
      'div',
      { class: 'feat-row' },
      mod.features.map((f) => el('span', { class: 'feat', text: FEATURE_LABELS[f] || f })),
    );

    const bodyChildren = [head, author, chips, el('p', { class: 'summary', text: mod.summary }), feats];

    if (mod.requires && mod.requires.length) {
      bodyChildren.push(
        el('p', { class: 'requires' }, [el('strong', { text: 'Requires: ' }), mod.requires.join(' · ')]),
      );
    }
    if (mod.status === 'archived') {
      bodyChildren.push(el('p', { class: 'requires', text: 'Archived project — kept for reference.' }));
    }

    const links = el('div', { class: 'links' }, [
      ...Object.entries(mod.links).map(([key, url]) => linkNode(key, url)),
      detailsButton(mod),
      copyLinkNode(mod),
    ]);
    bodyChildren.push(links);

    const cover = coverNode(mod);
    cover.classList.add('is-clickable');
    cover.setAttribute('role', 'button');
    cover.setAttribute('tabindex', '0');
    cover.setAttribute('aria-label', `Open details for ${mod.name}`);
    const open = () => openDetails(mod, cover);
    cover.addEventListener('click', open);
    cover.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });

    return el('article', { class: 'card', id: `mod-${mod.id}`, dataset: { id: mod.id } }, [
      cover,
      el('div', { class: 'card-body' }, bodyChildren),
    ]);
  }

  function authorNode(mod) {
    if (mod.author.url) {
      return el('a', { href: mod.author.url, target: '_blank', rel: 'noopener noreferrer', text: mod.author.name });
    }
    return mod.author.name;
  }

  // Compact list row: no cover image. Game name, mod name, author, features and links.
  function listRowNode(mod) {
    const head = el('div', { class: 'list-head' }, [
      el('h3', { class: 'list-title' }, [
        el('span', { class: 'list-game', text: mod.games.join(' · ') || 'Unknown game' }),
        el('span', { class: 'list-mod', text: mod.name }),
      ]),
      el('span', {
        class: `badge eco-${mod.ecosystem}`,
        text: ECOSYSTEM_LABELS[mod.ecosystem] || mod.ecosystem,
      }),
      recencyBadge(mod),
      mod.status === 'archived' ? el('span', { class: 'badge archived', text: 'Archived' }) : null,
    ]);
    const meta = el('p', { class: 'list-meta' }, [
      'by ',
      authorNode(mod),
      mod.features.length ? ` · ${mod.features.map((f) => FEATURE_LABELS[f] || f).join(' · ')}` : '',
    ]);
    const main = el('div', { class: 'list-main' }, [
      head,
      meta,
      el('p', { class: 'list-summary', text: mod.summary }),
    ]);
    if (mod.requires && mod.requires.length) {
      main.append(
        el('p', { class: 'list-requires' }, [el('strong', { text: 'Requires: ' }), mod.requires.join(' · ')]),
      );
    }
    const links = el('div', { class: 'links list-links' }, [
      ...Object.entries(mod.links).map(([key, url]) => linkNode(key, url)),
      detailsButton(mod),
      copyLinkNode(mod),
    ]);
    return el('article', { class: 'list-row', id: `mod-${mod.id}`, dataset: { id: mod.id } }, [main, links]);
  }

  function matches(mod, state) {
    if (state.game && !mod.games.includes(state.game)) return false;
    if (state.eco && mod.ecosystem !== state.eco) return false;
    for (const f of state.features) {
      if (!mod.features.includes(f)) return false;
    }
    if (state.status) {
      const archived = mod.status === 'archived';
      if ((state.status === 'archived') !== archived) return false;
    }
    if (state.q) {
      const haystack = [
        mod.name, mod.author.name, mod.games.join(' '), mod.summary, mod.description,
        mod.requires.join(' '), mod.ecosystem, mod.license || '',
      ].join(' ').toLowerCase();
      for (const term of state.q.toLowerCase().split(/\s+/).filter(Boolean)) {
        if (!haystack.includes(term)) return false;
      }
    }
    return true;
  }

  function sortMods(list, sort) {
    const arr = list.slice();
    if (sort === 'name') {
      arr.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'updated') {
      arr.sort((a, b) => (b.updated || '').localeCompare(a.updated || '') || a.name.localeCompare(b.name));
    } else if (sort === 'featured') {
      arr.sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || a.name.localeCompare(b.name));
    } else {
      arr.sort((a, b) => (a.games[0] || '').localeCompare(b.games[0] || '', undefined, { sensitivity: 'base' }) || a.name.localeCompare(b.name));
    }
    return arr;
  }

  function currentState() {
    return {
      q: search.value.trim(),
      game: gameSel.value,
      eco: ecoSel.value,
      status: statusSel.value,
      features: new Set(featureBoxes.filter((b) => b.checked).map((b) => b.value)),
      sort: sortSel.value,
    };
  }

  function syncUrl(push) {
    const params = new URLSearchParams();
    if (search.value.trim()) params.set('q', search.value.trim());
    if (gameSel.value) params.set('game', gameSel.value);
    if (ecoSel.value) params.set('eco', ecoSel.value);
    if (statusSel.value) params.set('status', statusSel.value);
    if (sortSel.value && sortSel.value !== 'game') params.set('sort', sortSel.value);
    const feats = featureBoxes.filter((b) => b.checked).map((b) => b.value);
    if (feats.length) params.set('feat', feats.join(','));
    const qs = params.toString();
    const url = `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`;
    const current = `${location.pathname}${location.search}${location.hash}`;
    if (url === current) return;
    try {
      history[push ? 'pushState' : 'replaceState'](null, '', url);
    } catch (_) {
      // History can be blocked on some file:// pages; filters still work.
    }
  }

  function applyStateFromUrl() {
    const params = new URLSearchParams(location.search);
    search.value = params.get('q') || '';
    const game = params.get('game') || '';
    gameSel.value = Array.from(gameSel.options).some((o) => o.value === game) ? game : '';
    const eco = params.get('eco') || '';
    ecoSel.value = ECOSYSTEMS.includes(eco) ? eco : '';
    const status = params.get('status') || '';
    statusSel.value = STATUSES.includes(status) ? status : '';
    const sort = params.get('sort') || 'game';
    sortSel.value = SORTS.includes(sort) ? sort : 'game';
    const feats = new Set((params.get('feat') || '').split(',').filter((f) => FEATURE_LABELS[f]));
    featureBoxes.forEach((b) => { b.checked = feats.has(b.value); });
  }

  function focusHash() {
    const raw = location.hash.slice(1);
    if (!raw.startsWith('mod-')) return;
    const node = document.getElementById(raw);
    if (!node) return;
    requestAnimationFrame(() => {
      node.scrollIntoView({ block: 'center' });
      node.classList.add('is-target');
      setTimeout(() => node.classList.remove('is-target'), 2200);
    });
  }

  function render(push) {
    const state = currentState();
    const shown = sortMods(mods.filter((m) => matches(m, state)), state.sort);
    const make = view === 'list' ? listRowNode : cardNode;
    grid.replaceChildren(...shown.map(make));
    grid.setAttribute('aria-busy', 'false');
    empty.hidden = shown.length > 0;
    count.textContent = `Showing ${shown.length} of ${mods.length} mods`;
    syncUrl(!!push);
  }

  function hasActiveFilters() {
    const s = currentState();
    return !!(s.q || s.game || s.eco || s.status || s.features.size || s.sort !== 'game');
  }

  function resetFilters() {
    search.value = '';
    gameSel.value = '';
    ecoSel.value = '';
    statusSel.value = '';
    sortSel.value = 'game';
    featureBoxes.forEach((b) => { b.checked = false; });
    render(true);
  }

  function isTypingTarget(target) {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
  }

  function initShortcuts() {
    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === '/') {
        if (isTypingTarget(event.target)) return;
        if (dialog && dialog.open) return;
        event.preventDefault();
        search.focus();
        search.select();
        return;
      }
      if (event.key === 'Escape') {
        if (dialog && dialog.open) return;
        if (isTypingTarget(event.target) && event.target !== search) return;
        if (!hasActiveFilters()) return;
        event.preventDefault();
        resetFilters();
        if (event.target === search) search.blur();
      }
    });
  }

  function initFilters() {
    const gameCounts = new Map();
    for (const m of mods) {
      for (const g of new Set(m.games)) gameCounts.set(g, (gameCounts.get(g) || 0) + 1);
    }
    const games = [...gameCounts.keys()].sort((a, b) => a.localeCompare(b));
    for (const g of games) gameSel.append(el('option', { value: g, text: `${g} (${gameCounts.get(g)})` }));
    search.addEventListener('input', () => render(false));
    gameSel.addEventListener('change', () => render(true));
    ecoSel.addEventListener('change', () => render(true));
    statusSel.addEventListener('change', () => render(true));
    sortSel.addEventListener('change', () => render(true));
    featureBoxes.forEach((b) => b.addEventListener('change', () => render(true)));
    viewGridBtn.addEventListener('click', () => setView('grid', true));
    viewListBtn.addEventListener('click', () => setView('list', true));
    resetBtn.addEventListener('click', resetFilters);
    initShortcuts();
    window.addEventListener('popstate', () => {
      applyStateFromUrl();
      render(false);
      focusHash();
    });
    window.addEventListener('hashchange', focusHash);
  }

  applyTheme(readTheme());
  themeToggleBtn.addEventListener('click', toggleTheme);
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', updateThemeButton);
  }

  // Apply the saved layout and its matching skeleton before the data arrives.
  setView(view, false);
  count.textContent = 'Loading mods…';

  fetch('data/mods.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((data) => {
      mods = Array.isArray(data.mods) ? data.mods : [];
      loading = false;
      initialized = true;
      initFilters();
      applyStateFromUrl();
      render(false);
      focusHash();
    })
    .catch((err) => {
      loading = false;
      grid.replaceChildren();
      grid.setAttribute('aria-busy', 'false');
      count.textContent = `Could not load the mod list (${err.message}).`;
    });
})();
