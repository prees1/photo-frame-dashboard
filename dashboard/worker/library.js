// The recipe library: every recipe worth keeping, apart from the weekly plans. One KV key per
// recipe, "recipe:<id>", in the plan's recipe format (recipe.js). Its metadata holds what lists
// need: { name, totalMinutes, tags, updatedAt }.
import { ID, checker } from './recipe.js';
import SCHEMA from './meal-plan.schema.json';

const PREFIX = 'recipe:', MAX_BYTES = 32 * 1024, MAX_IDS = 50;

async function list(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.MEAL_PLANS.list({ prefix: PREFIX, cursor });
    page.keys.forEach((k) => out.push({ id: k.name.slice(PREFIX.length), ...(k.metadata || {}) }));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}

async function put(env, id, recipe) {
  const updatedAt = new Date().toISOString();
  const metadata = { name: recipe.name, totalMinutes: recipe.totalMinutes, tags: recipe.tags, updatedAt };
  // KV allows 1024 bytes of metadata; only long names and tags in non-Latin scripts get near it.
  if (new TextEncoder().encode(JSON.stringify(metadata)).length > 1000) delete metadata.tags;
  await env.MEAL_PLANS.put(PREFIX + id, JSON.stringify(recipe), { metadata });
  return updatedAt;
}

// /api/recipes for agents and scripts (the token is already checked). See RECIPES-API.md.
export async function libraryApi(request, env, url, json) {
  const m = request.method, rest = url.pathname.replace(/\/+$/, '').slice('/api/recipes'.length + 1);
  if (!rest) {
    if (m !== 'GET') return json({ ok: false, error: 'Use GET here, or PUT /api/recipes/<id> to add one.' }, 405);
    const words = (url.searchParams.get('q') || '').toLowerCase().split(/\s+/).filter(Boolean);
    const found = (await list(env)).filter((r) => {
      const text = [r.id, r.name, ...(r.tags || [])].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
    return json({ ok: true, count: found.length, recipes: found });
  }
  if (rest === 'schema' && m === 'GET') return json({ $schema: SCHEMA.$schema, title: 'Home HQ recipe', $ref: '#/$defs/recipe', $defs: SCHEMA.$defs });
  if (rest === 'schema' || !ID.test(rest)) return json({ ok: false, error: 'The id must be lowercase letters, digits and hyphens, e.g. turkey-chili ("schema" is taken).' }, 400);

  if (m === 'GET') {
    const recipe = await env.MEAL_PLANS.get(PREFIX + rest, 'json');
    return recipe ? json(recipe) : json({ ok: false, error: 'No recipe ' + rest }, 404);
  }
  if (m === 'DELETE') {
    await env.MEAL_PLANS.delete(PREFIX + rest);
    return json({ ok: true, deleted: rest });
  }
  if (m === 'PUT') {
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ ok: false, errors: ['recipe: larger than ' + MAX_BYTES + ' bytes'] }, 413);
    let recipe;
    try { recipe = JSON.parse(text); } catch (e) { return json({ ok: false, errors: ['recipe: not valid JSON (' + e.message + ')'] }, 400); }
    const errors = [];
    checker((path, msg) => errors.push(path + ': ' + msg)).recipe(recipe, 'recipe');
    if (errors.length) return json({ ok: false, errors }, 422);
    return json({ ok: true, stored: true, id: rest, updatedAt: await put(env, rest, recipe) });
  }
  return json({ ok: false, error: 'Use GET, PUT or DELETE.' }, 405);
}

// GET /<key>/recipes for the frame: which recipes there are and when each last changed. With
// ?ids=a,b (up to 50): those recipes in full. The frame only asks for the ones it doesn't have.
export async function libraryForFrame(env, url, json) {
  const ids = (url.searchParams.get('ids') || '').split(',').filter((x) => ID.test(x)).slice(0, MAX_IDS);
  if (!ids.length) return json({ recipes: (await list(env)).map((r) => ({ id: r.id, updatedAt: r.updatedAt })) });
  const got = await Promise.all(ids.map((id) => env.MEAL_PLANS.getWithMetadata(PREFIX + id, 'json')));
  return json({ recipes: got.map((g, i) => ({ id: ids[i], updatedAt: g.metadata && g.metadata.updatedAt, recipe: g.value })).filter((r) => r.recipe) });
}

// POST /<key>/recipes { weekStart, id }, the Save button in Meals: copy a weekly plan's recipe into
// the library. Never replaces one that's there. The page can't write anything else.
export async function saveFromPlan(request, env, json) {
  let b = null;
  try { b = JSON.parse((await request.text()).slice(0, 1000)); } catch (e) { /* reported below */ }
  if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b.weekStart) || !ID.test(b.id) || b.id === 'schema') return json({ error: 'Send weekStart and id' }, 400);
  const have = await env.MEAL_PLANS.getWithMetadata(PREFIX + b.id, 'json');
  if (have.value) return json({ ok: true, id: b.id, updatedAt: have.metadata && have.metadata.updatedAt, recipe: have.value });
  const plan = await env.MEAL_PLANS.get('plan:' + b.weekStart, 'json');
  const recipe = plan && Object.prototype.hasOwnProperty.call(plan.recipes, b.id) ? plan.recipes[b.id] : null;
  if (!recipe) return json({ error: 'No such recipe in that plan' }, 404);
  return json({ ok: true, id: b.id, updatedAt: await put(env, b.id, recipe), recipe });
}
