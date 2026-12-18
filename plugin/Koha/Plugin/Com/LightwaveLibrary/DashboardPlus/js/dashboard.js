/* DashboardPlus: a live statistics dashboard on the staff main page.
 *
 * Runs only on the staff main page (body#main_intranet-main). It adds its own
 * section at the bottom of the main menu and never touches News or anything
 * else on the page. Text comes from the staff member's Koha language.
 */
(function () {
  'use strict';

  var SETUP = window.DashboardPlusSetup || {};
  var API = SETUP.api || '/api/v1/contrib/dashboardplus';
  var REFRESH_MS = Math.max(15, parseInt(SETUP.refresh_seconds, 10) || 60) * 1000;
  var LANG = pickLanguage(document.documentElement.lang);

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
