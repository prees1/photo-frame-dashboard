// The checks a recipe goes through, shared by the weekly plan (plan.js) and the recipe library
// (library.js): the rules of "recipe" in meal-plan.schema.json, written out by hand (Workers can't
// run schema compilers that use eval).
export const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Checks that report through err(path, problem).
export function checker(err) {
  function only(obj, path, allowed) {
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(path + '.' + k, 'unknown field (allowed: ' + allowed.join(', ') + ')');
  }
  function str(v, path, { required = false, min = 0, max = Infinity } = {}) {
    if (v === undefined) { if (required) err(path, 'required'); return; }
    if (typeof v !== 'string') return err(path, 'must be a string');
    if (v.length < Math.max(min, required ? 1 : 0)) return err(path, 'must not be empty');
    if (v.length > max) err(path, 'longer than ' + max + ' characters');
  }
  function int(v, path, lo, hi) {
    if (v === undefined) return;
    if (!Number.isInteger(v)) return err(path, 'must be a whole number');
    if (v < lo || v > hi) err(path, 'must be between ' + lo + ' and ' + hi);
  }
  function id(v, path) {
    if (typeof v !== 'string' || !ID.test(v)) err(path, 'must be an id of lowercase letters, digits and hyphens, e.g. "turkey-chili"');
  }

  // A recipe as a table: a tree of steps whose leaves are ingredient positions, each used once.
  function table(t, path, count) {
    if (!isObj(t)) return err(path, 'must be an object with make');
    only(t, path, ['before', 'make']);
    if (t.before !== undefined) {
      if (!Array.isArray(t.before) || t.before.length > 5) err(path + '.before', 'must be a list of up to 5 strings');
      else t.before.forEach((s, i) => str(s, path + '.before[' + i + ']', { required: true, max: 100 }));
    }
    const seen = new Set();
    (function step(s, sp, depth) {
      if (!isObj(s)) return err(sp, 'must be a step: {"do": ..., "with": [...]}');
      if (depth > 8) return err(sp, 'more than 8 steps deep');
      only(s, sp, ['do', 'with']);
      str(s.do, sp + '.do', { required: true, max: 100 });
      if (!Array.isArray(s.with) || !s.with.length) return err(sp + '.with', 'required, a non-empty list of ingredient positions and steps');
      s.with.forEach((x, i) => {
        const xp = sp + '.with[' + i + ']';
        if (typeof x !== 'number') return step(x, xp, depth + 1);
        if (!Number.isInteger(x) || x < 0 || x >= count) return err(xp, 'must be a position in ingredients, counting from 0 (0 to ' + (count - 1) + ')');
        if (seen.has(x)) err(xp, 'ingredient ' + x + ' is used twice (list it twice in ingredients if it is split)');
        seen.add(x);
      });
    })(t.make, path + '.make', 1);
    for (let i = 0; i < count; i++) if (!seen.has(i)) err(path + '.make', 'ingredients[' + i + '] is not used by any step');
  }

  // One recipe; rp is its path in the messages.
  function recipe(r, rp) {
    if (!isObj(r)) return err(rp, 'must be an object');
    only(r, rp, ['name', 'serves', 'activeMinutes', 'totalMinutes', 'ingredients', 'steps', 'storage', 'reheat', 'notes', 'tags', 'source', 'table']);
    str(r.name, rp + '.name', { required: true, max: 80 });
    int(r.serves, rp + '.serves', 1, 50);
    int(r.activeMinutes, rp + '.activeMinutes', 0, 720);
    int(r.totalMinutes, rp + '.totalMinutes', 1, 1440);
    if (!Array.isArray(r.ingredients) || !r.ingredients.length) err(rp + '.ingredients', 'required, a non-empty list');
    else {
      if (r.ingredients.length > 60) err(rp + '.ingredients', 'more than 60 items');
      r.ingredients.forEach((x, i) => {
        const ip = rp + '.ingredients[' + i + ']';
        if (!isObj(x)) return err(ip, 'must be an object: {"text": ...} or {"item": ..., "qty": ..., "unit": ...}');
        if ('text' in x) { only(x, ip, ['text']); str(x.text, ip + '.text', { required: true, max: 160 }); return; }
        only(x, ip, ['item', 'qty', 'unit', 'note']);
        str(x.item, ip + '.item', { required: true, max: 100 });
        if (x.qty !== undefined && !(typeof x.qty === 'number' && x.qty > 0 && isFinite(x.qty))) err(ip + '.qty', 'must be a number above 0');
        str(x.unit, ip + '.unit', { max: 20 });
        str(x.note, ip + '.note', { max: 100 });
      });
    }
    if (!Array.isArray(r.steps) || !r.steps.length) err(rp + '.steps', 'required, a non-empty list of strings');
    else {
      if (r.steps.length > 30) err(rp + '.steps', 'more than 30 steps');
      r.steps.forEach((s, i) => str(s, rp + '.steps[' + i + ']', { required: true, max: 500 }));
    }
    if (r.storage !== undefined) {
      if (!isObj(r.storage)) err(rp + '.storage', 'must be an object');
      else {
        only(r.storage, rp + '.storage', ['fridgeDays', 'freezes']);
        int(r.storage.fridgeDays, rp + '.storage.fridgeDays', 0, 14);
        if (r.storage.freezes !== undefined && typeof r.storage.freezes !== 'boolean') err(rp + '.storage.freezes', 'must be true or false');
      }
    }
    if (r.table !== undefined) table(r.table, rp + '.table', Array.isArray(r.ingredients) ? r.ingredients.length : 0);
    str(r.reheat, rp + '.reheat', { max: 200 });
    str(r.notes, rp + '.notes', { max: 300 });
    str(r.source, rp + '.source', { max: 300 });
    if (r.tags !== undefined) {
      if (!Array.isArray(r.tags) || r.tags.length > 10) err(rp + '.tags', 'must be a list of up to 10 strings');
      else r.tags.forEach((t, i) => str(t, rp + '.tags[' + i + ']', { max: 30 }));
    }
  }
  return { only, str, int, id, recipe };
}
