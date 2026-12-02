/*
 * Internship Tracker
 * Renders everything from data/roles.json. Plain JavaScript, no build step.
 *
 * Safety: all data from roles.json is inserted with textContent or
 * setAttribute (never innerHTML), and links are limited to http and https.
 * Visible text rule: no hyphens or dashes are shown. Data text goes through
 * noDash() and dates are shown as "Dec 2, 2026".
 */
(function () {
  'use strict';

  var DATA_URL = 'data/roles.json';
  var KEY_APPLIED = 'internshipTracker.appliedLocal.v1';
  var KEY_THEME = 'internshipTracker.theme.v1';
  var KEY_TAB = 'internshipTracker.tab.v1';

  var STATUSES = ['new', 'surfaced', 'watchlist', 'applied', 'dismissed', 'closed'];
  var STATUS_LABELS = {
    new: 'New',
    surfaced: 'Surfaced',
    watchlist: 'Watchlist',
    applied: 'Applied',
    dismissed: 'Dismissed',
    closed: 'Closed'
  };
  var TABS = [
    { id: 'switch', label: 'Switch worthy' },
    { id: 'potential', label: 'Potentially switch worthy' },
    { id: 'watchlist', label: 'Watchlist' },
    { id: 'applied', label: 'Applied' },
    { id: 'dismissed', label: 'Dismissed' },
    { id: 'closed', label: 'Closed or stale' }
  ];
  var TEXT_FIELDS = [
    'id', 'title', 'employer', 'location', 'workMode', 'term', 'officialLink',
    'deadline', 'freshnessEvidence', 'eligibilityCaveats', 'whyItBeatsTheBar',
    'mainTradeoff', 'recommendation', 'status', 'firstSeen', 'lastChecked', 'notes'
  ];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- localStorage, always wrapped ---------- */

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadLocalApplied() {
    var clean = Object.create(null);
    try {
      var raw = window.localStorage.getItem(KEY_APPLIED);
      if (!raw) return clean;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return clean;
      Object.keys(parsed).forEach(function (k) {
        if (typeof parsed[k] === 'string') clean[k] = parsed[k];
      });
    } catch (e) {
      /* storage blocked or corrupt: start empty */
    }
    return clean;
  }

  function saveLocalApplied(map) {
    try {
      window.localStorage.setItem(KEY_APPLIED, JSON.stringify(map));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- Theme (applied before first paint) ---------- */

  var savedTheme = storageGet(KEY_THEME);
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  function systemPrefersDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function currentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return systemPrefersDark() ? 'dark' : 'light';
  }

  /* ---------- Text and dates ---------- */

  function str(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return '';
  }

  function parseDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(value));
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: y, mo: mo, d: d, key: y * 10000 + mo * 100 + d, iso: m[0] };
  }

  function prettyDate(p) {
    return MONTHS[p.mo - 1] + ' ' + p.d + ', ' + p.y;
  }

  // Removes every hyphen and dash from text that will be shown on the page.
  var DASHES = '\\u002D\\u2010-\\u2015\\u2212\\u2E3A\\u2E3B\\uFE58\\uFE63\\uFF0D';
  var RE_ISO_IN_TEXT = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  var RE_NUM_RANGE = new RegExp('(\\d)\\s*[' + DASHES + ']+\\s*(?=\\d)', 'g');
  var RE_LEADING = new RegExp('^[ \\t]*[' + DASHES + ']+[ \\t]*', 'gm');
  var RE_SPACED = new RegExp('[ \\t]+[' + DASHES + ']+[ \\t]+', 'g');
  var RE_LONG = /[–-―⸺⸻﹘]+/g;
  var RE_ANY = new RegExp('[' + DASHES + ']+', 'g');

  function noDash(value) {
    var s = String(value === null || value === undefined ? '' : value);
    s = s.replace(/­/g, '');
    s = s.replace(RE_ISO_IN_TEXT, function (all) {
      var p = parseDate(all);
      return p ? prettyDate(p) : all;
    });
    s = s.replace(RE_NUM_RANGE, '$1 to ');
    s = s.replace(RE_LEADING, '');
    s = s.replace(RE_SPACED, ', ');
    s = s.replace(RE_LONG, ', ');
    s = s.replace(RE_ANY, ' ');
    s = s.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+,/g, ',').replace(/,(\s*,)+/g, ',');
    s = s.replace(/^[\s,]+|[\s,]+$/g, '');
    return s;
  }

  function formatDate(value) {
    var p = parseDate(value);
    return p ? prettyDate(p) : noDash(value);
  }

  function todayKey() {
    var n = new Date();
    return n.getFullYear() * 10000 + (n.getMonth() + 1) * 100 + n.getDate();
  }

  function daysUntil(p) {
    var n = new Date();
    var today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
    var target = Date.UTC(p.y, p.mo - 1, p.d);
    return Math.round((target - today) / 86400000);
  }

  function safeUrl(value) {
    var s = str(value);
    if (!s) return null;
    try {
      var u = new URL(s, window.location.href);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
    } catch (e) {
      /* invalid URL */
    }
    return null;
  }

  /* ---------- Data normalization ---------- */

  function normalize(raw, index) {
    var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var r = {};
    TEXT_FIELDS.forEach(function (f) {
      r[f] = str(src[f]);
    });
    var dims = src.comparisonDimensionsWon;
    if (Array.isArray(dims)) {
      r.comparisonDimensionsWon = dims.map(str).filter(Boolean);
    } else {
      r.comparisonDimensionsWon = str(dims) ? [str(dims)] : [];
    }
    r.preferredLocation = src.preferredLocation === true || src.preferredLocation === 'true';
    r.sample = src.sample === true || src.sample === 'true';
    r.status = r.status.toLowerCase();
    if (STATUSES.indexOf(r.status) === -1) r.status = 'surfaced';
    if (!r.id) {
      r.id = 'role_' + index + '_' + (r.employer + '_' + r.title).toLowerCase().replace(/[^a-z0-9]+/g, '_');
    }
    r._key = 'r' + index;
    var searchParts = TEXT_FIELDS.filter(function (f) { return f !== 'officialLink'; })
      .map(function (f) { return r[f]; })
      .concat(r.comparisonDimensionsWon);
    if (r.sample) searchParts.push('sample');
    if (r.preferredLocation) searchParts.push('preferred location');
    var joined = searchParts.join(' \n ');
    r._search = (joined + ' \n ' + noDash(joined)).toLowerCase();
    return r;
  }

  /* ---------- State ---------- */

  var state = {
    loaded: false,
    lastUpdated: '',
    roles: [],
    byKey: Object.create(null),
    tab: 'switch',
    query: [],
    preferredOnly: false,
    sort: 'newest',
    expanded: new Set(),
    localApplied: loadLocalApplied()
  };

  var dom = {};
  var detailsCounter = 0;
  var toastTimer = null;

  function isLocallyApplied(role) {
    return Object.prototype.hasOwnProperty.call(state.localApplied, role.id);
  }

  function effectiveStatus(role) {
    if (role.status !== 'applied' && isLocallyApplied(role)) return 'applied';
    return role.status;
  }

  function recKind(role) {
    var rec = role.recommendation.toLowerCase().replace(/[\s_\-]+/g, ' ').trim();
    if (rec === 'switch worthy') return 'switch';
    if (rec === 'potentially switch worthy') return 'potential';
    return rec ? 'other' : '';
  }

  function isStale(role) {
    var p = parseDate(role.deadline);
    return !!p && p.key < todayKey();
  }

  function tabOf(role) {
    var s = effectiveStatus(role);
    if (s === 'applied') return 'applied';
    if (s === 'dismissed') return 'dismissed';
    if (s === 'closed') return 'closed';
    if (isStale(role)) return 'closed';
    if (s === 'watchlist') return 'watchlist';
    return recKind(role) === 'switch' ? 'switch' : 'potential';
  }

  function matchesFilters(role) {
    if (state.preferredOnly && !role.preferredLocation) return false;
    for (var i = 0; i < state.query.length; i++) {
      if (role._search.indexOf(state.query[i]) === -1) return false;
    }
    return true;
  }

  function byEmployer(a, b) {
    var c = (a.employer || '￿').localeCompare(b.employer || '￿', undefined, { sensitivity: 'base' });
    if (c !== 0) return c;
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  }

  function dateKeyOr(value, fallback) {
    var p = parseDate(value);
    return p ? p.key : fallback;
  }

  function sortRoles(list) {
    var copy = list.slice();
    if (state.sort === 'employer') {
      copy.sort(byEmployer);
    } else if (state.sort === 'deadline') {
      copy.sort(function (a, b) {
        var da = dateKeyOr(a.deadline, Infinity);
        var db = dateKeyOr(b.deadline, Infinity);
        if (da !== db) return da < db ? -1 : 1;
        return byEmployer(a, b);
      });
    } else {
      copy.sort(function (a, b) {
        var fa = dateKeyOr(a.firstSeen, 0);
        var fb = dateKeyOr(b.firstSeen, 0);
        if (fa !== fb) return fb - fa;
        var la = dateKeyOr(a.lastChecked, 0);
        var lb = dateKeyOr(b.lastChecked, 0);
        if (la !== lb) return lb - la;
        return byEmployer(a, b);
      });
    }
    return copy;
  }

  /* ---------- DOM helpers (textContent only) ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = noDash(text);
    return node;
  }

  function badge(text, kind) {
    return el('span', 'badge' + (kind ? ' badge-' + kind : ''), text);
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /* ---------- Rendering ---------- */

  function renderHeader() {
    var p = parseDate(state.lastUpdated);
    if (p) {
      dom.lastUpdated.textContent = 'Last updated ' + prettyDate(p);
    } else {
      dom.lastUpdated.textContent = state.lastUpdated ? 'Last updated ' + noDash(state.lastUpdated) : 'Last updated: not set';
    }

    var counts = {};
    STATUSES.forEach(function (s) { counts[s] = 0; });
    state.roles.forEach(function (r) { counts[effectiveStatus(r)] += 1; });

    clear(dom.counts);
    STATUSES.forEach(function (s) {
      var li = el('li', 'count count-' + s);
      li.appendChild(el('span', 'count-num', String(counts[s])));
      li.appendChild(el('span', 'count-label', STATUS_LABELS[s]));
      dom.counts.appendChild(li);
    });
  }

  function renderNewToday() {
    clear(dom.newToday);
    var updated = parseDate(state.lastUpdated);
    var list = updated
      ? state.roles.filter(function (r) {
        var f = parseDate(r.firstSeen);
        return f && f.key === updated.key;
      })
      : [];

    if (list.length === 0) {
      dom.newToday.appendChild(el('p', 'empty', 'No roles clear the bar today.'));
      return;
    }

    list.sort(function (a, b) {
      var ra = recKind(a) === 'switch' ? 0 : 1;
      var rb = recKind(b) === 'switch' ? 0 : 1;
      if (ra !== rb) return ra - rb;
      return byEmployer(a, b);
    });
    list.forEach(function (role) {
      dom.newToday.appendChild(buildCard(role, 'banner'));
    });
  }

  function buildTabs() {
    clear(dom.tabs);
    TABS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      b.id = 'tab-' + t.id;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'role-list');
      b.dataset.tab = t.id;
      b.appendChild(el('span', 'tab-label', t.label));
      b.appendChild(el('span', 'tab-count', '0'));
      dom.tabs.appendChild(b);
    });
  }

  function renderTabs() {
    var counts = {};
    TABS.forEach(function (t) { counts[t.id] = 0; });
    state.roles.forEach(function (r) {
      if (matchesFilters(r)) counts[tabOf(r)] += 1;
    });
    Array.prototype.forEach.call(dom.tabs.querySelectorAll('.tab'), function (b) {
      var selected = b.dataset.tab === state.tab;
      b.setAttribute('aria-selected', selected ? 'true' : 'false');
      b.tabIndex = selected ? 0 : -1;
      b.querySelector('.tab-count').textContent = String(counts[b.dataset.tab]);
    });
    dom.list.setAttribute('aria-labelledby', 'tab-' + state.tab);
  }

  function tabLabel(id) {
    for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) return TABS[i].label;
    return '';
  }

  function renderList() {
    clear(dom.list);
    if (!state.loaded) return;

    var inTab = state.roles.filter(function (r) { return tabOf(r) === state.tab; });
    var shown = sortRoles(inTab.filter(matchesFilters));
    var filtering = state.preferredOnly || state.query.length > 0;

    if (inTab.length === 0) {
      dom.summary.textContent = 'No roles in ' + tabLabel(state.tab) + ' yet.';
    } else if (shown.length === 0) {
      dom.summary.textContent = 'No roles in ' + tabLabel(state.tab) + ' match your search or filter.';
    } else if (filtering) {
      dom.summary.textContent = 'Showing ' + shown.length + ' of ' + inTab.length + ' roles in ' + tabLabel(state.tab) + '.';
    } else {
      dom.summary.textContent = shown.length + (shown.length === 1 ? ' role' : ' roles') + ' in ' + tabLabel(state.tab) + '.';
    }

    var frag = document.createDocumentFragment();
    shown.forEach(function (role) {
      frag.appendChild(buildCard(role, 'list'));
    });
    dom.list.appendChild(frag);
  }

  function renderAll() {
    renderHeader();
    renderNewToday();
    renderTabs();
    renderList();
  }

  function addMeta(ul, label, value, extraClass) {
    var li = el('li', extraClass || '');
    li.appendChild(el('span', 'meta-label', label));
    li.appendChild(document.createTextNode(noDash(value)));
    ul.appendChild(li);
    return li;
  }

  function buildCard(role, context) {
    var key = context + ':' + role._key;
    var expanded = state.expanded.has(key);
    var status = effectiveStatus(role);
    var tab = tabOf(role);
    var kind = recKind(role);

    var card = el('article', 'card' + (context === 'banner' ? ' card-large' : '') + (expanded ? ' is-expanded' : ''));
    card.dataset.key = role._key;
    card.dataset.context = context;

    /* Top: employer, title, badges */
    var top = el('div', 'card-top');
    var heading = el('div', 'card-heading');
    heading.appendChild(el('h3', 'employer', role.employer || 'Employer not recorded'));
    if (role.title) heading.appendChild(el('p', 'role-title', role.title));
    top.appendChild(heading);

    var badges = el('div', 'badges');
    if (role.sample) badges.appendChild(badge('Sample data', 'sample'));
    if (status === 'applied') badges.appendChild(badge('Applied', 'applied'));
    if (status === 'new') badges.appendChild(badge('New', 'new'));
    if (status === 'watchlist') badges.appendChild(badge('Watchlist', 'watchlist'));
    if (status === 'dismissed') badges.appendChild(badge('Dismissed', 'closed'));
    if (status === 'closed') badges.appendChild(badge('Closed', 'closed'));
    if (tab === 'closed' && status !== 'closed') badges.appendChild(badge('Deadline passed', 'stale'));
    if (kind === 'switch') badges.appendChild(badge('Switch worthy', 'switch'));
    else if (kind === 'potential') badges.appendChild(badge('Potentially switch worthy', 'potential'));
    else if (kind === 'other') badges.appendChild(badge(role.recommendation, 'potential'));
    if (role.preferredLocation) badges.appendChild(badge('Preferred location', 'preferred'));
    if (badges.childNodes.length) top.appendChild(badges);
    card.appendChild(top);

    /* Meta: location and work mode, term, deadline */
    var meta = el('ul', 'meta');
    var place = [role.location, role.workMode].filter(Boolean).map(noDash).join(' · ');
    if (place) addMeta(meta, 'Where', place);
    if (role.term) addMeta(meta, 'Term', role.term);
    if (role.deadline) {
      var dp = parseDate(role.deadline);
      var text = formatDate(role.deadline);
      var urgent = false;
      if (dp && status !== 'applied') {
        var days = daysUntil(dp);
        if (days === 0) { text += ' (today)'; urgent = true; }
        else if (days === 1) { text += ' (tomorrow)'; urgent = true; }
        else if (days > 1 && days <= 14) { text += ' (in ' + days + ' days)'; urgent = true; }
      }
      addMeta(meta, 'Deadline', text, urgent ? 'urgent' : '');
    } else if (status !== 'applied') {
      addMeta(meta, 'Deadline', 'Not listed');
    }
    if (meta.childNodes.length) card.appendChild(meta);

    /* Actions */
    var actions = el('div', 'card-actions');
    var url = safeUrl(role.officialLink);
    if (url) {
      var a = el('a', 'btn btn-primary', 'Open official posting');
      a.setAttribute('href', url);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.setAttribute('aria-label', 'Open official posting for ' + noDash(role.employer || 'this role') + ' (opens in a new tab)');
      actions.appendChild(a);
    } else if (status !== 'applied') {
      var na = el('span', 'btn btn-disabled', 'No posting link yet');
      na.setAttribute('aria-disabled', 'true');
      actions.appendChild(na);
    }

    if (role.status !== 'applied') {
      var local = isLocallyApplied(role);
      var ab = el('button', 'btn' + (local ? ' btn-applied' : ''), local ? 'Undo applied' : 'Mark as applied');
      ab.type = 'button';
      ab.dataset.action = 'toggle-applied';
      ab.setAttribute('aria-pressed', local ? 'true' : 'false');
      actions.appendChild(ab);
    }

    detailsCounter += 1;
    var detailsId = 'details-' + detailsCounter;
    var tb = el('button', 'btn btn-ghost', expanded ? 'Hide details' : 'Show details');
    tb.type = 'button';
    tb.dataset.action = 'toggle-details';
    tb.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    tb.setAttribute('aria-controls', detailsId);
    actions.appendChild(tb);
    card.appendChild(actions);

    /* Details */
    var details = el('div', 'card-details');
    details.id = detailsId;
    details.hidden = !expanded;
    var dl = el('dl', 'details-list');
    function addDetail(label, value) {
      if (!value) return;
      var wrap = el('div', 'detail');
      wrap.appendChild(el('dt', '', label));
      wrap.appendChild(el('dd', '', value));
      dl.appendChild(wrap);
    }
    addDetail('Why it beats the bar', role.whyItBeatsTheBar);
    if (role.comparisonDimensionsWon.length) {
      var wrap = el('div', 'detail');
      wrap.appendChild(el('dt', '', 'Dimensions won'));
      var dd = el('dd');
      var chips = el('ul', 'chips');
      role.comparisonDimensionsWon.forEach(function (d) { chips.appendChild(el('li', '', d)); });
      dd.appendChild(chips);
      wrap.appendChild(dd);
      dl.appendChild(wrap);
    }
    addDetail('Main tradeoff', role.mainTradeoff);
    addDetail('Eligibility caveats', role.eligibilityCaveats);
    addDetail('Freshness evidence', role.freshnessEvidence);
    addDetail('Notes', role.notes);
    if (role.firstSeen) addDetail('First seen', formatDate(role.firstSeen));
    if (role.lastChecked) addDetail('Last checked', formatDate(role.lastChecked));

    if (dl.childNodes.length) {
      details.appendChild(dl);
    } else {
      details.appendChild(el('p', 'empty', 'No details recorded yet.'));
    }
    if (isLocallyApplied(role)) {
      var when = state.localApplied[role.id];
      var wp = parseDate(when);
      details.appendChild(el('p', 'local-note', 'Marked as applied in this browser' + (wp ? ' on ' + prettyDate(wp) : '') + '.'));
    }
    card.appendChild(details);

    return card;
  }

  /* ---------- Interaction ---------- */

  function showToast(message) {
    dom.toast.textContent = noDash(message);
    dom.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { dom.toast.hidden = true; }, 4000);
  }

  function setExpanded(card, open) {
    var key = card.dataset.context + ':' + card.dataset.key;
    if (open) state.expanded.add(key); else state.expanded.delete(key);
    card.classList.toggle('is-expanded', open);
    var details = card.querySelector('.card-details');
    if (details) details.hidden = !open;
    var tb = card.querySelector('[data-action="toggle-details"]');
    if (tb) {
      tb.textContent = open ? 'Hide details' : 'Show details';
      tb.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  function toggleApplied(role, context) {
    var name = role.employer || 'This role';
    var nowApplied;
    if (isLocallyApplied(role)) {
      delete state.localApplied[role.id];
      nowApplied = false;
    } else {
      var n = new Date();
      state.localApplied[role.id] = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
      nowApplied = true;
    }
    var saved = saveLocalApplied(state.localApplied);
    renderAll();

    var msg = nowApplied
      ? 'Marked ' + name + ' as applied. It is now in the Applied tab.'
      : 'Removed the applied mark from ' + name + '.';
    if (!saved) msg += ' This browser blocked saving, so it will reset when you reload.';
    showToast(msg);

    var same = document.querySelector('.card[data-context="' + context + '"][data-key="' + role._key + '"] [data-action="toggle-applied"]');
    if (same) same.focus();
    else dom.list.focus();
  }

  function onCardsClick(ev) {
    var card = ev.target.closest('.card');
    if (!card) return;
    var role = state.byKey[card.dataset.key];
    if (!role) return;

    var actionEl = ev.target.closest('[data-action]');
    if (actionEl && card.contains(actionEl)) {
      if (actionEl.dataset.action === 'toggle-details') {
        setExpanded(card, !card.classList.contains('is-expanded'));
      } else if (actionEl.dataset.action === 'toggle-applied') {
        toggleApplied(role, card.dataset.context);
      }
      return;
    }

    if (ev.target.closest('a, button, input, select, textarea, label, .card-details')) return;
    var sel = window.getSelection ? String(window.getSelection()) : '';
    if (sel) return;
    setExpanded(card, !card.classList.contains('is-expanded'));
  }

  function selectTab(id, focus) {
    state.tab = id;
    storageSet(KEY_TAB, id);
    renderTabs();
    renderList();
    if (focus) {
      var b = document.getElementById('tab-' + id);
      if (b) b.focus();
    }
  }

  function onTabsKeydown(ev) {
    var ids = TABS.map(function (t) { return t.id; });
    var i = ids.indexOf(state.tab);
    var next = null;
    if (ev.key === 'ArrowRight') next = ids[(i + 1) % ids.length];
    else if (ev.key === 'ArrowLeft') next = ids[(i - 1 + ids.length) % ids.length];
    else if (ev.key === 'Home') next = ids[0];
    else if (ev.key === 'End') next = ids[ids.length - 1];
    if (next) {
      ev.preventDefault();
      selectTab(next, true);
    }
  }

  function updateThemeButton() {
    dom.theme.textContent = currentTheme() === 'dark' ? 'Light mode' : 'Dark mode';
  }

  function showLoadError(detail) {
    state.loaded = false;
    dom.lastUpdated.textContent = 'Could not load roles';
    clear(dom.newToday);
    var msg = 'Could not load data/roles.json. ' + detail +
      ' If you opened index.html straight from your disk, start a local server instead (see the README).';
    dom.newToday.appendChild(el('p', 'error', msg));
    clear(dom.list);
    dom.summary.textContent = '';
  }

  function load() {
    fetch(DATA_URL + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('The server answered with status ' + res.status + '.');
        return res.json().catch(function () {
          throw new Error('The file is not valid JSON.');
        });
      })
      .then(function (data) {
        if (!data || typeof data !== 'object' || !Array.isArray(data.roles)) {
          throw new Error('The file needs a "roles" list.');
        }
        state.lastUpdated = str(data.lastUpdated);
        state.roles = data.roles.map(normalize);
        state.byKey = Object.create(null);
        state.roles.forEach(function (r) { state.byKey[r._key] = r; });
        state.loaded = true;
        renderAll();
      })
      .catch(function (err) {
        if (window.console) console.error(err);
        showLoadError(err && err.message ? err.message : '');
      });
  }

  function init() {
    dom.lastUpdated = document.getElementById('last-updated');
    dom.counts = document.getElementById('status-counts');
    dom.newToday = document.getElementById('new-today-list');
    dom.tabs = document.getElementById('tabs');
    dom.list = document.getElementById('role-list');
    dom.summary = document.getElementById('result-summary');
    dom.search = document.getElementById('search');
    dom.preferred = document.getElementById('preferred-only');
    dom.sort = document.getElementById('sort');
    dom.theme = document.getElementById('theme-toggle');
    dom.toast = document.getElementById('toast');

    var savedTab = storageGet(KEY_TAB);
    if (TABS.some(function (t) { return t.id === savedTab; })) state.tab = savedTab;

    buildTabs();
    renderTabs();

    dom.tabs.addEventListener('click', function (ev) {
      var b = ev.target.closest('.tab');
      if (b) selectTab(b.dataset.tab, false);
    });
    dom.tabs.addEventListener('keydown', onTabsKeydown);

    dom.search.addEventListener('input', function () {
      state.query = dom.search.value.toLowerCase().split(/\s+/).filter(Boolean);
      renderTabs();
      renderList();
    });
    dom.preferred.addEventListener('change', function () {
      state.preferredOnly = dom.preferred.checked;
      renderTabs();
      renderList();
    });
    dom.sort.addEventListener('change', function () {
      state.sort = dom.sort.value;
      renderList();
    });

    dom.newToday.addEventListener('click', onCardsClick);
    dom.list.addEventListener('click', onCardsClick);

    updateThemeButton();
    dom.theme.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      storageSet(KEY_THEME, next);
      updateThemeButton();
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', updateThemeButton);
    }

    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
