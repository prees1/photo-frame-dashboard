// Checks an uploaded dinner plan against meal-plan.schema.json (same rules, written out by hand:
// Workers can't run schema compilers that use eval). Returns { errors, warnings }, each a list
// of "path: problem" strings the uploading agent can act on.
import { checker, isObj } from './recipe.js';

export const FORMAT = 'home-hq/meal-plan@1';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const realDate = (s) => {
  if (typeof s !== 'string' || !DATE.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return isNaN(d) || d.toISOString().slice(0, 10) !== s ? null : d;
};

export function checkPlan(p) {
  const errors = [], warnings = [];
  const err = (path, msg) => errors.push(path + ': ' + msg);

  const { only, str, int, id, recipe } = checker(err);
  function date(v, path) {
    if (v === undefined) return err(path, 'required');
    if (!realDate(v)) err(path, 'must be a real date as YYYY-MM-DD');
  }
  if (!isObj(p)) return { errors: ['plan: must be a JSON object'], warnings };
  only(p, 'plan', ['format', 'weekStart', 'generatedAt', 'summary', 'days', 'recipes', 'prep']);
  if (p.format !== FORMAT) err('plan.format', 'must be "' + FORMAT + '"');
  date(p.weekStart, 'plan.weekStart');
  if (p.generatedAt !== undefined && (typeof p.generatedAt !== 'string' || isNaN(Date.parse(p.generatedAt)))) err('plan.generatedAt', 'must be an ISO 8601 date-time');
  str(p.summary, 'plan.summary', { max: 300 });

  // recipes
  const recipes = isObj(p.recipes) ? p.recipes : null;
  if (!recipes) err('plan.recipes', 'required, an object of recipes by id');
  for (const [rid, r] of Object.entries(recipes || {})) {
    const rp = 'plan.recipes["' + rid + '"]';
    id(rid, rp + ' (id)');
    recipe(r, rp);
  }
  const known = (rid) => !!(recipes && Object.prototype.hasOwnProperty.call(recipes, rid));
  const used = new Set();

  // days
  const start = realDate(p.weekStart);
  if (!Array.isArray(p.days) || !p.days.length) err('plan.days', 'required, a non-empty list');
  else {
    if (p.days.length > 14) err('plan.days', 'more than 14 days');
    const seen = new Set();
    p.days.forEach((d, i) => {
      const dp = 'plan.days[' + i + ']';
      if (!isObj(d)) return err(dp, 'must be an object with date and dinner');
      only(d, dp, ['date', 'dinner']);
      date(d.date, dp + '.date');
      const dd = realDate(d.date);
      if (dd) {
        if (seen.has(d.date)) err(dp + '.date', d.date + ' appears twice');
        seen.add(d.date);
        if (start) {
          const off = Math.round((dd - start) / 864e5);
          if (off < 0 || off > 13) err(dp + '.date', 'must be within 14 days from weekStart (' + p.weekStart + ')');
        }
      }
      if (!('dinner' in d)) return err(dp + '.dinner', 'required (use null for no planned dinner)');
      if (d.dinner === null) return;
      const m = d.dinner, mp = dp + '.dinner';
      if (!isObj(m)) return err(mp, 'must be an object or null');
      only(m, mp, ['recipe', 'name', 'notes', 'portion']);
      if (m.recipe === undefined && m.name === undefined) err(mp, 'needs "recipe" (a recipe id) or "name"');
      if (m.recipe !== undefined) {
        id(m.recipe, mp + '.recipe');
        if (typeof m.recipe === 'string' && !known(m.recipe)) err(mp + '.recipe', '"' + m.recipe + '" is not in plan.recipes');
        used.add(m.recipe);
      }
      str(m.name, mp + '.name', { max: 80, required: m.name !== undefined });
      str(m.notes, mp + '.notes', { max: 300 });
      str(m.portion, mp + '.portion', { max: 60 });
    });
  }

  // prep (optional)
  if (p.prep !== undefined) {
    const pp = 'plan.prep', x = p.prep;
    if (!isObj(x)) err(pp, 'must be an object, or left out when there is no prep session');
    else {
      only(x, pp, ['date', 'start', 'totalMinutes', 'steps']);
      date(x.date, pp + '.date');
      if (x.start !== undefined && (typeof x.start !== 'string' || !HHMM.test(x.start))) err(pp + '.start', 'must be 24-hour HH:MM');
      int(x.totalMinutes, pp + '.totalMinutes', 1, 720);
      if (!Array.isArray(x.steps) || !x.steps.length) err(pp + '.steps', 'required, a non-empty list');
      else {
        if (x.steps.length > 40) err(pp + '.steps', 'more than 40 steps');
        x.steps.forEach((s, i) => {
          const sp = pp + '.steps[' + i + ']';
          if (!isObj(s)) return err(sp, 'must be an object with text');
          only(s, sp, ['text', 'minutes', 'recipes']);
          str(s.text, sp + '.text', { required: true, max: 300 });
          int(s.minutes, sp + '.minutes', 1, 300);
          if (s.recipes !== undefined) {
            if (!Array.isArray(s.recipes)) err(sp + '.recipes', 'must be a list of recipe ids');
            else s.recipes.forEach((rid, j) => {
              id(rid, sp + '.recipes[' + j + ']');
              if (typeof rid === 'string' && !known(rid)) err(sp + '.recipes[' + j + ']', '"' + rid + '" is not in plan.recipes');
            });
          }
        });
      }
    }
  }

  for (const rid of Object.keys(recipes || {})) if (!used.has(rid)) warnings.push('plan.recipes["' + rid + '"]: not used by any dinner');
  return { errors, warnings };
}
