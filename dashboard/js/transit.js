// Live streetcar and bus times from the TTC's public real-time feed (Umo / NextBus; free, no key,
// CORS-enabled). Two lists in family.json, fetched together in one request:
//   "transit": the stops on Today and the idle screen, one route each:
//     { "route": "504", "stop": "<stop tag>", "name": "King", "toward": "Westbound", "walk": 5 }
//   "transitBoard": the Transit tab, every route at a few nearby stops, by direction:
//     { "name": "<corner>", "walk": 5, "lines": [
//       { "toward": "Northbound", "street": "<street>", "stop": "<stop tag>", "routes": ["504", "304"] } ] }
// "stop" is the feed's stop tag, which is one direction of travel. "walk" is the minutes it takes to
// get to that stop: anything due sooner than that is treated as already gone and left out.
// Checks every minute while the screen is on (the dashboard or the idle screen), not at night.
(function () {
  'use strict';
  var D = window.DATA;
  var URL = 'https://webservices.umoiq.com/service/publicJSONFeed?command=predictionsForMultiStops&a=ttc';
  var EVERY = 60000, STALE = 10 * 60000, MIN = 60000;
  var timer = null, failures = 0;

  function list(x) { return x == null ? [] : [].concat(x); }
  function key(route, stop) { return route + '|' + stop; }

  // Every route|stop pair either list asks for, once each.
  function pairs() {
    var seen = {}, out = [];
    function add(r, s) { var k = key(r, s); if (!seen[k]) { seen[k] = 1; out.push(k); } }
    D.transitStops.forEach(function (s) { add(s.route, s.stop); });
    D.transitBoard.forEach(function (p) {
      p.lines.forEach(function (l) { l.routes.forEach(function (r) { add(r, l.stop); }); });
    });
    return out;
  }

  // Arrival times (ms) by route|stop.
  function shape(j) {
    var by = {};
    list(j.predictions).forEach(function (p) {
      var times = [];
      list(p.direction).forEach(function (d) {
        list(d.prediction).forEach(function (x) { times.push(+x.epochTime); });
      });
      by[key(p.routeTag, p.stopTag)] = times.sort(function (a, b) { return a - b; });
    });
    return by;
  }

  function wanted() { return pairs().length && (App.mode === 'day' || App.mode === 'ambient') && !document.hidden; }

  function refresh() {
    clearTimeout(timer);
    if (!wanted()) return;
    var q = pairs().map(function (k) { return '&stops=' + encodeURIComponent(k); }).join('');
    fetch(URL + q, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        D.transit = { by: shape(j), fetched: Date.now() };
        failures = 0;
        App.emit('transit');
        timer = setTimeout(refresh, EVERY);
      })
      .catch(function () {
        failures++;
        timer = setTimeout(refresh, Math.min(5 * 60000, 15000 * Math.pow(2, failures - 1)));
      });
  }

  function fresh() { return D.transit && Date.now() - D.transit.fetched <= STALE; }

  // Arrivals you can still make: due no sooner than the walk to the stop (or, with no walk, not
  // more than 30 seconds ago).
  function catchable(times, walk, now) {
    var from = walk > 0 ? now + walk * MIN : now - 30000;
    return times.filter(function (t) { return t >= from; });
  }
  function mins(t, now) { return Math.max(0, Math.floor((t - now) / MIN)); }

  // Today and the idle screen: the next three arrivals at each "transit" stop.
  App.transitNow = function () {
    if (!fresh()) return [];
    var now = Date.now();
    return D.transitStops.map(function (s) {
      var next = catchable(D.transit.by[key(s.route, s.stop)] || [], s.walk, now).slice(0, 3);
      return {
        route: s.route, name: s.name || '', toward: s.toward || '',
        mins: next.map(function (t) { return mins(t, now); }),
        at: next.map(function (t) { return new Date(t); })
      };
    });
  };

  // The Transit tab: each corner's directions, every route there merged in arrival order.
  // null until the first answer arrives (or when it's stale).
  App.transitBoard = function (count) {
    if (!fresh()) return null;
    var now = Date.now();
    return D.transitBoard.map(function (p) {
      return {
        name: p.name, walk: p.walk,
        lines: p.lines.map(function (l) {
          var all = [];
          l.routes.forEach(function (r) {
            catchable(D.transit.by[key(r, l.stop)] || [], p.walk, now).forEach(function (t) {
              all.push({ route: r, t: t });
            });
          });
          all.sort(function (a, b) { return a.t - b.t; });
          return {
            toward: l.toward, street: l.street, routes: l.routes,
            next: all.slice(0, count || 5).map(function (a) {
              return { route: a.route, mins: mins(a.t, now), at: new Date(a.t) };
            })
          };
        })
      };
    });
  };

  App.on('ready', function () { if (pairs().length) refresh(); });
  App.on('mode', function () { if (wanted() && (!D.transit || Date.now() - D.transit.fetched > EVERY)) refresh(); });
  document.addEventListener('visibilitychange', function () { if (wanted()) refresh(); });
})();
