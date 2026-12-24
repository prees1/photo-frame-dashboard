// A recipe on screen, the same in Meals and Recipes: its facts, and its ingredients with the method,
// or as a table. Styles: css/views/meals.css (ml-).
(function () {
  'use strict';
  App.recipe = { COOKING: 40 * 60 }; // seconds without a touch before a recipe gives way to the idle screen

  var FRACTIONS = { '0.25': '¼', '0.5': '½', '0.75': '¾', '0.33': '⅓', '0.67': '⅔' };
  function qty(n) {
    var whole = Math.floor(n), frac = (Math.round((n - whole) * 100) / 100).toFixed(2).replace(/0$/, '');
    if (frac === '0.0') return String(whole);
    if (FRACTIONS[frac]) return (whole ? whole : '') + FRACTIONS[frac];
    return String(Math.round(n * 100) / 100);
  }
  function ingredient(x) {
    if (x.text) return App.esc(x.text);
    var amount = x.qty != null ? qty(x.qty) + (x.unit ? ' ' + x.unit : '') : '';
    return (amount ? '<b>' + App.esc(amount) + '</b> ' : '') + App.esc(x.item) + (x.note ? '<small>, ' + App.esc(x.note) + '</small>' : '');
  }
  function mins(n) { return n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + (n % 60) + ' min' : '') : n + ' min'; }
  App.recipe.mins = mins;

  // ------------------------------------------------------------ recipe as a table
  // Ingredients down the side, steps left to right; a step's cell spans the rows it combines
  // (the "tabular recipe notation" of Cooking for Engineers and recipetables.com).
  // r.table.make is the last step; its `with` holds ingredient positions and earlier steps.
  function depth(s) {
    return typeof s === 'number' ? 0 : 1 + Math.max.apply(null, s.with.map(depth));
  }
  function recipeTable(r) {
    var rows = [], cols = depth(r.table.make);
    // Ingredients start in column 0; a step sits right after its deepest input. Both reach to
    // `end`, the column of the step that uses them.
    function add(s, end) {
      var first = rows.length;
      if (typeof s === 'number') {
        rows.push(['<th scope="row" colspan="' + end + '">' + ingredient(r.ingredients[s]) + '</th>']);
        return;
      }
      var col = depth(s);
      s.with.forEach(function (x) { add(x, col); });
      rows[first].push('<td rowspan="' + (rows.length - first) + '" colspan="' + (end - col) + '">' + App.esc(s.do) + '</td>');
    }
    add(r.table.make, cols + 1);
    return '<table class="ml-table">' +
      (r.table.before || []).map(function (x) { return '<tr><td class="is-before" colspan="' + (cols + 1) + '">' + App.esc(x) + '</td></tr>'; }).join('') +
      rows.map(function (cells) { return '<tr>' + cells.join('') + '</tr>'; }).join('') + '</table>';
  }

  // ------------------------------------------------------------ the parts of the card
  App.recipe.box = function (icon, title, text, cls) {
    return '<div class="ml-reheat' + (cls ? ' ' + cls : '') + '">' + App.icon(icon, 24) + '<div><b>' + title + '</b><span>' + App.esc(text) + '</span></div></div>';
  };
  App.recipe.facts = function (r) {
    var facts = [
      r.serves ? '<span>' + App.icon('person', 22) + '<b>' + r.serves + '</b> servings</span>' : '',
      r.totalMinutes ? '<span>' + App.icon('clock', 22) + '<b>' + mins(r.totalMinutes) + '</b>' + (r.activeMinutes != null ? ' · ' + mins(r.activeMinutes) + ' hands-on' : '') + '</span>' : '',
      r.storage && r.storage.fridgeDays != null ? '<span>' + App.icon('box', 22) + 'Keeps <b>' + r.storage.fridgeDays + ' days</b>' + (r.storage.freezes ? ' · freezes' : '') + '</span>' : ''
    ].join('');
    return facts ? '<div class="ml-facts">' + facts + '</div>' : '';
  };
  App.recipe.body = function (r) {
    return (r.table && App.recipeView() === 'table' ? recipeTable(r) : '<div class="ml-cols">' +
        '<section><div class="label">Ingredients</div><ul class="ml-ing">' + r.ingredients.map(function (x) { return '<li><i></i><span>' + ingredient(x) + '</span></li>'; }).join('') + '</ul></section>' +
        '<section><div class="label">Method</div><ol class="ml-steps">' + r.steps.map(function (x, i) {
          return '<li><b class="num">' + (i + 1) + '</b><span>' + App.esc(x) + '</span></li>';
        }).join('') + '</ol></section></div>') +
        (r.notes ? '<div class="ml-notes serif">“' + App.esc(r.notes) + '”</div>' : '');
  };
})();
