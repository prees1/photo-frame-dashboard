// Settings: the gear under the sidebar clock. Today's layout, how recipes are shown,
// the colour theme, and a way
// into the display controls (which also open by holding the clock).
(function () {
  'use strict';

  // How Today is laid out (js/views/home-layouts.js).
  var LAYOUT_KEY = 'hq-home-layout', layout = 'standard';
  var LAYOUTS = [{ id: 'standard', name: 'Standard', say: 'What’s next, dinner and the coming days. Changes through the day.' },
    { id: 'timeline', name: 'Timeline', say: 'Your day from left to right, with the weather and a line for now.' },
    { id: 'week', name: 'Week', say: 'Today and the next four days side by side, each with weather and dinner.' },
    { id: 'photo', name: 'Photo', say: 'A large photo from your albums, with the essentials beside it.' }];
  try { LAYOUTS.forEach(function (l) { if (l.id === localStorage.getItem(LAYOUT_KEY)) layout = l.id; }); } catch (e) { /* ignore */ }
  App.homeLayout = function () { return layout; };
  App.setHomeLayout = function (id) {
    layout = id;
    try { localStorage.setItem(LAYOUT_KEY, id); } catch (e) { /* ignore */ }
    App.emit('layout');
  };
  function layoutRow() {
    return '<div class="st-sec label">Today</div><div class="st-recipes"><div class="seg">' + LAYOUTS.map(function (l) {
      return '<button class="' + (l.id === layout ? 'is-on' : '') + '" data-home-layout="' + l.id + '">' + l.name + '</button>';
    }).join('') + '</div><small>' + LAYOUTS.filter(function (l) { return l.id === layout; })[0].say + '</small></div>';
  }

  // How Meals shows a recipe. Recipes sent without a table always show as steps.
  var VIEW_KEY = 'hq-recipe-view', view = 'steps';
  try { if (localStorage.getItem(VIEW_KEY) === 'table') view = 'table'; } catch (e) { /* ignore */ }
  var VIEWS = [{ id: 'steps', name: 'Steps' }, { id: 'table', name: 'Table' }];
  App.recipeView = function () { return view; };
  App.recipeViewSwitch = function () {
    return '<div class="seg">' + VIEWS.map(function (v) {
      return '<button class="' + (v.id === view ? 'is-on' : '') + '" data-recipe-view="' + v.id + '">' + v.name + '</button>';
    }).join('') + '</div>';
  };
  App.setRecipeView = function (id) {
    view = id;
    try { localStorage.setItem(VIEW_KEY, id); } catch (e) { /* ignore */ }
    if (App.current === 'meals' || App.current === 'recipes') App.rerender();
  };

  function recipeRow() {
    return '<div class="st-sec label">Recipes</div><div class="st-recipes">' + App.recipeViewSwitch() + '<small>Table: ingredients down the side, steps left to right, each spanning what it combines. Recipes without a table show as steps.</small></div>';
  }

  // A small picture of the theme: the page, a card, the strong block, the calendar colour and
  // the signal colours, drawn in its own colours.
  function preview(t) {
    var cal = t.cal || (window.DATA.calBase || window.DATA.cal).color;
    return '<span class="st-pv" style="background:' + t.paper + ';color:' + t.ink + '">' +
      '<span class="st-pv-rail" style="border-color:' + t.line + '"><i style="background:' + t.solid + '"></i><i style="background:' + t.line + '"></i><i style="background:' + t.line + '"></i></span>' +
      '<span class="st-pv-main">' +
      '<span class="st-pv-hero" style="background:' + t.solid + ';color:' + t.onSolid + '"><b>Aa</b><em style="background:' + t.onSolid2 + '"></em></span>' +
      '<span class="st-pv-card" style="background:' + t.card + '"><i style="background:' + cal + '"></i><i style="background:' + cal + ';opacity:.45"></i></span>' +
      '<span class="st-pv-dots"><i style="background:' + t.hot + '"></i><i style="background:' + t.soon + '"></i><i style="background:' + t.rain + '"></i><i style="background:' + t.ok + '"></i></span>' +
      '</span></span>';
  }

  function html() {
    var cur = App.theme().id;
    function group(dark) {
      return App.themes.filter(function (t) { return !!t.dark === dark; }).map(function (t) {
        return '<button class="st-theme' + (t.id === cur ? ' is-on' : '') + '" data-theme="' + t.id + '">' + preview(t) +
          '<span class="st-name"><b>' + App.esc(t.name) + '</b><small>' + App.esc(t.mood) + '</small></span>' +
          (t.id === cur ? '<span class="st-check">' + App.icon('check', 18) + '</span>' : '') + '</button>';
      }).join('');
    }
    return '<div class="sheet-pad st">' +
      '<h2 class="serif sheet-h">Settings</h2>' + layoutRow() + recipeRow() +
      '<div class="st-sec label">Light themes</div><div class="st-grid">' + group(false) + '</div>' +
      '<div class="st-sec label">Dark themes</div><div class="st-grid">' + group(true) + '</div>' +
      '<div class="st-foot"><button class="btn btn--ghost" data-display>' + App.icon('clock', 20) + 'Display controls</button>' +
      '<small>Saved on this screen. Photos, the idle and night screens and Routines keep their own colours.</small></div>' +
      '</div>';
  }

  App.openSettings = function () {
    App.sheet(html(), {
      cls: 'sheet--settings',
      onMount: function (s, close) {
        s.addEventListener('click', function (e) {
          var t = e.target.closest('.st-theme');
          if (t) {
            App.setTheme(t.dataset.theme);
            s.querySelector('.st').outerHTML = html();  // redraw the ticks, keep the sheet open
            return;
          }
          var l = e.target.closest('[data-home-layout]');
          if (l) {
            App.setHomeLayout(l.dataset.homeLayout);
            s.querySelector('.st').outerHTML = html();
            return;
          }
          var v = e.target.closest('[data-recipe-view]');
          if (v) {
            App.setRecipeView(v.dataset.recipeView);
            s.querySelector('.st').outerHTML = html();
            return;
          }
          if (e.target.closest('[data-display]')) { close(); App.openDemo(); }
        });
      }
    });
  };

  App.on('ready', function () {
    document.getElementById('railSettings').addEventListener('click', App.openSettings);
  });
})();
