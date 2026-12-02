# Pantri

Pantri is a kitchen inventory, recipe, and meal-planning web application. It helps a household track food in the pantry, fridge, and freezer; find recipes that fit its ingredients and preferences; and move missing ingredients to a shopping list.

This README contains the **user manual** and **implementation manual** for the senior project. It describes the current repository implementation; AI results and service availability may vary.

## Contents

- [User manual](#user-manual)
- [Implementation manual](#implementation-manual)
- [Problem statement](#problem-statement)
- [System requirements](#system-requirements)
- [Conceptual design](#conceptual-design)
- [Functional requirements](#functional-requirements)
- [Implementation](#implementation)
- [Testing](#testing)
- [Application programs and control chart](#application-programs-and-control-chart)
- [Generating and running the system](#generating-and-running-the-system)
- [User interface design](#user-interface-design)
- [Implementation plan and contributions](#implementation-plan-and-contributions)
- [Code listing](#code-listing)
- [Sample output](#sample-output)

---

# User manual

## 1. Sign in

1. Open Pantri in a supported web browser.
2. Create an account with **Sign up**, or sign in with an existing account.
3. If Pantri finds kitchen data saved in this browser from an earlier version, review the import notice. Choose **Review and import** to bring that data into the signed-in account, or **Not now** to skip it.
4. Use the main navigation to open **Dashboard**, **Recipes**, **Meal Prep**, **Assistant**, **Shopping List**, or **Settings**.

Pantri saves account kitchen data through its API, so the data is associated with the signed-in account.

## 2. Dashboard and inventory

The Dashboard shows inventory totals for Pantry, Fridge, and Freezer, a filterable inventory list, expiration reminders (when enabled), and a few recipe suggestions.

### Add an item manually

1. Select **Add item**.
2. Choose **Write items manually**.
3. Enter the food name and quantity. Select a unit, storage location, and optional expiration date.
4. Select **Add item**. If saving fails, the dialog remains open and shows an error.

### Add items by voice

1. Select **Add item → Add by voice**.
2. Allow microphone access when the browser requests it.
3. Select **Add by voice**, speak an item list, then select **Stop**.
4. If the browser supports live speech recognition, review and edit the transcript. If the browser only records audio, select **Interpret recording with Pantri AI** after stopping.
5. Select **Interpret with Pantri AI** when working from a transcript. Review each suggested name, quantity, unit, category, and location.
6. Check the review confirmation and select **Confirm and add**.

Live speech-to-text depends on browser support, microphone permission, and network availability. Some browsers send speech-recognition audio to their own recognition provider. If live transcription is unavailable, use the recorded-audio interpretation option, or enter items manually. A saved audio recording is sent to Pantri AI only when the user chooses that action.

### Scan a receipt or photograph food

1. Select **Add item**, then choose **Scan a receipt**, **Take a receipt photo**, **Choose a photo of food**, or **Take a photo of your fridge or food**.
2. Select a clear JPEG, PNG, or WebP image no larger than 5 MB, or take a picture with the device camera.
3. Check the consent box. Receipt and food images are sent to Google for analysis and are not retained by Pantri.
4. Select **Read receipt** or **Find food in photo**.
5. Review the suggested foods, amounts, and Pantry/Fridge/Freezer locations. Correct or remove suggestions as needed.
6. Select **Add to inventory** to save the reviewed items.

Receipt analysis looks for purchased food. Food-photo analysis can only suggest items visible in the image. Check all detected names, quantities, and storage suggestions; image analysis can make mistakes.

### Edit or remove inventory

Use the edit control on an inventory row to update that item. Use its delete control to remove it; Pantri asks for confirmation. Use the location filter buttons to view all items or only Pantry, Fridge, or Freezer items.

## 3. Browse and generate recipes

### Browse recipe ideas

1. Open **Recipes**.
2. Search by recipe name or ingredient.
3. Choose dietary and cuisine filters. These preferences are saved to the account. Allergy preferences are configured in **Settings** and are used to filter recipe ideas.
4. Turn on **Have it all** to show recipes whose ingredients match inventory.
5. Open a recipe card to review ingredients and instructions. Select **Add Missing Items to Shopping List** to add ingredients you do not have.

The browse page includes a curated set of recipe ideas. To request newly generated recipes, use the Assistant.

### Generate four personalized recipes

1. Open **Settings** and select dietary preferences (such as Halal or Vegetarian), cuisine preferences (such as Moroccan), and any allergy restrictions. Preference changes save automatically.
2. Open **Assistant** and check the data-use consent box before using AI features.
3. In **Generate recipes**, optionally enter an extra request, choose servings and a time target, or leave the request blank to use the saved preferences and kitchen contents.
4. Select **Generate 4 recipes**.
5. Review each generated recipe. Ingredients are labeled as on hand or needed.
6. Select **Add missing to shopping list** for the recipe you want to make, and/or select **Save this recipe**.

The generator uses the account's current inventory, dietary preferences, cuisine preferences, allergy preferences, and measurement preference. Generation requires the Gemini service and is subject to application and provider limits.

## 4. Shopping list

1. Open **Shopping List**.
2. Enter an item, and optionally enter its quantity and unit. Select **Add**.
3. Recipes and generated recipes can also add missing ingredients to this list.
4. Check an item when it has been purchased. It moves to **Purchased**.
5. Uncheck it to return it to the active list, or select its delete control to remove it.

## 5. Meal planner

1. Open **Meal Prep**.
2. Use **Previous**, **Next**, or **Today** to choose a calendar date. Select a day to open its agenda.
3. Choose Breakfast, Lunch, or Dinner; select a saved recipe or enter a meal title; set servings; then choose **Schedule meal**.
4. If that meal slot already has an entry, confirm whether to replace it.
5. Use the delete control in the agenda to remove a planned meal.

## 6. Settings and account

Settings include dietary and cuisine preferences, allergy restrictions, household size, metric/imperial units, budget, currency, budget period, and expiration reminders. Preference controls save automatically. The account section can save the display name, sign out, or delete the Pantri account and its stored Pantri data. Account deletion is destructive and requires confirmation.

## 7. Instructor walkthrough example

This sequence demonstrates the principal user workflow:

1. Sign in and open **Settings**. Choose **Moroccan**, **Halal**, and a household size of four. Add any allergy restrictions needed for the example.
2. Return to the Dashboard and choose **Add item → Write items manually**. Add `2 carrots` to the Fridge and `1 liter milk` to the Fridge.
3. Add another item using **Add by voice** or select **Take a photo of your fridge or food**. Review and correct all suggestions before confirming.
4. Open **Assistant**, accept the data-use consent, and select **Generate 4 recipes**. The preference summary should show Moroccan and Halal; generated ideas should use the kitchen inventory where suitable.
5. On a recipe with missing ingredients, select **Add missing to shopping list**. Open **Shopping List** and confirm the ingredients appear with the recipe as their source.
6. Save one recipe, open **Meal Prep**, and schedule it for a date and meal slot.
7. Return to the Dashboard to see inventory by storage location and any use-soon reminders.

For a receipt demonstration, use **Add item → Scan a receipt**, grant image-analysis consent, analyze a supported image, review the candidate rows, and confirm the inventory addition.

---

# Implementation manual

## Problem statement

Households can lose track of ingredients stored in different places, forget what they already own, and discover missing ingredients only after choosing a meal. Pantri provides one account-based place to record inventory, connect it to recipe discovery, and move missing ingredients into a shopping list. Optional AI-assisted entry aims to reduce the effort required to add items.

## System requirements

### End-user requirements

- A current web browser with JavaScript enabled and an internet connection.
- A Pantri account to use account-backed features.
- Microphone access for voice capture and live transcription where the browser supports it.
- Camera or image-file access for receipt and food-photo entry.
- AI features require service availability and valid server-side Gemini configuration. Manual inventory entry does not require Gemini.

### Development and deployment requirements

- Node.js 24 and pnpm, as specified by the project workspace.
- PostgreSQL with a reachable `DATABASE_URL`.
- Clerk publishable and secret keys for authentication.
- `GEMINI_API_KEY` for Gemini-powered chat, recipe generation, and image/voice interpretation.
- A runtime that provides `PORT`; the frontend build also requires `BASE_PATH`.
- Environment values should be configured through the deployment secret manager or shell. Do not commit actual credentials. `.env.example` lists the expected variable names.

## Conceptual design

```mermaid
flowchart LR
    User[User in web browser] --> UI[React and TypeScript frontend]
    UI -->|Sign-in and identity| Clerk[Clerk]
    UI -->|Authenticated REST requests| API[Express API]
    API -->|Account data and assistant history| DB[(PostgreSQL via Drizzle)]
    API -->|Consent-based AI tasks| Gemini[Google Gemini]
    API -->|Validated JSON responses| UI
    UI -->|Review and confirm| User
```

The browser renders the user interface and holds unsaved form state. Clerk provides authentication. The Express API validates account and assistant requests, reads or updates PostgreSQL, and calls Gemini for AI tasks. AI suggestions are returned to the browser for review before relevant inventory or shopping-list changes are persisted.

## Functional requirements

| ID | Requirement | Main implementation |
|---|---|---|
| FR-01 | Authenticate users before opening account data. | Clerk provider and API authentication middleware. |
| FR-02 | Create, edit, and delete inventory items with quantity, unit, location, and optional expiry. | Dashboard, `FoodItemDialog`, account-data API. |
| FR-03 | Filter inventory by Pantry, Fridge, and Freezer; show use-soon items when enabled. | `Dashboard` in `artifacts/pantri/src/App.tsx`. |
| FR-04 | Add items from editable voice, receipt, and food-photo suggestions. | `FoodItemDialog`, `AssistantPage`, `/assistant/voice-ingredients*`, `/assistant/scan`. |
| FR-05 | Browse recipe ideas and filter by search, dietary, cuisine, inventory, and allergy preferences. | `RecipesPage` and `src/data/recipes.ts`. |
| FR-06 | Generate four structured recipes based on inventory and saved preferences. | `/assistant/recipes` and Assistant recipe UI. |
| FR-07 | Save generated recipes and add missing recipe ingredients to shopping. | Recipe-result actions and account-data persistence. |
| FR-08 | Manage active and purchased shopping items. | `ShoppingPage` and account-data persistence. |
| FR-09 | Schedule, replace, and remove meals in a calendar. | `MealPlannerPage`. |
| FR-10 | Save preferences and account display name; sign out or delete account data. | `SettingsPage`, Clerk, account routes. |
| FR-11 | Require review/confirmation before applying scan, voice, or assistant action suggestions. | Review dialogs and action confirmation UI. |

## Implementation

### Technology

- **Frontend:** React, TypeScript, Vite, Wouter routing, TanStack React Query, and Lucide icons.
- **Authentication:** Clerk.
- **API:** Express 5 and TypeScript.
- **Persistence:** PostgreSQL and Drizzle ORM. Account data is stored as JSONB per user; assistant history and browser-data import records use separate tables.
- **AI:** Google Gemini through `@google/genai`.
- **Contracts and validation:** `lib/api-spec/openapi.yaml`, generated React Query client in `lib/api-client-react`, and generated Zod schemas in `lib/api-zod`.

### Account data model

The application account document contains inventory, shopping list entries, preferences, saved recipes, and planned meals. The `pantri_account_data` table stores that document per Clerk user ID. Assistant conversations use `pantri_assistant_messages`; import idempotency records use `pantri_imports`.

### Request flow

1. A frontend page invokes a generated API hook.
2. The request reaches the Express router under `/api`.
3. Authentication and Zod validation run before protected work.
4. Account routes load or persist account JSON in PostgreSQL. Assistant routes call Gemini when the user has consented and then validate structured output.
5. The frontend renders suggestions for review and sends a separate save request after confirmation.

### AI and operational limits

AI requests require `GEMINI_API_KEY`. The application applies hourly request limits to assistant chat, recipe generation, and scan/voice requests. The current scan/voice limit is 20 requests per user per hour, with a shared application cap of 150 Gemini requests per hour. Google may impose additional quota limits. These application limits are maintained in `artifacts/api-server/src/routes/assistant.ts`.

## Testing

There is currently no dedicated automated test suite or `test` script in the workspace packages. Do not interpret a successful build as complete behavioral testing. The following checks are available:

```sh
pnpm run typecheck
pnpm run build
pnpm --filter @workspace/pantri run typecheck
pnpm --filter @workspace/api-server run typecheck
```

For a manual acceptance pass, use the walkthrough above and verify that data remains after a refresh. Also verify failed API saves remain visible, unsupported microphone transcription provides its fallback, and AI calls are blocked until consent is given.

When the OpenAPI contract changes, regenerate clients and validators with:

```sh
pnpm --filter @workspace/api-spec run codegen
```

## Application programs and control chart

### Frontend modules

| Module | Purpose | Called by / uses |
|---|---|---|
| `artifacts/pantri/src/main.tsx` | Browser entry point; mounts the React app. | HTML entry in `artifacts/pantri/index.html`. |
| `artifacts/pantri/src/App.tsx` | Authentication, route composition, account-data loading/saving, and the Dashboard, Recipes, Meal Prep, Shopping List, and Settings pages. | `main.tsx`; renders `Navigation`, `FoodItemDialog`, and `AssistantPage`; calls generated API hooks. |
| `artifacts/pantri/src/components/Navigation.tsx` | Desktop and mobile navigation and sign-out control. | `App.tsx`. |
| `artifacts/pantri/src/components/FoodItemDialog.tsx` | Manual, voice, receipt-image, and food-photo item entry and review. | Opened by `App.tsx`; calls voice and image-analysis API hooks. |
| `artifacts/pantri/src/pages/AssistantPage.tsx` | Assistant chat, recipe generation, and reviewable image scans. | Routed from `App.tsx`; calls generated assistant API hooks. |
| `artifacts/pantri/src/data/recipes.ts` | Curated recipes, ingredient matching, cuisine mapping, and allergy matching helpers. | `App.tsx`. |
| `artifacts/pantri/src/lib/types.ts` | Frontend inventory, location, preference, shopping, and app-data types. | Frontend pages and components. |
| `artifacts/pantri/src/lib/storage.ts` | Legacy browser kitchen data used by the account import prompt. | `App.tsx`. |
| `artifacts/pantri/src/index.css` | Application design tokens, page layout, and responsive styling. | Imported by `main.tsx`. |

### API modules

| Module | Purpose | Called by / uses |
|---|---|---|
| `artifacts/api-server/src/index.ts` | Validates `PORT` and starts the Express server. | Runtime entry point. |
| `artifacts/api-server/src/app.ts` | Configures request logging, CORS, Clerk middleware, JSON parsing, and the `/api` router. | `index.ts`; mounts `routes/index.ts`. |
| `artifacts/api-server/src/routes/index.ts` | Combines health, account, and assistant routers. | `app.ts`. |
| `artifacts/api-server/src/routes/health.ts` | Implements `GET /api/healthz`. | Router index. |
| `artifacts/api-server/src/routes/account.ts` | Reads, saves, imports, and deletes account data. | Router index; uses DB and generated Zod schemas. |
| `artifacts/api-server/src/routes/assistant.ts` | Assistant history, chat, recipe generation, voice interpretation, and image analysis. | Router index; uses Gemini, DB, rate limits, and generated schemas. |
| `artifacts/api-server/src/lib/gemini.ts` | Configures Gemini client, handles provider errors, and retries transient failures. | Assistant routes. |
| `artifacts/api-server/src/middlewares/clerkProxyMiddleware.ts` | Optional production Clerk Frontend API proxy. | `app.ts`. |
| `lib/db/src/index.ts` | Creates PostgreSQL pool and Drizzle database instance. | API routes. |
| `lib/db/src/schema/pantri.ts` | Defines account data, assistant message, and import tables. | Drizzle DB package. |

### API route list

| Method | Route | Function |
|---|---|---|
| GET | `/api/healthz` | Health check. |
| GET / PUT | `/api/me/data` | Load or save signed-in user's account data. |
| POST | `/api/me/import` | Idempotently import legacy browser data. |
| DELETE | `/api/me/account` | Delete Pantri account data. |
| GET / DELETE | `/api/assistant/history` | Read or clear assistant history. |
| POST | `/api/assistant/chat` | Get assistant reply and unexecuted action suggestions. |
| POST | `/api/assistant/recipes` | Generate four structured recipes. |
| POST | `/api/assistant/voice-ingredients` | Interpret an editable voice transcript. |
| POST | `/api/assistant/voice-ingredients/audio` | Interpret a user-selected audio recording. |
| POST | `/api/assistant/scan` | Analyze a receipt or food photo. |

### Control chart

```mermaid
flowchart TD
    Browser[main.tsx] --> App[App.tsx]
    App --> Nav[Navigation.tsx]
    App --> Dialog[FoodItemDialog.tsx]
    App --> Assistant[AssistantPage.tsx]
    App --> Pages[Dashboard / Recipes / Planner / Shopping / Settings]
    Dialog --> Client[Generated API client hooks]
    Assistant --> Client
    App --> Client
    Client --> Express[api-server app.ts]
    Express --> Router[routes/index.ts]
    Router --> Account[account.ts]
    Router --> AI[assistant.ts]
    Router --> Health[health.ts]
    Account --> DB[(PostgreSQL / Drizzle)]
    AI --> DB
    AI --> Gemini[Gemini helper]
    Gemini --> Google[Google Gemini API]
```

## Generating and running the system

### 1. Install dependencies

Install Node.js 24 and pnpm, then run from the repository root:

```sh
pnpm install
```

### 2. Configure services and environment

Provision PostgreSQL and a Clerk application. Configure these variables in the runtime or secret manager:

| Variable | Required | Used by |
|---|---:|---|
| `DATABASE_URL` | Yes | Drizzle/PostgreSQL connection. |
| `CLERK_PUBLISHABLE_KEY` | Yes | API Clerk middleware. |
| `CLERK_SECRET_KEY` | Yes | Clerk server authentication and optional proxy. |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes | Frontend Clerk sign-in. |
| `PORT` | Yes | Port for the server being started. API uses 5000 locally; Vite uses 19987. |
| `BASE_PATH` | Yes for Vite | Frontend base URL; use `/` for local development. |
| `GEMINI_API_KEY` | Optional | Assistant, recipe generation, voice interpretation, and image scanning. |
| `VITE_CLERK_PROXY_URL` | Optional | Production Clerk proxy URL when configured. |

`.env.example` lists these variable names and example placeholders. Replace placeholders with real values through your environment manager; never commit live credentials.

### 3. Create or synchronize the database schema

With `DATABASE_URL` configured, run the development schema push from the repository root:

```sh
pnpm --filter @workspace/db run push
```

This uses Drizzle Kit against the configured database. Use a development database when synchronizing schema during local setup.

### 4. Start the API server

In one terminal, configure `DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` (and `GEMINI_API_KEY` for AI features), then run:

```sh
PORT=5000 pnpm --filter @workspace/api-server run dev
```

The development script builds the API bundle and starts it. Check `http://localhost:5000/api/healthz` for the health response.

### 5. Start the frontend

In a second terminal, configure `VITE_CLERK_PUBLISHABLE_KEY`, then run:

```sh
PORT=19987 BASE_PATH=/ pnpm --filter @workspace/pantri run dev
```

Open the local Vite URL shown in the terminal. In non-Replit local development, Vite proxies `/api` to `http://localhost:5000`.

### 6. Build and deploy

From the repository root:

```sh
pnpm run typecheck
pnpm run build
```

The API can also be built directly with `pnpm --filter @workspace/api-server run build`. Production deployment must provide the environment variables, database, Clerk configuration, correct `BASE_PATH`, and API/frontend routing.

## User interface design

Pantri uses a warm, kitchen-inspired visual system with cream backgrounds, green actions, rounded panels, and food-related icons. Desktop users get a top navigation bar; mobile users get compact bottom navigation. Inventory is grouped by storage location. Dialogs and review panels keep data-entry steps close to the inventory they update. AI output is visually separated into editable suggestions and requires confirmation before it changes account data.

Main screens:

- **Dashboard:** location counts, inventory, use-soon reminders, quick recipe matches.
- **Recipes:** search, cuisine/diet filters, inventory matching, recipe details.
- **Meal Prep:** month calendar, selected-day agenda, meal scheduling.
- **Assistant:** kitchen chat, generated recipes, receipt and food-photo analysis.
- **Shopping List:** active and purchased columns.
- **Settings:** dietary/cuisine/allergy preferences, household and units, budget, reminders, and account actions.

## Implementation plan and contributions

The repository history identifies **Douaa** as the primary project contributor. Git history does not provide a reliable task-by-task group assignment, so the course-specific division of work must be confirmed with the project team.

| Contributor | Work completed |
|---|---|
| Douaa | Primary project implementation and integration, according to repository commit history. |

The repository also contains commits attributed to Replit Agent, indicating AI coding assistance during development. It is not a human group member. If other students contributed, add their names and actual tasks to this table before submitting the manual. Disclose AI assistance according to course policy.

## Code listing

The complete code listing is maintained in this GitHub repository. The primary project-owned modules are linked below; generated clients and UI primitives are also present in the repository.

- [Frontend application](artifacts/pantri/src/)
- [Frontend route and account composition](artifacts/pantri/src/App.tsx)
- [Inventory entry dialog](artifacts/pantri/src/components/FoodItemDialog.tsx)
- [Assistant, image scan, and recipe generator](artifacts/pantri/src/pages/AssistantPage.tsx)
- [Curated recipes and matching](artifacts/pantri/src/data/recipes.ts)
- [API server source](artifacts/api-server/src/)
- [Account API routes](artifacts/api-server/src/routes/account.ts)
- [Assistant API routes](artifacts/api-server/src/routes/assistant.ts)
- [Database schema](lib/db/src/schema/pantri.ts)
- [OpenAPI contract](lib/api-spec/openapi.yaml)
- [Generated React API client](lib/api-client-react/src/generated/)
- [Generated Zod schemas](lib/api-zod/src/generated/)

The source tree is the code listing; the links above are an index, not a substitute for the files. API client and validation files are generated from the OpenAPI contract and should be regenerated rather than edited by hand.

## Sample output

The examples below illustrate the format of information displayed by Pantri. Recipe names and AI analysis results vary by inventory, image, preferences, and model response; these are not captured screenshots.

### Inventory example

| Food | Quantity | Location | Expiration |
|---|---:|---|---|
| Carrots | 2 pieces | Fridge | Not set |
| Milk | 0.5 liters | Fridge | Not set |
| Rice | 700 g | Pantry | Not set |

### Generated recipe example

```text
Recipe: Moroccan Chickpea and Carrot Tagine
Preferences: Moroccan · Halal
Servings: 4

Ingredients
  Chickpeas — 1 can       In your kitchen
  Carrots — 2 pieces     In your kitchen
  Couscous — 2 cups      Needed

Actions: Save this recipe | Add 1 missing item to shopping list
```

### Shopping-list example

```text
To pick up
  Couscous · 2 cups
  For Moroccan Chickpea and Carrot Tagine

Purchased
  (Items checked off by the user appear here.)
```

For a course submission that specifically requires screenshots, capture the running app's Dashboard, Add Item choice dialog, reviewed scan/voice results, generated recipe, and shopping list. Store the images in the repository and link them here after capturing them from the actual running build.
