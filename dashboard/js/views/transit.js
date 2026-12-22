// Transit: every streetcar at the nearby stops ("transitBoard" in family.json), by corner and
// direction. Cars due sooner than the walk to the stop are left out (js/transit.js).
(function () {
  'use strict';
  var D = window.DATA, V = {};

  // Night routes (3xx) get the Blue Night colour.
  function badge(route, big) {
    return '<b class="tr-r num' + (/^3\d\d$/.test(route) ? ' tr-r--night' : '') + (big ? ' tr-r--big' : '') + '">' + App.esc(route) + '</b>';
  }

  function when(m) { return m === 0 ? 'Due' : m + '<i>min</i>'; }

  function line(l) {
    var first = l.next[0], rest = l.next.slice(1);
    return '<div class="tr-line card">' +
      '<div class="tr-line-h"><b>' + App.esc(l.toward) + '</b>' +
        '<small>' + (l.street ? 'on ' + App.esc(l.street) + ' · ' : '') + l.routes.map(App.esc).join(' · ') + '</small></div>' +
      (first
        ? '<div class="tr-next">' + badge(first.route, true) +
            '<span class="tr-next-t num"><b>' + when(first.mins) + '</b><small>' + App.fmt.time(first.at, false) + '</small></span></div>' +
          '<div class="tr-more">' + rest.map(function (a) {
            return '<span class="tr-a">' + badge(a.route) + '<b class="num">' + when(a.mins) + '</b><small>' + App.fmt.time(a.at, false) + '</small></span>';
          }).join('') + '</div>'
        : '<div class="tr-none serif"><i>Nothing you can catch right now.</i></div>') +
      '</div>';
  }

  function place(p) {
    // A corner with more directions gets more room: one share per row of two cards.
    return '<section class="tr-place" style="flex-grow:' + Math.ceil(p.lines.length / 2) + '">' +
      '<div class="tr-place-h"><b>' + App.esc(p.name) + '</b>' +
        (p.walk ? '<small>' + p.walk + ' min walk · cars due sooner are left out</small>' : '') + '</div>' +
      '<div class="tr-lines">' + p.lines.map(line).join('') + '</div>' +
      '</section>';
  }

  function paint() {
    if (!V.el || !V.el.firstChild || App.current !== 'transit') return;
    var board = App.transitBoard(4); // the next one big, three more on one line
    V.el.firstChild.innerHTML = board
      ? board.map(place).join('')
      : '<div class="tr-wait serif"><i>' + (D.transitBoard.length ? 'Getting the streetcars…' : 'No stops set up. Add "transitBoard" to family.json.') + '</i></div>';
  }

  App.register('transit', {
    show: function (el) {
      V.el = el;
      if (!el.firstChild) el.innerHTML = '<div class="tr"></div>';
      paint();
    },
    resume: paint
  });
  App.on('transit', paint);
  App.on('minute', paint); // the countdowns move between checks
  // No stops, no tab.
  App.on('ready', function () {
    var b = document.querySelector('.rail-item[data-go="transit"]');
    if (b) b.hidden = !D.transitBoard.length;
  });
})();
