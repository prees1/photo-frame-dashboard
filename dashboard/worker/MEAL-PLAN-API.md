# Meal plan upload API

How the meal-planning agent hands Home HQ a week of dinners. The agent sends one JSON document per
week to the Worker; the frame shows it within 5 minutes. Nothing is redeployed.

## Connection

| | |
|---|---|
| Base URL | `https://home-dashboard.<account>.workers.dev` (the household's Worker) |
| Auth | `Authorization: Bearer <PLAN_TOKEN>` on every request |
| Cloudflare Access | Not needed: `/api/meal-plan` has its own Access application with a Bypass policy, so the Bearer token is the only check. If you get a 302 to a sign-in page, that bypass is missing (see SETUP.md) |
| Body | `Content-Type: application/json`, at most 256 KB |

`PLAN_TOKEN` is a Worker secret. It only reads and writes meal plans and recipes: it can't open the dashboard
or the calendar. Keep it in the agent's secret store, never in a prompt, log or repository.

## The plan format

`home-hq/meal-plan@1`, defined in [meal-plan.schema.json](meal-plan.schema.json) (JSON Schema
2020-12; also served at `GET /api/meal-plan/schema`). A complete example:
[public/meal-plan.example.json](../public/meal-plan.example.json).

- **Dinners only.** `days` is a list of `{ "date": "YYYY-MM-DD", "dinner": … }`. A dinner is
  `{ "recipe": "<id>" }`, `{ "name": "Pizza night" }` for one without a recipe, or `null` for
  "no dinner planned" (eating out). Optional `notes` and `portion`.
- **Recipes** are listed once under `recipes`, by an id of lowercase letters, digits and hyphens,
  and referred to by that id. Each needs `name`, `ingredients` and `steps`. Ingredients are either
  `{ "item", "qty", "unit", "note" }` or `{ "text" }` for anything free-form. Add `reheat` and
  `storage.fridgeDays` / `storage.freezes` for anything prepped ahead: the frame warns when a dinner
  is eaten after its fridge life.
- **Table view** (`table` on a recipe) is optional but wanted for every recipe: the frame can show a
  recipe as a table, with ingredients down the side and steps left to right, each step's cell
  spanning what it combines. Still send the full `steps`. `make` is the *last* step; its `with`
  lists what goes into it: ingredient positions (counting from 0 in `ingredients`) and earlier
  steps, nested. Use every ingredient exactly once; if one is split, list it twice in
  `ingredients`. Keep each `do` to a few words plus time or temperature. `before` is for things
  that use no ingredient:

  ```json
  "table": {
    "before": ["Heat the oven to 425°F"],
    "make": { "do": "Roast 12–14 min", "with": [{ "do": "Brush on", "with": [0, { "do": "Whisk", "with": [1, 2] }] }, 3] }
  }
  ```
- **Recipe library.** A plan's recipes are only for that week. To keep one for good, use the separate
  [recipe library API](RECIPES-API.md); reuse its ids in plans. `source` on a recipe says where it's
  from.
- **Prep session** (`prep`) is optional. Include it only when the week has a batch-prep session;
  the frame then shows it on that day, with its steps and their clock times if `start` is given.
- **Dates** are in the household's time zone (America/Toronto). `weekStart` is the plan's id;
  uploading the same `weekStart` again replaces that plan. Every day must fall within 14 days of
  `weekStart`. If two plans cover the same date, the later `weekStart` wins on the frame.
- Unknown fields are rejected, so typos surface as errors instead of silently disappearing.

## Endpoints

| Method and path | Does |
|---|---|
| `POST /api/meal-plan/validate` | Check a plan without storing it. |
| `PUT /api/meal-plan` | Check and store a plan (replaces any plan with the same `weekStart`). |
| `GET /api/meal-plan` | List stored plans: `weekStart`, counts, `uploadedAt`. |
| `GET /api/meal-plan?weekStart=YYYY-MM-DD` | The stored plan for that week. |
| `DELETE /api/meal-plan?weekStart=YYYY-MM-DD` | Remove a plan. |
| `GET /api/meal-plan/schema` | The JSON Schema. |

Replies are JSON with `"ok": true | false`.

- `200` stored or valid: `{ ok, weekStart, dinners, recipes, prep, warnings }`.
- `422` invalid: `{ ok: false, errors: ["plan.days[3].dinner.recipe: \"tacos\" is not in plan.recipes", …], warnings }`.
  Each error names the field. Fix them all and send again.
- `400` not JSON, `401` wrong or missing token, `413` too large.

`warnings` (such as a recipe no dinner uses) don't stop a plan from being stored.

## Example

```sh
curl -sS -X PUT "$BASE/api/meal-plan" \
  -H "Authorization: Bearer $PLAN_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @plan.json
```

```powershell
Invoke-RestMethod -Method Put -Uri "$env:BASE/api/meal-plan" `
  -Headers @{ Authorization = "Bearer $env:PLAN_TOKEN" } `
  -ContentType 'application/json' -InFile plan.json
```

## Suggested weekly routine

1. Generate the plan for the coming week (its first day as `weekStart`).
2. `POST /api/meal-plan/validate`; if `ok` is false, fix every listed error and repeat.
3. `PUT /api/meal-plan`.
4. Optionally `GET /api/meal-plan?weekStart=…` to confirm what was stored.

Upload next week's plan before the current one ends: the frame shows "Not planned yet" for dates
no plan covers.
