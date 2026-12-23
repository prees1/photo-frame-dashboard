// Weather alerts from Environment Canada (warnings, watches, advisories, special statements) for
// the family config's location. Free, no key, CORS-enabled; checked every 5 minutes and cached for
// a reboot without Wi-Fi. Each alert is a polygon: only those around the location itself count,
// not the whole region's.
(function () {
  'use strict';
  var D = window.DATA;
  var KEY = 'hq-alerts', EVERY = 5 * 60000, TIMEOUT = 30000;
  var COLOURS = { yellow: 1, orange: 2, red: 3 }, TYPES = { statement: 0, advisory: 1, watch: 2, warning: 3 };
  var timer = null, failures = 0, all = [], checked = 0, failed = false, seen = {}, bannerTimer = null;

  // ------------------------------------------------------------ is the location inside?
  function inRing(x, y, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var a = ring[i], b = ring[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  // The first ring is the outline, any others are holes in it.
  function covers(g, x, y) {
    if (!g) return false;
    return (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]).some(function (rings) {
      return inRing(x, y, rings[0]) && !rings.slice(1).some(function (r) { return inRing(x, y, r); });
    });
  }

  function shape(f) {
    var p = f.properties, type = TYPES[p.alert_type] != null ? p.alert_type : 'statement';
    var colour = String(p.risk_colour_en || '').toLowerCase();
    // Statements have no colour. Anything else without one: assume a warning is serious.
    if (!COLOURS[colour]) colour = type === 'warning' ? 'red' : type === 'statement' ? '' : 'yellow';
    var name = p.alert_name_en || 'weather alert';
    return {
      name: name.charAt(0).toUpperCase() + name.slice(1), type: type, colour: colour,
      area: p.feature_name_en || '', text: String(p.alert_text_en || '').replace(/\s*#+\s*$/, ''),
      issued: Date.parse(p.publication_datetime) || 0,
      // `expires` is when this bulletin lapses unless renewed, often before the weather it's about.
      expires: Date.parse(p.expiration_datetime) || 0,
      from: Date.parse(p.validity_datetime) || 0, to: Date.parse(p.event_end_datetime) || 0
    };
  }
  function score(a) { return (COLOURS[a.colour] || 0) * 10 + TYPES[a.type]; }

  // ------------------------------------------------------------ for the views
  // Alerts in force, most serious first.
  App.alerts = function () {
    var t = Date.now();
    return all.filter(function (a) { return !a.expires || a.expires > t; });
  };
  function stamp(ms) {
    var d = new Date(ms);
    return (App.sameDay(d, App.now()) ? '' : App.fmt.dayShort(d) + ' ') + App.fmt.time(d);
  }
  App.alertWhen = function (a) {
    var t = Date.now();
    if (a.from > t) return 'from ' + stamp(a.from);
    return a.to > t ? 'until ' + stamp(a.to) : '';
  };
  App.alertBar = function (a, more) {
    var when = App.alertWhen(a);
    return '<button class="al al--' + (a.colour || 'plain') + '" data-alerts>' + App.icon('alert', 22) +
      '<b>' + App.esc(a.name) + '</b>' + (when ? '<span>' + when + '</span>' : '') + (more ? '<em>+' + more + ' more</em>' : '') + '</button>';
  };
  App.alertsChecked = function () {
    if (!checked) return failed ? 'can’t reach Environment Canada' : 'not checked yet';
    return 'checked ' + stamp(checked) + (failed ? ' (last try failed)' : '');
  };
  App.openAlerts = function () {
    var list = App.alerts();
    App.sheet('<div class="sheet-pad">' + (list.length ? list.map(function (a) {
      var when = App.alertWhen(a);
      return '<section class="al-full"><div class="al-tag al--' + (a.colour || 'plain') + '">' + App.icon('alert', 20) + (a.colour ? a.colour + ' ' : '') + a.type + '</div>' +
        '<h2 class="serif sheet-h">' + App.esc(a.name) + '</h2>' +
        '<p class="al-meta">' + [App.esc(a.area), when, a.issued ? 'issued ' + stamp(a.issued) : ''].filter(Boolean).join(' · ') + '</p>' +
        '<div class="al-text">' + App.esc(a.text) + '</div></section>';
    }).join('') : '<h2 class="serif sheet-h">No weather alerts</h2>') +
      '<p class="al-src">Data source: Environment and Climate Change Canada · ' + App.alertsChecked() + '</p></div>', { cls: 'sheet--wide' });
  };

  // ------------------------------------------------------------ a new warning while another tab is up
  // Today and Weather show alerts anyway; a recipe can stay open for 40 minutes, so say it there.
  function hideBanner() {
    clearTimeout(bannerTimer);
    App.$('#banners').innerHTML = '';
  }
  function announce() {
    var list = App.alerts(), fresh = null;
    list.forEach(function (a) {
      var k = a.name + a.colour;
      if (a.type === 'warning' && !seen[k] && !fresh) fresh = a;
      seen[k] = 1;
    });
    if (!fresh || App.mode !== 'day' || App.current === 'home' || App.current === 'weather') return;
    App.$('#banners').innerHTML = '<div class="banner is-in al--' + fresh.colour + '">' + App.icon('alert', 34) +
      '<div class="banner-text"><b>' + App.esc(fresh.name) + '</b><span>' + App.esc([fresh.area, App.alertWhen(fresh)].filter(Boolean).join(' · ')) + '</span></div>' +
      '<button class="banner-btn" data-alerts>Details</button><button class="banner-btn" data-banner-x>Dismiss</button></div>';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(hideBanner, 5 * 60000);
  }

  // ------------------------------------------------------------ loading
  function set(list, t) {
    all = list.sort(function (a, b) { return score(b) - score(a); });
    checked = t;
    App.emit('weather');
  }
  function refresh() {
    clearTimeout(timer);
    var x = +D.location.longitude, y = +D.location.latitude, n = 0.02;
    var stop = new AbortController(), late = setTimeout(function () { stop.abort(); }, TIMEOUT);
    fetch('https://geo.weather.gc.ca/geomet?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=Current-Alerts' +
      '&outputFormat=application/json&BBOX=' + [y - n, x - n, y + n, x + n].map(function (v) { return v.toFixed(3); }).join(',') + ',EPSG:4326',
      { cache: 'no-store', signal: stop.signal })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        // A server error can still be a 200: never read that as "no alerts".
        if (!j || !Array.isArray(j.features)) throw new Error('unexpected answer');
        var t = Date.now();
        failed = false; failures = 0;
        set(j.features.filter(function (f) {
          return f.properties && f.properties.status_en !== 'ended' && covers(f.geometry, x, y);
        }).map(shape), t);
        announce();
        try { localStorage.setItem(KEY, JSON.stringify({ t: t, x: x, y: y, list: all })); } catch (e) { /* full or blocked */ }
      })
      .catch(function () { failed = true; failures++; /* keep the last alerts until they expire */ })
      .then(function () {
        clearTimeout(late);
        clearTimeout(timer);
        timer = setTimeout(refresh, failures ? Math.min(EVERY, 15000 * Math.pow(2, failures - 1)) : EVERY);
      });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-alerts]')) { hideBanner(); App.openAlerts(); }
    else if (e.target.closest('[data-banner-x]')) hideBanner();
  });
  App.on('ready', function () {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && c.x === +D.location.longitude && c.y === +D.location.latitude) set(c.list, c.t);
    } catch (e) { /* ignore a bad cache */ }
    refresh();
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - checked > EVERY) refresh();
  });
})();
