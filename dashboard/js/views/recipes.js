// Recipes: the whole library (js/library.js). Search, tags and the list on the left; the recipe on
// the right, drawn like Meals. Typing uses keys on the page, in the recipe's place, so the frame
// needs no keyboard app; a real keyboard works too.
(function () {
  'use strict';
  var D = window.DATA, MAX = 150, TAGS = 6;
  var FOLD_KEY = 'hq-recipes-folded';
  var V = { el: null, sel: null, q: '', tag: '', typing: false, folded: false };
  try { V.folded = localStorage.getItem(FOLD_KEY) === '1'; } catch (e) { /* ignore */ }
  function $(s) { return V.el.querySelector(s); }
  function open() { return V.sel && App.library.by[V.sel] ? App.library.by[V.sel].recipe : null; }

  // ------------------------------------------------------------ left: tags and list
  function tags() {
    var all = App.recipeTags(), some = all.slice(0, TAGS);
    if (V.tag && some.indexOf(V.tag) < 0) some = [V.tag].concat(some.slice(0, TAGS - 1));
    return some.map(function (t) {
      return '<button class="rc-tag' + (t === V.tag ? ' is-on' : '') + '" data-tag="' + App.esc(t) + '">' + App.esc(t) + '</button>';
    }).join('');
  }
  function list() {
    var found = App.searchRecipes(V.q, V.tag), lib = App.library;
    if (!D.recipes.length) {
      return '<div class="ml-wait">' + (lib.error ? 'Can’t reach the recipes right now.' : !lib.checked ? 'Getting the recipes…' : 'No recipes yet. Open a dinner in Meals and tap “Save recipe”, or add them through the API.') + '</div>';
    }
    if (!found.length) return '<div class="ml-wait">Nothing matches.</div>';
    return found.slice(0, MAX).map(function (x) {
      var r = x.recipe, sub = [r.totalMinutes ? App.recipe.mins(r.totalMinutes) : '', x.why ? 'with ' + x.why : (r.tags || []).join(', ')].filter(Boolean).join(' · ');
      return '<button class="ml-item' + (x.id === V.sel ? ' is-on' : '') + '" data-id="' + x.id + '"><span>' + App.esc(r.name) + '</span>' + (sub ? '<small>' + App.esc(sub) + '</small>' : '') + '</button>';
    }).join('') + (found.length > MAX ? '<div class="ml-wait">' + (found.length - MAX) + ' more. Search to narrow it down.</div>' : '');
  }

  // ------------------------------------------------------------ right: recipe, or the keys
  function source(s) {
    var m = /^https?:\/\/(?:www\.)?([^\/?#]+)/i.exec(s);
    return m ? m[1] : s;
  }
  function card(r) {
    if (!r) {
      var n = D.recipes.length;
      return '<div class="ml-empty serif"><div>' + (n ? n + (n === 1 ? ' recipe' : ' recipes') + '<br><i>Pick one, or search.</i>' : '<i>Your recipes will be here.</i>') + '</div></div>';
    }
    return (r.table ? '<div class="ml-view">' + App.recipeViewSwitch() + '</div>' : '') +
      '<div class="label">' + App.esc((r.tags || []).join(' · ') || 'Recipe') + '</div>' +
      '<h1 class="ml-title serif">' + App.esc(r.name) + '</h1>' + App.recipe.facts(r) +
      (r.reheat ? '<div class="ml-boxes">' + App.recipe.box('bolt', 'Reheat', r.reheat) + '</div>' : '') +
      App.recipe.body(r) + (r.source ? '<div class="rc-source">From ' + App.esc(source(r.source)) + '</div>' : '');
  }
  function keys() {
    return '<div class="rc-keys">' + ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map(function (row, i) {
      return '<div>' + row.split('').map(function (k) { return '<button data-key="' + k + '">' + k + '</button>'; }).join('') +
        (i === 3 ? '<button class="is-wide" data-key="back" aria-label="Delete">' + App.icon('back', 30) + '</button>' : '') + '</div>';
    }).join('') + '<div><button class="is-wide" data-key="clear">Clear</button><button class="is-space" data-key=" ">Space</button><button class="is-wide is-done" data-key="done">Done</button></div></div>';
  }

  // ------------------------------------------------------------ drawing
  function paintList() {
    var l = $('.rc-list'), top = l.scrollTop;
    $('.rc-tags').innerHTML = tags();
    l.innerHTML = list();
    l.scrollTop = top;
    $('.rc-x').hidden = !V.q;
  }
  function paintCard(keep) {
    var a = $('.ml-recipe'), top = keep ? a.scrollTop : 0;
    a.classList.toggle('is-typing', V.typing);
    a.innerHTML = V.typing ? keys() : card(open());
    a.scrollTop = top;
  }
  function paint(keep) {
    if (V.sel && !open() && App.library.checked) V.sel = null; // removed from the library
    $('.meals').classList.toggle('is-folded', V.folded && !V.typing);
    paintList();
    paintCard(keep);
  }
  function search(q) {
    V.q = q;
    if ($('input').value !== q) $('input').value = q;
    paintList();
    $('.rc-list').scrollTop = 0;
  }
  function typing(on) {
    if (V.typing === on) return;
    V.typing = on;
    if (!on) $('input').blur();
    paint();
  }
  function fold(on) {
    V.folded = on;
    try { localStorage.setItem(FOLD_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    paint(true);
  }

  function onKey(k) {
    if (k === 'done') typing(false);
    else if (k === 'clear') search('');
    else if (k === 'back') search(V.q.slice(0, -1));
    else if (V.q.length < 40) search(V.q + k);
  }
  function build(el) {
    V.el = el;
    el.innerHTML = '<div class="meals rc"><div class="rc-side">' +
      '<div class="rc-bar"><label class="rc-search">' + App.icon('search', 24) +
      '<input type="text" inputmode="none" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="40" placeholder="Name, ingredient or tag" aria-label="Search recipes">' +
      '<button class="rc-x" aria-label="Clear the search" hidden>' + App.icon('x', 22) + '</button></label>' +
      '<button class="rc-find" aria-label="Search recipes">' + App.icon('search', 24) + '</button>' +
      '<button class="ml-fold" aria-label="Show or hide the list">' + App.icon('left', 24) + '</button></div>' +
      '<div class="rc-tags"></div><div class="rc-list"></div></div><article class="ml-recipe card"></article></div>';
    var input = $('input');
    input.addEventListener('focus', function () { typing(true); });
    input.addEventListener('input', function () { App.resetIdle(); search(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === 'Escape') typing(false); });
    // Keys act as the finger lands. Neither they nor the ✕ take the cursor out of the field.
    el.addEventListener('pointerdown', function (e) {
      var k = e.target.closest('[data-key]');
      if (k && e.button === 0 && k.dataset.key !== 'done') onKey(k.dataset.key);
    });
    el.addEventListener('mousedown', function (e) { if (e.target.closest('[data-key], .rc-x')) e.preventDefault(); });
    el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.key) { if (t.dataset.key === 'done' || e.detail === 0) onKey(t.dataset.key); return; }
      if (t.dataset.recipeView) { App.setRecipeView(t.dataset.recipeView); return; }
      if (t.classList.contains('ml-fold')) { fold(!V.folded); return; }
      if (t.classList.contains('rc-find')) { fold(false); input.focus(); return; }
      if (t.classList.contains('rc-x')) { e.preventDefault(); search(''); return; }
      if (t.dataset.tag != null) { V.tag = V.tag === t.dataset.tag ? '' : t.dataset.tag; paintList(); $('.rc-list').scrollTop = 0; return; }
      if (t.dataset.id) { V.sel = t.dataset.id; V.typing = false; input.blur(); paint(); }
    });
  }

  function opened() { if (App.current === 'recipes') App.checkRecipes(); }
  App.register('recipes', {
    // opts.id: open that recipe (from Meals).
    show: function (el, opts) {
      if (!V.el) build(el);
      if (opts.id) { V.sel = opts.id; V.q = V.tag = ''; $('input').value = ''; }
      paint(!opts.id);
      if (opts.id) { var on = $('.rc-list .is-on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
      opened();
    },
    // Steps or table may have been switched on another tab.
    resume: function () { paint(true); opened(); },
    // Leaving: the recipe stays picked, the search doesn't.
    hide: function () {
      if (!V.el || !(V.typing || V.q || V.tag)) return;
      V.typing = false; V.tag = '';
      $('input').blur();
      search('');
      paint();
    },
    // Cooking: an open recipe stays up much longer, as in Meals.
    hold: function () { return open() && !V.typing ? App.recipe.COOKING : 0; }
  });
  App.on('recipes', function () { if (V.el) paint(true); });
})();
