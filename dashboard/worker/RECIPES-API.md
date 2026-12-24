# Recipe library API

Every recipe worth keeping, shown on the frame's Recipes tab. It's separate from the weekly plans:
replacing or deleting a plan never changes the library, and changing the library never changes a
plan. A plan still carries its own copy of each recipe it uses.

Base URL and token are the ones for meal plans (see [MEAL-PLAN-API.md](MEAL-PLAN-API.md)):
`Authorization: Bearer <PLAN_TOKEN>` on every request. A 302 to a sign-in page means the Cloudflare
Access bypass doesn't cover `api/recipes` yet (see SETUP.md).

| Method and path | Does |
|---|---|
| `GET /api/recipes` | List them: `{ ok, count, recipes: [{ id, name, totalMinutes, tags, updatedAt }] }`. |
| `GET /api/recipes?q=chili` | Only those with every word in the id, name or tags. |
| `GET /api/recipes/<id>` | One recipe in full. |
| `PUT /api/recipes/<id>` | Add it, or replace the one with that id. |
| `DELETE /api/recipes/<id>` | Remove it. |
| `GET /api/recipes/schema` | The JSON Schema of a recipe. |

- **Format:** the same as a recipe in a weekly plan, `table` included, so a recipe can be copied
  either way as it is. `name`, `ingredients` and `steps` are required. `source` (a web address, or a
  book or person) says where it's from. At most 32 KB.
- **Id:** lowercase letters, digits and hyphens, e.g. `turkey-chili`. Use the same id in weekly plans:
  Meals then shows that the recipe is already in the library.
- **Tags** become the buttons above the list on the frame (the six commonest), so reuse a small set.
- **Replies:** `200` with `"ok": true`; `422` with `errors`, each naming the field; `400` bad id or
  JSON, `401` token, `404` no such recipe, `413` too large.
- The frame picks up changes within 30 minutes, or when someone opens the Recipes tab. A change can
  take about a minute to appear in lists.

```sh
curl -sS -X PUT "$BASE/api/recipes/salmon-rice-bowls" \
  -H "Authorization: Bearer $PLAN_TOKEN" -H "Content-Type: application/json" \
  --data-binary @salmon-rice-bowls.json
```
