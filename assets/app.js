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

  const $ = (sel) => document.querySelector(sel);
  const grid = $('#grid');
  const empty = $('#empty');
  const count = $('#count');
  const search = $('#search');
  const gameSel = $('#game');
  const ecoSel = $('#ecosystem');
  const sortSel = $('#sort');
  const resetBtn = $('#reset');
  const featureBoxes = Array.from(document.querySelectorAll('.features input[type="checkbox"]'));

  let mods = [];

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
      const img = el('img', { src: mod.cover, alt: `${mod.name} cover`, loading: 'lazy', decoding: 'async' });
      img.addEventListener('load', () => img.classList.add('loaded'));
      img.addEventListener('error', () => img.remove());
      wrap.append(img);
    }
    wrap.append(el('span', { class: 'initials', text: initials(mod) }));
    return wrap;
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

  function matches(mod, state) {
    if (state.game && !mod.games.includes(state.game)) return false;
    if (state.eco && mod.ecosystem !== state.eco) return false;
    for (const f of state.features) {
      if (!mod.features.includes(f)) return false;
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
      features: new Set(featureBoxes.filter((b) => b.checked).map((b) => b.value)),
      sort: sortSel.value,
    };
  }

  function render() {
    const state = currentState();
    const shown = sortMods(mods.filter((m) => matches(m, state)), state.sort);
    grid.replaceChildren(...shown.map(cardNode));
    empty.hidden = shown.length > 0;
    count.textContent = `Showing ${shown.length} of ${mods.length} mods`;
  }

  function initFilters() {
    const games = [...new Set(mods.flatMap((m) => m.games))].sort((a, b) => a.localeCompare(b));
    for (const g of games) gameSel.append(el('option', { value: g, text: g }));
    search.addEventListener('input', render);
    gameSel.addEventListener('change', render);
    ecoSel.addEventListener('change', render);
    sortSel.addEventListener('change', render);
    featureBoxes.forEach((b) => b.addEventListener('change', render));
    resetBtn.addEventListener('click', () => {
      search.value = '';
      gameSel.value = '';
      ecoSel.value = '';
      sortSel.value = 'game';
      featureBoxes.forEach((b) => { b.checked = false; });
      render();
    });
  }

  fetch('data/mods.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((data) => {
      mods = Array.isArray(data.mods) ? data.mods : [];
      initFilters();
      render();
    })
    .catch((err) => {
      count.textContent = `Could not load the mod list (${err.message}).`;
    });
})();
