/* DashboardPlus: a live statistics dashboard on the staff main page.
 *
 * Runs only on the staff main page (body#main_intranet-main). It adds its own
 * section at the bottom of the main menu and never touches News or anything
 * else on the page. Text comes from the staff member's Koha language.
 *
 * Under the circulation table a "More Details" button opens a pop-up with the other
 * statistics. Hovering (or clicking, or tapping) the button opens it; the X, Esc,
 * a click outside, or moving the mouse off both the button and the pop-up closes it.
 */
(function () {
  'use strict';

  var SETUP = window.DashboardPlusSetup || {};
  var API = SETUP.api || '/api/v1/contrib/dashboardplus';
  var REFRESH_MS = Math.max(15, parseInt(SETUP.refresh_seconds, 10) || 60) * 1000;
  var LANG = pickLanguage(document.documentElement.lang);
  var WIDGETS = SETUP.widgets || [];
  var CLOSE_DELAY_MS = 300;

  function start() {
    if (!document.body || document.body.id !== 'main_intranet-main') return;
    if (document.getElementById('dashboardplus')) return;
    var main = document.getElementById('container-main');
    if (!main) return;

    var column = main.querySelector('.col-md-9') || main;
    var block = buildSection();
    var version = column.querySelector('#koha_version');
    if (version) {
      var anchor = version;
      while (anchor.parentNode !== column) anchor = anchor.parentNode;
      column.insertBefore(block, anchor);
    } else {
      column.appendChild(block);
    }

    var widget = document.getElementById('dashboardplus-circ-today');
    load(widget);
    setInterval(function () { load(widget); }, REFRESH_MS);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) load(widget);
    });
  }

  // ------------------------------------------------------------ layout

  function buildSection() {
    var section = el('div', { id: 'dashboardplus', 'class': 'page-section' });
    section.appendChild(el('h3', {}, SETUP.title || T('section_title')));

    var widget = el('div', { id: 'dashboardplus-circ-today', 'class': 'dashboardplus-widget' });
    widget.appendChild(el('h4', {}, T('circ_title')));
    widget.appendChild(el('p', { 'class': 'hint' }, T('circ_hint')));

    var table = el('table', { 'class': 'table table-sm table-bordered' });
    var head = el('tr');
    head.appendChild(el('th', {}, T('col_branch')));
    head.appendChild(el('th', { 'class': 'text-end' }, T('col_checkouts')));
    head.appendChild(el('th', { 'class': 'text-end' }, T('col_renewals')));
    head.appendChild(el('th', { 'class': 'text-end' }, T('col_checkins')));
    head.appendChild(el('th', { 'class': 'text-end' }, T('col_total')));
    var thead = el('thead');
    thead.appendChild(head);
    table.appendChild(thead);
    table.appendChild(el('tbody'));
    widget.appendChild(table);
    widget.appendChild(el('p', { 'class': 'dashboardplus-status text-muted' }, T('loading')));
    section.appendChild(widget);
    if (WIDGETS.length) section.appendChild(buildShowMe());

    var col = el('div', { 'class': 'col-sm-12' });
    col.appendChild(section);
    var row = el('div', { 'class': 'row' });
    row.appendChild(col);
    return row;
  }

  // ------------------------------------------------------------ data

  function load(widget) {
    if (document.hidden) return;
    var status = widget.querySelector('.dashboardplus-status');
    fetch(API + '/circulation/today', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    })
      .then(function (r) {
        if (r.status === 401) throw new Error(T('err_session'));
        if (r.status === 403) throw new Error(T('err_forbidden'));
        if (!r.ok) throw new Error(T('err_load', { status: r.status }));
        return r.json();
      }, function () {
        throw new Error(T('err_network'));
      })
      .then(function (data) { render(widget, data); })
      .catch(function (err) { status.textContent = err.message; });
  }

  function render(widget, data) {
    var number = window.Intl ? new Intl.NumberFormat(LANG.tag) : null;
    var tbody = widget.querySelector('tbody');
    tbody.textContent = '';
    (data.libraries || []).forEach(function (lib) {
      var tr = el('tr');
      tr.appendChild(el('td', {}, lib.name));
      ['checkouts', 'renewals', 'checkins', 'total'].forEach(function (k) {
        var n = lib[k] || 0;
        tr.appendChild(el('td', { 'class': 'text-end' }, number ? number.format(n) : String(n)));
      });
      tbody.appendChild(tr);
    });
    widget.querySelector('.dashboardplus-status').textContent =
      T('last_updated', { time: new Date().toLocaleString(LANG.tag) });
  }

  // ------------------------------------------------------------ "More Details" pop-up

  var popup, showMe, closeTimer, extras, extrasAt = 0, loadingExtras = false;

  function buildShowMe() {
    addStyle();
    var wrap = el('p', { 'class': 'dashboardplus-more' });
    showMe = el('button', {
      type: 'button', 'class': 'btn btn-sm btn-default dashboardplus-showme',
      'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'dashboardplus-popup'
    }, T('show_me'));
    wrap.appendChild(showMe);

    showMe.addEventListener('mouseenter', openPopup);
    showMe.addEventListener('mouseleave', closeSoon);
    showMe.addEventListener('focus', openPopup);
    showMe.addEventListener('click', function (e) { e.stopPropagation(); openPopup(); });
    return wrap;
  }

  function buildPopup() {
    popup = el('div', {
      id: 'dashboardplus-popup', 'class': 'dashboardplus-popup', role: 'dialog',
      'aria-label': T('more_title'), hidden: 'hidden'
    });
    var head = el('div', { 'class': 'dashboardplus-popup-head' });
    head.appendChild(el('h4', {}, T('more_title')));
    var x = el('button', { type: 'button', 'class': 'dashboardplus-close', 'aria-label': T('close'), title: T('close') }, '\u00d7');
    x.addEventListener('click', function (e) { e.stopPropagation(); closePopup(); });
    head.appendChild(x);
    popup.appendChild(head);
    popup.appendChild(el('div', { 'class': 'dashboardplus-popup-body' }, T('loading')));

    popup.addEventListener('mouseenter', cancelClose);
    popup.addEventListener('mouseleave', closeSoon);
    popup.addEventListener('click', function (e) { e.stopPropagation(); });
    document.body.appendChild(popup);

    document.addEventListener('click', closePopup);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePopup(); });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
  }

  function isOpen() { return popup && !popup.hidden; }

  function openPopup() {
    cancelClose();
    if (!popup) buildPopup();
    if (isOpen()) return;
    popup.style.backgroundColor = pageBackground();
    popup.hidden = false;
    showMe.setAttribute('aria-expanded', 'true');
    place();
    if (!extras || Date.now() - extrasAt > REFRESH_MS) loadExtras();
  }

  function closePopup() {
    cancelClose();
    if (!isOpen()) return;
    popup.hidden = true;
    showMe.setAttribute('aria-expanded', 'false');
  }

  function closeSoon() {
    cancelClose();
    closeTimer = setTimeout(closePopup, CLOSE_DELAY_MS);
  }

  function cancelClose() {
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = null;
  }

  // Next to the button: below it if there is more room there, otherwise above.
  function place() {
    if (!isOpen()) return;
    var r = showMe.getBoundingClientRect();
    var vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    var section = document.getElementById('dashboardplus');
    var width = Math.min(960, vw - 16, Math.max(320, section ? section.getBoundingClientRect().width : 600));
    popup.style.width = width + 'px';
    popup.style.left = Math.max(8, Math.min(r.left, vw - width - 8)) + 'px';
    var below = vh - r.bottom, above = r.top;
    if (below >= above) {
      popup.style.top = (r.bottom + 4) + 'px';
      popup.style.bottom = '';
      popup.style.maxHeight = Math.max(160, below - 12) + 'px';
    } else {
      popup.style.top = '';
      popup.style.bottom = (vh - r.top + 4) + 'px';
      popup.style.maxHeight = Math.max(160, above - 12) + 'px';
    }
  }

  // The pop-up takes its colours from the page, so it suits light and dark staff themes.
  function pageBackground() {
    for (var n = document.getElementById('dashboardplus'); n; n = n.parentElement) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return '#fff';
  }

  function loadExtras() {
    if (loadingExtras) return;
    loadingExtras = true;
    fetch(API + '/extras', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (r.status === 401) throw new Error(T('err_session'));
        if (r.status === 403) throw new Error(T('err_forbidden'));
        if (!r.ok) throw new Error(T('err_load', { status: r.status }));
        return r.json();
      }, function () {
        throw new Error(T('err_network'));
      })
      .then(function (data) {
        extras = data;
        extrasAt = Date.now();
        renderExtras(data);
      })
      .catch(function (err) {
        var body = popup.querySelector('.dashboardplus-popup-body');
        body.textContent = err.message;
      })
      .then(function () { loadingExtras = false; });
  }

  function renderExtras(data) {
    var body = popup.querySelector('.dashboardplus-popup-body');
    body.textContent = '';
    var libs = data.libraries || [];
    var w = data.widgets || {};
    WIDGETS.forEach(function (name) {
      if (!RENDER[name] || !w[name]) return;
      var box = el('section', { 'class': 'dashboardplus-box dashboardplus-' + name });
      box.appendChild(el('h5', {}, TITLES[name]()));
      if (w[name].error) box.appendChild(el('p', { 'class': 'text-muted' }, T('widget_error')));
      else RENDER[name](box, w[name], libs);
      body.appendChild(box);
    });
    place();
  }

  // Literal T('...') calls, so the tests can see every key the script uses.
  var TITLES = {
    holds: function () { return T('w_holds'); },
    transfers: function () { return T('w_transfers'); },
    overdues: function () { return T('w_overdues'); },
    trend: function () { return T('w_trend'); },
    hours: function () { return T('w_hours'); },
    top_titles: function () { return T('w_top_titles'); },
    collection: function () { return T('w_collection'); },
    patrons: function () { return T('w_patrons'); },
    queues: function () { return T('w_queues'); }
  };

  var RENDER = {
    holds: function (box, d, libs) {
      box.appendChild(libraryTable(libs, d, [
        [T('col_waiting'), 'waiting'], [T('col_expiring'), 'expiring'], [T('col_to_pull'), 'to_pull']
      ]));
    },
    transfers: function (box, d, libs) {
      box.appendChild(libraryTable(libs, d, [[T('col_in_transit'), 'in_transit'], [T('col_stuck'), 'stuck']]));
    },
    overdues: function (box, d, libs) {
      box.appendChild(libraryTable(libs, d, [[T('col_items_overdue'), 'items'], [T('col_patrons_overdue'), 'patrons']]));
    },
    trend: function (box, d, libs) {
      box.appendChild(libraryTable(libs, d, [
        [T('col_last7'), 'last7'],
        [T('col_prev7'), 'prev7'],
        [T('col_change'), function (r) {
          if (!r.prev7) return r.last7 ? '+' : '\u2013';
          var pct = Math.round((r.last7 - r.prev7) / r.prev7 * 100);
          return (pct > 0 ? '+' : '') + fmt(pct) + '%';
        }],
        [T('col_14days'), function (r) { return sparkline(r.daily || []); }]
      ]));
    },
    hours: function (box, d) {
      if (!d.length) { box.appendChild(el('p', { 'class': 'text-muted' }, T('hours_none'))); return; }
      var max = Math.max.apply(null, d.map(function (h) { return h.count; }));
      var first = d[0].hour, last = d[d.length - 1].hour, byHour = {};
      d.forEach(function (h) { byHour[h.hour] = h.count; });
      var list = el('div', { 'class': 'dashboardplus-hours' });
      for (var h = first; h <= last; h++) {
        var n = byHour[h] || 0;
        var row = el('div', { 'class': 'dashboardplus-hour' });
        var when = new Date(2000, 0, 1, h).toLocaleTimeString(LANG.tag, { hour: 'numeric' });
        row.appendChild(el('span', { 'class': 'dashboardplus-hour-label' }, when));
        var bar = el('span', { 'class': 'dashboardplus-bar' });
        bar.style.width = (max ? Math.max(n ? 2 : 0, n / max * 100) : 0) + '%';
        var track = el('span', { 'class': 'dashboardplus-track' });
        track.appendChild(bar);
        row.appendChild(track);
        row.appendChild(el('span', { 'class': 'dashboardplus-hour-count' }, fmt(n)));
        list.appendChild(row);
      }
      box.appendChild(list);
    },
    top_titles: function (box, d) {
      if (!d.length) { box.appendChild(el('p', { 'class': 'text-muted' }, T('top_none'))); return; }
      var ol = el('ol', { 'class': 'dashboardplus-top' });
      d.forEach(function (b) {
        var li = el('li');
        li.appendChild(el('a', { href: '/cgi-bin/koha/catalogue/detail.pl?biblionumber=' + encodeURIComponent(b.biblio_id) }, b.title || '#' + b.biblio_id));
        if (b.author) li.appendChild(document.createTextNode(' \u2014 ' + b.author));
        li.appendChild(el('span', { 'class': 'text-muted' }, ' (' + T('top_count', { count: fmt(b.count) }) + ')'));
        ol.appendChild(li);
      });
      box.appendChild(ol);
    },
    collection: function (box, d, libs) {
      box.appendChild(libraryTable(libs, d, [[T('col_added'), 'added'], [T('col_lost'), 'lost']]));
    },
    patrons: function (box, d, libs) {
      box.appendChild(libraryTable(libs, d, [
        [T('col_new_patrons'), 'new'],
        [T('col_active'), 'active'],
        [T('col_active_share'), function (r) {
          return r.total ? fmt(Math.round((r.active || 0) / r.total * 100)) + '%' : '\u2013';
        }]
      ]));
    },
    queues: function (box, d) {
      var ul = el('ul', { 'class': 'dashboardplus-queues' });
      [
        [T('q_suggestions'), d.suggestions, '/cgi-bin/koha/suggestion/suggestion.pl'],
        [T('q_patron_updates'), d.patron_updates, '/cgi-bin/koha/members/members-update.pl'],
        [T('q_no_barcode'), d.no_barcode, null]
      ].forEach(function (q) {
        var li = el('li');
        li.appendChild(q[2] ? el('a', { href: q[2] }, q[0]) : document.createTextNode(q[0]));
        li.appendChild(document.createTextNode(': '));
        li.appendChild(el('strong', {}, fmt(q[1] || 0)));
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
  };

  // One row per library, in the same order as the circulation table. A column is
  // [ heading, key ] or [ heading, function (row) returning text or a node ].
  function libraryTable(libs, data, cols) {
    var table = el('table', { 'class': 'table table-sm table-bordered' });
    var head = el('tr');
    head.appendChild(el('th', {}, T('col_branch')));
    cols.forEach(function (c) { head.appendChild(el('th', { 'class': 'text-end' }, c[0])); });
    var thead = el('thead');
    thead.appendChild(head);
    table.appendChild(thead);
    var tbody = el('tbody');
    libs.forEach(function (lib) {
      var r = data[lib.library_id] || {};
      var tr = el('tr');
      tr.appendChild(el('td', {}, lib.name));
      cols.forEach(function (c) {
        var v = typeof c[1] === 'function' ? c[1](r) : fmt(r[c[1]] || 0);
        var td = el('td', { 'class': 'text-end' });
        if (v && v.nodeType) td.appendChild(v); else td.textContent = v;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  }

  function sparkline(values) {
    var ns = 'http://www.w3.org/2000/svg', w = 84, h = 20;
    var max = Math.max.apply(null, values.concat([1]));
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'dashboardplus-spark');
    var pts = values.map(function (v, i) {
      return (values.length > 1 ? i / (values.length - 1) * (w - 2) + 1 : w / 2).toFixed(1) + ',' + (h - 1 - v / max * (h - 2)).toFixed(1);
    });
    var line = document.createElementNS(ns, 'polyline');
    line.setAttribute('points', pts.join(' '));
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1.5');
    svg.appendChild(line);
    return svg;
  }

  function fmt(n) {
    return window.Intl ? new Intl.NumberFormat(LANG.tag).format(n) : String(n);
  }

  function addStyle() {
    if (document.getElementById('dashboardplus-style')) return;
    var css = [
      '.dashboardplus-popup{position:fixed;z-index:1050;overflow:auto;padding:0 1rem 1rem;',
      'border:1px solid rgba(128,128,128,.5);border-radius:6px;box-shadow:0 8px 28px rgba(0,0,0,.35);color:inherit}',
      '.dashboardplus-popup[hidden]{display:none}',
      '.dashboardplus-popup-head{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;',
      'padding:.75rem 0 .5rem;background:inherit;z-index:1}',
      '.dashboardplus-popup-head h4{margin:0}',
      '.dashboardplus-close{border:0;background:none;color:inherit;font-size:1.6rem;line-height:1;padding:0 .25rem;cursor:pointer}',
      '.dashboardplus-popup-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:.5rem 1.25rem}',
      '.dashboardplus-box h5{margin:.75rem 0 .4rem}',
      '.dashboardplus-box table{margin-bottom:0}',
      '.dashboardplus-spark{vertical-align:middle}',
      '.dashboardplus-hour{display:flex;align-items:center;gap:.5rem;font-size:.9em}',
      '.dashboardplus-hour-label{width:4.5em;text-align:right;white-space:nowrap}',
      '.dashboardplus-track{flex:1;height:.8em}',
      '.dashboardplus-bar{display:block;height:100%;background:currentColor;opacity:.55;border-radius:2px}',
      '.dashboardplus-hour-count{width:3.5em;text-align:right}',
      '.dashboardplus-top,.dashboardplus-queues{margin:0;padding-left:1.4em}'
    ].join('');
    var style = el('style', { id: 'dashboardplus-style' }, css);
    document.head.appendChild(style);
  }

  // ------------------------------------------------------------ languages

  // The catalogue for Koha's language tag: "fr-CA" uses "fr-ca" if shipped, else "fr", else
  // English. The same rule as I18N.pm's resolve().
  function pickLanguage(tag) {
    var all = SETUP.i18n || {};
    var l = String(tag || '').toLowerCase().replace(/_/g, '-');
    while (l) {
      if (all[l]) return { tag: tag, t: all[l] };
      l = l.indexOf('-') > 0 ? l.replace(/-[^-]*$/, '') : '';
    }
    return { tag: tag || 'en', t: all.en || {} };
  }

  function T(key, vars) {
    var s = LANG.t[key];
    if (s == null) s = key;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
    });
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
