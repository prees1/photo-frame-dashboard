// The other layouts for Today, chosen in Settings (home.js draws the standard one):
//   timeline  the day from left to right, with the weather, a "now" line and dinner on it
//   week      today and the next four days side by side, each with weather, events and dinner
//   photo     a large photo from the albums, with the essentials beside it
// Each has html(parts), drawn every minute and whenever data changes, and may have after(el) for
// what depends on the space there is. Taps are handled in home.js (data-ev, data-meal-day,
// data-day, data-go). parts: home.js's commutes() and phase().
(function () {
  'use strict';
  var D = window.DATA, L = App.homeLayouts = {};

  // ------------------------------------------------------------ shared pieces
  function clock() {
    var n = App.now();
    return '<div class="hl-clock" data-go="calendar"><b class="num">' + App.fmt.time(n, false) + '</b>' +
      '<span class="serif">' + App.fmt.day(n) + '<br>' + App.fmt.month(n) + ' ' + n.getDate() + '</span></div>';
  }
  function hiLo(d) { return '<span class="hl-hl num"><small>High</small>' + d.hi + '°<small>Low</small>' + d.lo + '°</span>'; }
  // Today's weather, large, with the alert or forecast line under it.
  function weather() {
    var w = App.weatherNow();
    return '<div class="hl-right"><div class="hl-now" data-go="weather">' + App.wxIcon(w.cond, 56) + '<b class="num">' + w.temp + '°</b>' + hiLo(w) + '</div>' + say() + '</div>';
  }
  // The current alert, or the one-line forecast.
  function say() {
    var al = App.alerts(), w = App.weatherNow();
    if (al.length) return App.alertBar(al[0], al.length - 1);
    return '<div class="hl-say serif" data-go="weather"><i>' + w.summary + '.</i>' + (w.stale ? ' <small>(' + w.stale + ')</small>' : ' ' + w.advice + '.') + '</div>';
  }
  function dayWx(day) {
    var W = D.weather;
    return W && W.days ? W.days.filter(function (d) { return App.sameDay(d.date, day); })[0] || null : null;
  }
  function cars(limit) {
    return App.transitNow().slice(0, limit).map(function (s) {
      return '<div class="hl-car"><b class="hl-route num">' + App.esc(s.route) + '</b><span><b>' + App.esc(s.name) + '</b><small>' + App.esc(s.toward) + '</small></span>' +
        '<em class="num">' + (!s.mins.length ? '–' : s.mins[0] === 0 ? 'Due' : s.mins[0] + '<i>min</i>') + '</em></div>';
    }).join('');
  }
  function keep(e) { return !App.isBinReminder(e); }
  function multiDay(e) { return !App.sameDay(e.start, new Date(+e.end - 1)); }
  // Everything on a day that isn't over: all-day first, then by time.
  function eventsOn(day) {
    var now = App.now();
    return App.allDayOn(day).filter(keep).concat(App.timedOn(day).filter(function (e) { return keep(e) && e.end > now; }));
  }
  function when(e, day) {
    if (e.allDay) return 'All day';
    if (e.start <= App.now() && App.sameDay(day, App.now())) return 'Now · ' + App.untilText(e);
    return e.start < day ? 'Until ' + App.fmt.time(e.end) : App.fmt.time(e.start);
  }
  function dinnerName(day) {
    var dn = App.dinnerOn(day);
    return dn ? App.esc(dn.name) : App.planned(day) ? 'No dinner planned' : 'Not planned yet';
  }
  function fresh(dn) { return dn.recipe && dn.recipe.totalMinutes && !dn.recipe.reheat ? dn.recipe.totalMinutes : 0; }
  function bins() { return App.binsTomorrow().map(function (b) { return b.label; }).join(' + '); }
  // In the evening, tomorrow says when everyone has to leave.
  function leaving(day, evening) {
    if (!evening || !App.sameDay(day, App.addDays(App.now(), 1))) return '';
    var list = App.commutesOn(day);
    return list.length ? '<div class="hl-leave">' + App.icon('door', 18) + list.map(function (p) {
      return '<span><b>' + App.esc(p.name) + '</b> ' + App.fmt.time(p.leave, false) + '</span>';
    }).join('') + '</div>' : '';
  }

  // ------------------------------------------------------------ timeline
  var TOP = 142, GAP = 6, MIN_W = 212;
  function hm(day, h) { var d = new Date(day); d.setHours(Math.floor(h), Math.round(h % 1 * 60), 0, 0); return d; }

  function dayItems(today) {
    var now = App.now(), dn = App.dinnerOn(today), prep = App.prepOn(today), out = [];
    // Events over several days go in the heading, so they don't stretch the day.
    App.timedOn(today).filter(function (e) { return keep(e) && !multiDay(e); }).forEach(function (e) {
      var cur = e.start <= now && e.end > now, leave = e.travel && e.start > now ? ' · leave ' + App.fmt.time(App.leaveBy(e), false) : '';
      out.push({
        from: e.start, to: e.end, cls: 'is-ev', attr: 'data-ev="' + e.id + '"', title: e.title,
        sub: cur ? 'Now · ' + App.untilText(e) : App.fmt.time(e.start) + leave
      });
    });
    if (prep && prep.start) {
      var p = prep.start.split(':'), s = hm(today, +p[0] + p[1] / 60);
      out.push({ from: s, to: new Date(+s + (prep.totalMinutes || 60) * 6e4), cls: 'is-prep', attr: 'data-meal-day="' + (+today) + '" data-meal-type="prep"', title: 'Prep session', sub: App.fmt.time(s) + (prep.totalMinutes ? ' · ' + App.fmt.mins(prep.totalMinutes) : '') });
    }
    if (dn) {
      // Plans don't say when dinner is: family.json's "dinnerTime" (6 PM unless set).
      var at = hm(today, D.dinnerTime), cook = fresh(dn), start = new Date(+at - cook * 6e4), warn = App.fridgeWarning(dn);
      out.push({ from: start, to: new Date(+at + 30 * 6e4), cls: 'is-dinner', attr: 'data-meal-day="' + (+today) + '"', title: dn.name, sub: warn || (cook ? 'Start by ' + App.fmt.time(start) : 'Dinner around ' + App.fmt.hour(at)) });
    }
    if (bins()) out.push({ from: hm(today, 19), to: hm(today, 22), cls: 'is-bins', attr: 'data-day="' + (+today) + '"', title: 'Bins out', sub: bins() });
    return out.sort(function (a, b) { return a.from - b.from; });
  }

  function soonCard(day, evening) {
    var wx = dayWx(day), list = eventsOn(day), hol = App.holiday(day);
    return '<div class="card tl-day"><div class="tl-day-h" data-day="' + (+day) + '"><span class="label">' + App.fmt.rel(day) + '</span>' +
      (hol ? '<b class="h-ag-hol">' + App.esc(hol) + '</b>' : '') +
      (wx ? '<span class="tl-day-wx num">' + App.wxIcon(wx.c, 28) + wx.hi + '° / ' + wx.lo + '°</span>' : '') + '</div>' +
      '<div class="tl-day-ev">' + (list.length ? list.slice(0, 2).map(function (e) {
        return '<button data-ev="' + e.id + '"><small>' + when(e, day) + '</small><b>' + App.esc(e.title) + '</b></button>';
      }).join('') : '<i class="serif">Nothing on</i>') + '</div>' +
      (list.length > 2 ? '<button class="hl-more" data-day="' + (+day) + '">+' + (list.length - 2) + ' more</button>' : '') +
      (leaving(day, evening) || '<button class="hl-dn" data-meal-day="' + (+day) + '">' + App.icon('utensils', 18) + '<span>' + dinnerName(day) + '</span></button>') + '</div>';
  }

  L.timeline = {
    html: function (parts) {
      var now = App.now(), today = App.dayStart(now), evening = parts.phase() === 'evening';
      var go = parts.commutes(), stops = cars(2);
      var ad = App.allDayOn(today).filter(keep).concat(App.timedOn(today).filter(function (e) { return keep(e) && multiDay(e) && e.end > now; }));
      return '<div class="hl-top">' + clock() + weather() + '</div>' + go +
        '<div class="tl card"><div class="tl-head"><span class="label">Your day</span><span class="tl-ad">' + ad.slice(0, 3).map(function (e) {
          return '<button class="h-sum-chip" data-ev="' + e.id + '">' + App.esc(e.title) + (e.allDay ? '' : e.start > now ? ' · from ' + App.fmt.time(e.start) : ' · ' + App.untilText(e)) + '</button>';
        }).join('') + (ad.length > 3 ? '<button class="hl-more" data-day="' + (+today) + '">+' + (ad.length - 3) + '</button>' : '') + '</span></div><div class="tl-body"></div></div>' +
        '<div class="tl-soon">' + soonCard(App.addDays(today, 1), evening) + soonCard(App.addDays(today, 2)) +
        (stops ? '<div class="card tl-cars">' + stops + '</div>' : soonCard(App.addDays(today, 3))) + '</div>';
    },
    // The day itself, once its card has a size.
    after: function (el) {
      var body = el.querySelector('.tl-body'), W = body.clientWidth, H = body.clientHeight;
      if (!W || !H) return;
      var now = App.now(), today = App.dayStart(now), items = dayItems(today), html = '';
      var hrs = function (t) { return (t - today) / 36e5; };
      // 7 AM to 10 PM, stretched for anything earlier or later (and for now).
      var a = Math.min(7, Math.floor(hrs(now))), b = Math.max(22, Math.ceil(hrs(now) + .1));
      items.forEach(function (x) { a = Math.min(a, Math.floor(hrs(x.from))); b = Math.max(b, Math.ceil(hrs(x.to))); });
      b = Math.min(b, 24);
      var x = function (h) { return (h - a) / (b - a) * W; };
      for (var h = a; h < b; h += b - a > 16 ? 3 : 2) {
        var t = hm(today, h), f = D.weather ? D.weather.hours.filter(function (o) { return +o.time === +t; })[0] : null;
        html += '<div class="tl-hr' + (h + 1 < hrs(now) ? ' is-past' : '') + '" style="left:' + x(h) + 'px"><b>' + App.fmt.hour(t) + '</b>' + (f ? App.wxIcon(f.c, 28) + '<span class="num">' + f.t + '°</span>' : '') + '</div>';
      }
      // Each block goes in the first lane with room: dinner, then what's still to come, then what's over. A
      // short one is widened so its name fits: forwards, or backwards once it's over.
      var lanes = [], max = Math.max(1, Math.floor((H - TOP + GAP) / (44 + GAP))), over = 0;
      var past = function (it) { return it.to <= now; };
      var rank = function (it) { return past(it) ? 2 : it.cls === 'is-dinner' ? 0 : 1; };
      items.slice().sort(function (p, q) { return rank(p) - rank(q) || p.from - q.from; }).forEach(function (it) {
        var x0 = x(hrs(it.from)), x1 = x(hrs(it.to));
        it.w = Math.max(MIN_W, x1 - x0);
        it.l = Math.max(0, Math.min(past(it) ? x1 - it.w : x0, W - it.w));
        var free = function (l) { return l.every(function (o) { return o.l >= it.l + it.w + GAP || o.l + o.w + GAP <= it.l; }); };
        for (var i = 0; i < lanes.length && !free(lanes[i]); i++);
        if (i >= max) { over++; it.lane = -1; return; }
        (lanes[i] = lanes[i] || []).push(it); it.lane = i;
      });
      var lh = Math.min(84, Math.floor((H - TOP + GAP) / Math.max(1, lanes.length)) - GAP);
      items.forEach(function (it) {
        if (it.lane < 0) return;
        html += '<button class="tl-ev ' + it.cls + (past(it) ? ' is-past' : '') + (lh < 62 ? ' is-slim' : '') + '" ' + it.attr +
          ' style="left:' + it.l + 'px;width:' + it.w + 'px;top:' + (TOP + it.lane * (lh + GAP)) + 'px;height:' + lh + 'px"><b>' + App.esc(it.title) + '</b><span>' + App.esc(it.sub) + '</span></button>';
      });
      if (!items.length) html += '<div class="tl-none serif"><i>Nothing on today</i></div>';
      var nx = x(hrs(now));
      html = '<div class="tl-now" style="left:' + nx + 'px"></div>' + html + '<b class="tl-now-l" style="left:' + Math.max(26, Math.min(W - 26, nx)) + 'px">Now</b>';
      body.innerHTML = html;
      body.parentNode.setAttribute('style', App.calStyle());
      if (over) el.querySelector('.tl-head').insertAdjacentHTML('beforeend', '<button class="hl-more" data-day="' + (+today) + '">+' + over + ' more</button>');
    }
  };

  // ------------------------------------------------------------ week board
  function column(day, i, evening) {
    var isToday = i === 0, wx = dayWx(day), hol = App.holiday(day), prep = App.prepOn(day), dn = App.dinnerOn(day);
    var warn = App.fridgeWarning(dn), cook = isToday && dn ? fresh(dn) : 0, rows = '';
    if (isToday && bins()) rows += '<div class="wb-ev is-bins"><small>Bins out tonight</small><b>' + bins() + '</b></div>';
    // Today: what has a time first, then what's on all day or runs on.
    var list = eventsOn(day), runs = function (e) { return e.allDay || multiDay(e); };
    if (isToday) list = list.filter(function (e) { return !runs(e); }).concat(list.filter(runs));
    rows += list.map(function (e) {
      var leave = isToday && e.travel && e.start > App.now() ? ' · leave ' + App.fmt.time(App.leaveBy(e), false) : '';
      return '<button class="wb-ev" data-ev="' + e.id + '"><small>' + when(e, day) + leave + '</small><b>' + App.esc(e.title) + '</b></button>';
    }).join('');
    if (prep) rows += '<button class="wb-ev is-prep" data-meal-day="' + (+day) + '" data-meal-type="prep"><small>' + (prep.start ? App.fmt.time(hm(day, +prep.start.split(':')[0] + prep.start.split(':')[1] / 60)) : 'Any time') + '</small><b>Prep session</b></button>';
    return '<div class="wb-col' + (isToday ? ' is-today' : '') + '">' +
      '<div class="wb-h" data-day="' + (+day) + '"><b>' + (isToday ? 'Today' : App.fmt.dayShort(day)) + '</b><span class="num">' + day.getDate() + '</span></div>' +
      '<div class="wb-wx" data-go="weather">' + (wx ? isToday ? App.icon(wx.c, 38) : App.wxIcon(wx.c, 38) : '') +
      (wx ? '<span class="num">' + wx.hi + '° <i>' + wx.lo + '°</i></span>' : '') + '</div>' +
      (hol ? '<b class="h-ag-hol">' + App.esc(hol) + '</b>' : '') +
      '<div class="wb-list" data-of="' + (+day) + '">' + (rows || '<i class="serif wb-free">Nothing on</i>') + '</div>' + leaving(day, evening) +
      '<button class="wb-dn" data-meal-day="' + (+day) + '"><small>' + App.icon('utensils', 16) + 'Dinner</small><b class="serif' + (dn ? '' : ' is-none') + '">' + dinnerName(day) + '</b>' +
      (warn && dn ? '<em>' + App.esc(isToday ? warn : 'Check storage') + '</em>' : cook ? '<span>' + App.fmt.mins(cook) + ' to make</span>' : '') + '</button></div>';
  }
  L.week = {
    html: function (parts) {
      var today = App.dayStart(App.now()), evening = parts.phase() === 'evening', stops = cars(3);
      return '<div class="hl-top">' + clock() + (stops ? '<div class="wb-cars">' + stops + '</div>' : '') + weather() + '</div>' + parts.commutes() +
        '<div class="wb" style="' + App.calStyle() + '">' + [0, 1, 2, 3, 4].map(function (i) { return column(App.addDays(today, i), i, evening); }).join('') + '</div>';
    },
    // What doesn't fit in a day becomes "+N more".
    after: function (el) {
      App.$$('.wb-list', el).forEach(function (l) {
        if (l.scrollHeight <= l.clientHeight + 1) return;
        var more = document.createElement('button'), n = 0;
        more.className = 'hl-more'; more.dataset.day = l.dataset.of;
        l.appendChild(more);
        while (l.children.length > 1 && (n === 0 || l.scrollHeight > l.clientHeight + 1)) {
          l.removeChild(l.children[l.children.length - 2]);
          more.textContent = '+' + (++n) + ' more';
        }
      });
    }
  };

  // ------------------------------------------------------------ photo
  // The next thing today, else tomorrow's first.
  function nextCard() {
    var now = App.now(), e = App.nextEvent(), head = '', sub = '', day = App.addDays(App.dayStart(now), 1);
    if (e) {
      var m = (App.leaveBy(e) - now) / 6e4;
      head = 'Next · in ' + App.fmt.mins((e.start - now) / 6e4);
      sub = App.fmt.time(e.start) + (e.travel ? (m <= 0 ? ' · leave now' : ' · leave ' + App.fmt.time(App.leaveBy(e), false)) : '');
    } else {
      e = App.timedOn(day).filter(function (x) { return keep(x) && x.start >= day; })[0];
      if (!e) return '<div class="hp-next is-free" data-go="calendar"><b class="serif">Nothing else today</b></div>';
      head = 'Tomorrow, first up'; sub = App.fmt.time(e.start);
    }
    return '<button class="hp-next" style="' + App.calStyle() + '" data-ev="' + e.id + '"><small>' + head + '</small><b class="serif">' + App.esc(e.title) + '</b><span>' + sub + '</span></button>';
  }
  var show = null;
  L.photo = {
    // The frame stays put between redraws, so the photo doesn't restart every minute.
    frame: '<div class="hp-pic" data-go="photos"><div class="hp-stage"></div><div class="hp-shade"></div><div class="hp-clock"></div></div><div class="hp-side"></div>',
    html: function (parts, el) {
      var n = App.now(), today = App.dayStart(n), tm = App.addDays(today, 1), w = App.weatherNow(), wx = dayWx(tm), dn = App.dinnerOn(today), warn = App.fridgeWarning(dn);
      var ad = App.allDayOn(n).filter(keep), stops = cars(3), first = eventsOn(tm)[0], cook = dn ? fresh(dn) : 0, evening = parts.phase() === 'evening';
      el.querySelector('.hp-clock').innerHTML = '<b class="num">' + App.fmt.time(n, false) + '</b><span class="serif">' + App.fmt.day(n) + ', ' + App.fmt.month(n) + ' ' + n.getDate() + '</span>' +
        (window.DATA.photos.length ? '' : '<small>Add photos to the shared album and they’ll appear here.</small>');
      // data-drop: what goes first when it doesn't all fit (highest number first).
      el.querySelector('.hp-side').innerHTML =
        '<div class="hl-now" data-go="weather">' + App.wxIcon(w.cond, 64) + '<b class="num">' + w.temp + '°</b>' + hiLo(w) + '</div>' + say() +
        parts.commutes() + nextCard() +
        (ad.length ? '<div class="h-allday" data-drop="3">' + ad.slice(0, 2).map(function (e) { return '<button class="h-sum-chip" data-ev="' + e.id + '">' + App.esc(e.title) + '</button>'; }).join('') + '</div>' : '') +
        (bins() ? '<div class="hp-line" data-drop="1">' + App.icon('bin', 24) + '<span><b>Bins out tonight:</b> ' + bins() + '</span></div>' : '') +
        '<button class="hp-dn" data-drop="2" data-meal-day="' + (+today) + '"><small>Tonight’s dinner</small><b class="serif">' + dinnerName(today) + '</b>' + (warn || cook ? '<span>' + (warn ? App.esc(warn) : App.fmt.mins(cook) + ' to make') + '</span>' : '') + '</button>' +
        (stops ? '<div class="card hp-cars" data-drop="' + (evening ? 5 : 4) + '">' + stops + '</div>' : '') +
        '<div class="card hp-tm" data-drop="' + (evening ? 2 : 5) + '"><div class="tl-day-h" data-day="' + (+tm) + '"><span class="label">Tomorrow</span>' + (wx ? '<span class="tl-day-wx num">' + App.wxIcon(wx.c, 28) + wx.hi + '° / ' + wx.lo + '°</span>' : '') + '</div>' +
        (first ? '<button data-ev="' + first.id + '"><small>' + when(first, tm) + '</small><b>' + App.esc(first.title) + '</b></button>' : '<i class="serif">Nothing on</i>') + leaving(tm, evening) + '</div>';
    },
    after: function (el) {
      var side = el.querySelector('.hp-side');
      App.$$('[data-drop]', side).sort(function (a, b) { return b.dataset.drop - a.dataset.drop; }).forEach(function (x) {
        if (side.scrollHeight > side.clientHeight + 1) x.remove();
      });
    },
    // Called with the element while the photo is on screen, and with null when it isn't.
    run: function (el) {
      if (!el) { if (show) show.stop(); return; }
      var stage = el.querySelector('.hp-stage');
      if (!show || show.el !== stage) {
        if (show) show.stop();
        show = new App.Slideshow(stage, { layout: 'cover', interval: 60000, captions: false });
      }
      if (D.photos.length && !show.timer) show.start();
    }
  };
  App.on('photos', function () { if (show) show.refill(); });
})();
