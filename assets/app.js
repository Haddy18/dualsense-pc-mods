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
  const VIEWS = ['grid', 'list'];
  const SKELETON_COUNT = 8;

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

  function cardNode(mod) {
    const head = el('div', { class: 'card-head' }, [
      el('h3', { text: mod.name }),
      el('span', {
        class: `badge eco-${mod.ecosystem}`,
        text: ECOSYSTEM_LABELS[mod.ecosystem] || mod.ecosystem,
      }),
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

    const links = el(
      'div',
      { class: 'links' },
      Object.entries(mod.links).map(([key, url]) => linkNode(key, url)),
    );
    bodyChildren.push(links);

    return el('article', { class: 'card', dataset: { id: mod.id } }, [coverNode(mod), el('div', { class: 'card-body' }, bodyChildren)]);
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
      mod.status === 'archived' ? el('span', { class: 'badge archived', text: 'Archived' }) : null,
    ]);
    const meta = el('p', { class: 'list-meta' }, [
      'by ',
      authorNode(mod),
      mod.features.length ? ` · ${mod.features.map((f) => FEATURE_LABELS[f] || f).join(' · ')}` : '',
    ]);
    const links = el(
      'div',
      { class: 'links list-links' },
      Object.entries(mod.links).map(([key, url]) => linkNode(key, url)),
    );
    return el('article', { class: 'list-row', dataset: { id: mod.id } }, [
      el('div', { class: 'list-main' }, [head, meta]),
      links,
    ]);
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

  function render() {
    const state = currentState();
    const shown = sortMods(mods.filter((m) => matches(m, state)), state.sort);
    const make = view === 'list' ? listRowNode : cardNode;
    grid.replaceChildren(...shown.map(make));
    grid.setAttribute('aria-busy', 'false');
    empty.hidden = shown.length > 0;
    count.textContent = `Showing ${shown.length} of ${mods.length} mods`;
  }

  function initFilters() {
    const games = [...new Set(mods.flatMap((m) => m.games))].sort((a, b) => a.localeCompare(b));
    for (const g of games) gameSel.append(el('option', { value: g, text: g }));
    search.addEventListener('input', render);
    gameSel.addEventListener('change', render);
    ecoSel.addEventListener('change', render);
    statusSel.addEventListener('change', render);
    sortSel.addEventListener('change', render);
    featureBoxes.forEach((b) => b.addEventListener('change', render));
    viewGridBtn.addEventListener('click', () => setView('grid', true));
    viewListBtn.addEventListener('click', () => setView('list', true));
    resetBtn.addEventListener('click', () => {
      search.value = '';
      gameSel.value = '';
      ecoSel.value = '';
      statusSel.value = '';
      sortSel.value = 'game';
      featureBoxes.forEach((b) => { b.checked = false; });
      render();
    });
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
      render();
    })
    .catch((err) => {
      loading = false;
      grid.replaceChildren();
      grid.setAttribute('aria-busy', 'false');
      count.textContent = `Could not load the mod list (${err.message}).`;
    });
})();
