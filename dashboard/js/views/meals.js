// Meals: this week's dinners (left; plus the prep session when the plan has one, and next week
// once it's uploaded) and the selected dinner's recipe or the prep steps (right).
// Data: weekly plans from the meal-planning agent, via js/mealplan.js.
(function () {
  'use strict';
  var D = window.DATA;
  // The week list folded to a strip of dates, for a bigger recipe. Remembered on this screen.
  var FOLD_KEY = 'hq-meals-folded', folded = false;
  try { folded = localStorage.getItem(FOLD_KEY) === '1'; } catch (e) { /* ignore */ }
  function setFolded(on) {
    folded = on;
    try { localStorage.setItem(FOLD_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
  }
  function foldButton() {
    return '<button class="ml-fold" data-fold aria-expanded="' + !folded + '" aria-label="' + (folded ? 'Show the week' : 'Hide the week') + '">' + App.icon('left', 24) + '</button>';
  }
  var V = { el: null, sel: null }; // sel: { type: 'dinner' | 'prep', day: Date }

  function at(day, hhmm, plusMin) {
    var p = hhmm.split(':'), d = new Date(day); d.setHours(+p[0], +p[1] + (plusMin || 0), 0, 0); return d;
  }

  // ------------------------------------------------------------ which days to list
  // This week = the plan that covers today (or the next one coming). Next week = a later plan.
  function weeks() {
    var today = App.dayStart(App.now()), plans = D.plans.slice().reverse(); // oldest first
    var cur = App.planFor(today) || plans.filter(function (p) { return App.dayStart(new Date(p.weekStart + 'T00:00')) > today; })[0] || null;
    var out = [];
    if (cur) out.push({ label: 'This week', plan: cur });
    else out.push({ label: 'This week', plan: null, days: [0, 1, 2, 3, 4, 5, 6].map(function (i) { return App.addDays(today, i); }) });
    var next = cur && plans.filter(function (p) { return p.weekStart > cur.weekStart; })[0];
    if (next) out.push({ label: 'Next week', plan: next });
    out.forEach(function (w) {
      if (w.plan) w.days = w.plan.days.map(function (d) { var a = d.date.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }).sort(function (a, b) { return a - b; });
    });
    return out;
  }

  // ------------------------------------------------------------ left column
  function row(d) {
    var now = App.now(), dn = App.dinnerOn(d), prep = App.prepOn(d), html = '';
    var past = d < App.dayStart(now), isToday = App.sameDay(d, now);
    var on = function (type) { return V.sel && V.sel.type === type && App.sameDay(V.sel.day, d) ? ' is-on' : ''; };
    if (prep) {
      html += '<button class="ml-prep' + on('prep') + (past ? ' is-past' : '') + '" data-type="prep" data-day="' + (+d) + '">' +
        App.icon('clock', 20) + '<span><b>Prep session</b><small>' + App.fmt.dayShort(d) + (prep.start ? ' · ' + App.fmt.time(at(d, prep.start)) : '') +
        (prep.totalMinutes ? ' · ' + App.recipe.mins(prep.totalMinutes) : '') + '</small></span></button>';
    }
    var sub = dn ? (dn.notes || dn.portion || (dn.recipe && dn.recipe.reheat) || '') : '';
    html += '<div class="ml-day' + (isToday ? ' is-today' : '') + (past ? ' is-past' : '') + '">' +
      '<div class="ml-dh"><b>' + App.fmt.dayShort(d) + '</b><span class="num">' + d.getDate() + '</span></div>' +
      (dn ? '<button class="ml-item' + on('dinner') + '" data-type="dinner" data-day="' + (+d) + '"><span>' + App.esc(dn.name) + '</span>' +
        (sub ? '<small>' + App.esc(sub) + '</small>' : '') + '</button>'
        : '<div class="ml-none serif"><i>' + (App.planned(d) ? 'No dinner planned' : 'Not planned yet') + '</i></div>') +
      '</div>';
    return html;
  }
  // Folded: just the date (tap for its dinner), and a clock for the prep session.
  function chip(d) {
    var now = App.now(), dn = App.dinnerOn(d);
    var cls = (App.sameDay(d, now) ? ' is-today' : '') + (d < App.dayStart(now) ? ' is-past' : '');
    var on = function (type) { return V.sel && V.sel.type === type && App.sameDay(V.sel.day, d) ? ' is-on' : ''; };
    var date = '<b>' + App.fmt.dayShort(d) + '</b><span class="num">' + d.getDate() + '</span>';
    return (App.prepOn(d) ? '<button class="ml-chip ml-chip--prep' + on('prep') + cls + '" data-type="prep" data-day="' + (+d) + '" aria-label="Prep session">' + App.icon('clock', 24) + '</button>' : '') +
      (dn ? '<button class="ml-chip' + on('dinner') + cls + '" data-type="dinner" data-day="' + (+d) + '" aria-label="' + App.esc(App.fmt.dayShort(d) + ' ' + d.getDate() + ': ' + dn.name) + '">' + date + '</button>'
        : '<div class="ml-chip is-none' + cls + '">' + date + '</div>');
  }
  function strip() {
    return foldButton() + weeks().map(function (w) { return '<div class="ml-chips">' + w.days.map(chip).join('') + '</div>'; }).join('');
  }
  function list() {
    var ws = weeks(), status = App.mealPlan;
    var head = '';
    if (!D.plans.length) head = '<div class="ml-wait">' + (status ? 'No meal plan uploaded yet.' : 'Getting the meal plan…') + '</div>';
    return head + ws.map(function (w, i) {
      return '<div class="ml-wk"><div class="ml-wh"><div class="label">' + w.label + (w.plan ? ' · from ' + App.fmt.monthShort(w.days[0]) + ' ' + w.days[0].getDate() : '') + '</div>' + (i === 0 ? foldButton() : '') + '</div>' +
        (w.plan && w.plan.summary && i === 0 ? '<p class="ml-sum serif">' + App.esc(w.plan.summary) + '</p>' : '') +
        w.days.map(row).join('') + '</div>';
    }).join('');
  }

  // ------------------------------------------------------------ right column
  // Keep this one in the recipe library, or open it there.
  function keepButton(dn) {
    if (App.library.by[dn.recipeId]) return '<button class="ml-keep is-on" data-open-recipe="' + dn.recipeId + '">' + App.icon('check', 22) + 'In Recipes</button>';
    if (!App.library.checked) return ''; // the library hasn't answered: don't offer what may be there
    return '<button class="ml-keep" data-keep="' + dn.recipeId + '" data-week="' + dn.week + '">' + App.icon('book', 22) + 'Save recipe</button>';
  }
  function keep(b) {
    b.disabled = true;
    App.saveRecipe(b.dataset.week, b.dataset.keep).then(function () { App.toast('Saved to Recipes', { icon: 'check', ms: 2500 }); })
      .catch(function () { b.disabled = false; App.toast('Couldn’t save it. Try again in a minute.', { icon: 'alert' }); });
  }
  function dinnerCard(d) {
    var dn = App.dinnerOn(d);
    if (!dn) return '<div class="ml-empty serif"><div>' + (App.planned(d) ? 'No dinner planned' : 'Nothing planned') + '<br><i>for ' + App.fmt.rel(d).toLowerCase() + '.</i></div></div>';
    var r = dn.recipe, warn = App.fridgeWarning(dn);
    return (r ? '<div class="ml-view">' + (r.table ? App.recipeViewSwitch() : '') + keepButton(dn) + '</div>' : '') + '<div class="label">' + App.fmt.rel(d) + ' · Dinner</div>' +
      '<h1 class="ml-title serif">' + App.esc(dn.name) + '</h1>' +
      (r ? App.recipe.facts(r) : '') +
      '<div class="ml-boxes">' + (warn ? App.recipe.box('bell', 'Storage', warn, 'ml-reheat--warn') : '') +
      (r && r.reheat ? App.recipe.box('bolt', 'Reheat', r.reheat) : '') +
      (dn.notes || dn.portion ? App.recipe.box('star', 'Note', [dn.notes, dn.portion].filter(Boolean).join(' · '), 'ml-reheat--note') : '') + '</div>' +
      (r ? App.recipe.body(r)
        : '<div class="ml-norecipe serif"><i>No recipe for this one.</i></div>');
  }
  function prepCard(d) {
    var p = App.prepOn(d);
    if (!p) return dinnerCard(d);
    var names = {};
    p.steps.forEach(function (s) { s.recipes.forEach(function (n) { names[n] = 1; }); });
    var t = 0;
    return '<div class="label">' + App.fmt.rel(d) + (p.start ? ' · ' + App.fmt.time(at(d, p.start)) : '') + '</div>' +
      '<h1 class="ml-title serif">Prep session</h1>' +
      '<div class="ml-facts">' +
      (p.totalMinutes ? '<span>' + App.icon('clock', 22) + '<b>' + App.recipe.mins(p.totalMinutes) + '</b></span>' : '') +
      (Object.keys(names).length ? '<span>' + App.icon('utensils', 22) + App.esc(Object.keys(names).join(', ')) + '</span>' : '') +
      '</div>' +
      '<ol class="ml-steps ml-prep-steps">' + p.steps.map(function (s, i) {
        var when = p.start ? App.fmt.time(at(d, p.start, t), false) : '';
        t += s.minutes || 0;
        return '<li><b class="num">' + (i + 1) + '</b><span>' + App.esc(s.text) +
          '<small>' + [when, s.minutes ? s.minutes + ' min' : '', s.recipes.join(', ')].filter(Boolean).map(App.esc).join(' · ') + '</small></span></li>';
      }).join('') + '</ol>';
  }

  // keep: a redraw of the same recipe (new data, other view) stays where it was scrolled.
  function render(keep) {
    if (!V.sel) enter();
    var old = keep && V.el.querySelector('.ml-recipe'), top = old ? old.scrollTop : 0;
    V.el.innerHTML = '<div class="meals' + (folded ? ' is-folded' : '') + '">' +
      '<div class="ml-week">' + (folded ? strip() : list()) + '</div>' +
      '<article class="ml-recipe card">' + (V.sel.type === 'prep' ? prepCard(V.sel.day) : dinnerCard(V.sel.day)) + '</article>' +
      '</div>';
    if (top) V.el.querySelector('.ml-recipe').scrollTop = top;
    var on = V.el.querySelector('.ml-week .is-on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }

  // Arriving: today's prep session if there's one and it's before 4 PM, otherwise tonight's dinner.
  function enter(opts) {
    if (opts && opts.day != null) { V.sel = { type: opts.type || 'dinner', day: App.dayStart(new Date(opts.day)) }; return; }
    var today = App.dayStart(App.now());
    V.sel = { type: App.prepOn(today) && App.now().getHours() < 16 ? 'prep' : 'dinner', day: today };
  }

  App.register('meals', {
    show: function (el, opts) {
      if (!V.el) {
        V.el = el;
        el.addEventListener('click', function (e) {
          var v = e.target.closest('[data-recipe-view]');
          if (v) { App.setRecipeView(v.dataset.recipeView); return; }
          var k = e.target.closest('[data-keep]');
          if (k) { keep(k); return; }
          var o = e.target.closest('[data-open-recipe]');
          if (o) { App.go('recipes', { rerender: true, id: o.dataset.openRecipe }); return; }
          if (e.target.closest('[data-fold]')) { setFolded(!folded); render(true); return; }
          var t = e.target.closest('[data-type]');
          if (!t) return;
          V.sel = { type: t.dataset.type, day: new Date(+t.dataset.day) };
          render();
          var sc = V.el.querySelector('.ml-recipe'); if (sc) sc.scrollTop = 0;
        });
      }
      // Home's cards open a specific day (opts.day/type); a plain rerender keeps the selection.
      var fresh = opts.day != null || !opts.rerender;
      if (fresh) enter(opts);
      render(!fresh);
    },
    // Cooking: with a recipe or the prep steps open, the screen stays put much longer.
    hold: function () {
      if (!V.sel) return 0;
      if (V.sel.type === 'prep' && App.prepOn(V.sel.day)) return App.recipe.COOKING;
      var dn = App.dinnerOn(V.sel.day);
      return dn && dn.recipe ? App.recipe.COOKING : 0;
    },
    resume: function () { enter(); render(); }
  });
  App.on('recipes', function () { if (V.el && V.el.firstChild) render(true); });
  App.on('minute', function (n) {
    if (n.getHours() === 0 && n.getMinutes() === 0 && V.el) {
      if (App.current !== 'meals') enter(); // don't swap a recipe that's open
      render(true);
    }
  });
})();
