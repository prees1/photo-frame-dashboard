// The recipe library, kept by the Worker (./recipes, see worker/library.js) apart from the weekly
// plans. The frame asks which recipes there are, then only for the ones that are new or changed,
// and keeps them all in localStorage: search and viewing work offline.
// Checked every 30 minutes, and when the Recipes tab opens. On the dev server without a Worker,
// the example plan's recipes stand in.
(function () {
  'use strict';
  var D = window.DATA;
  var KEY = 'hq-recipes', EVERY = 30 * 60000, SOON = 60000, BATCH = 50, GRACE = 10 * 60000;
  var timer = null, failures = 0, busy = false, just = {};
  // by: { id: { updatedAt, recipe } }. checked: when the Worker last answered, or 0.
  App.library = { by: {}, checked: 0, error: null };

  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // D.recipes: the library in name order, each with its text ready to search.
  function index() {
    D.recipes = Object.keys(App.library.by).map(function (id) {
      var r = App.library.by[id].recipe;
      return {
        id: id, recipe: r, name: plain(r.name), tags: (r.tags || []).map(plain),
        items: r.ingredients.map(function (x) { return x.item || x.text; })
      };
    }).sort(function (a, b) { return a.recipe.name.localeCompare(b.recipe.name); });
  }
  function changed(save) {
    index();
    if (save) try { localStorage.setItem(KEY, JSON.stringify(App.library.by)); } catch (e) { /* full: fetched again after a restart */ }
    App.emit('recipes');
  }

  // Every word must start a word of the name, a tag or an ingredient. Names first. `why` is the
  // ingredient that matched, when the name and tags don't say.
  App.searchRecipes = function (q, tag) {
    var words = plain(q).split(/\s+/).filter(Boolean), t = plain(tag);
    function has(text, w) { return (' ' + text.replace(/[^a-z0-9]+/g, ' ')).indexOf(' ' + w) >= 0; }
    return D.recipes.map(function (r) {
      if (t && r.tags.indexOf(t) < 0) return null;
      var rank = 0, why = '';
      for (var i = 0; i < words.length; i++) {
        var w = words[i].replace(/[^a-z0-9]/g, '');
        if (!w || has(r.name, w)) continue;
        if (has(r.tags.join(' '), w)) { rank = Math.max(rank, 1); continue; }
        var hit = r.items.filter(function (x) { return has(plain(x), w); })[0];
        if (!hit) return null;
        rank = 2; why = why || hit;
      }
      return { id: r.id, recipe: r.recipe, rank: rank, why: why };
    }).filter(Boolean).sort(function (a, b) { return a.rank - b.rank; });
  };
  // The tags in use, commonest first.
  App.recipeTags = function () {
    var n = {}, name = {};
    D.recipes.forEach(function (r) { r.tags.forEach(function (t, i) { n[t] = (n[t] || 0) + 1; name[t] = name[t] || r.recipe.tags[i]; }); });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || (a < b ? -1 : 1); }).map(function (t) { return name[t]; });
  };

  function get(path) {
    return fetch(path, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function sync() {
    if (busy) return;
    busy = true;
    clearTimeout(timer);
    var by = {}, moved = false;
    get('recipes').then(function (data) {
      var old = App.library.by, want = [], now = Date.now();
      data.recipes.forEach(function (x) {
        if (old[x.id]) by[x.id] = old[x.id];
        if (!old[x.id] || old[x.id].updatedAt !== x.updatedAt) want.push(x.id);
      });
      // One just saved here can take a minute to show up in the Worker's list.
      Object.keys(just).forEach(function (id) { if (now - just[id] < GRACE && old[id]) by[id] = old[id]; });
      moved = want.length > 0 || Object.keys(old).some(function (id) { return !by[id]; });
      var next = function () {
        if (!want.length) return null;
        return get('recipes?ids=' + want.splice(0, BATCH).join(',')).then(function (d) {
          d.recipes.forEach(function (x) { by[x.id] = { updatedAt: x.updatedAt, recipe: x.recipe }; });
          return next();
        });
      };
      return next();
    }).then(function () {
      // Saved while this was running: keep it.
      Object.keys(just).forEach(function (id) { if (!by[id] && Date.now() - just[id] < GRACE && App.library.by[id]) by[id] = App.library.by[id]; });
      var first = !App.library.checked;
      App.library = { by: by, checked: Date.now(), error: null };
      failures = 0;
      timer = setTimeout(sync, EVERY);
      if (moved || first) changed(moved);
    }).catch(function (err) {
      if (import.meta.env.DEV && !App.library.checked) return example();
      App.library.error = String(err && err.message || err);
      failures++;
      timer = setTimeout(sync, Math.min(EVERY, 30000 * Math.pow(2, failures - 1)));
      if (failures === 1) App.emit('recipes');
    }).then(function () { busy = false; });
  }
  function example() {
    return get('meal-plan.example.json').then(function (p) {
      Object.keys(p.recipes).forEach(function (id) { App.library.by[id] = { updatedAt: '', recipe: p.recipes[id] }; });
      changed(false);
    });
  }
  // The Recipes tab was opened: look for new ones, unless that was done a moment ago.
  App.checkRecipes = function () { if (Date.now() - App.library.checked > SOON) sync(); };

  // Copy a recipe from a weekly plan into the library.
  App.saveRecipe = function (weekStart, id) {
    return fetch('recipes', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ weekStart: weekStart, id: id }) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (x) {
        just[id] = Date.now();
        App.library.by[id] = { updatedAt: x.updatedAt, recipe: x.recipe };
        changed(true);
      });
  };

  try { App.library.by = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; index(); } catch (e) { App.library.by = {}; index(); }
  App.on('ready', sync);
})();
