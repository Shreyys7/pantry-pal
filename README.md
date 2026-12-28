# Pantry Pal

Pantry Pal is a household pantry, meal-planning, shopping, and food-waste tracker. It helps people keep track of food on hand, use ingredients before they expire, and coordinate meals and shopping with their household.

## Features

- Track pantry items, quantities, storage details, and use-by dates.
- Find items that need attention and record food used or wasted.
- Scan a product barcode or add pantry items manually.
- Get meal suggestions based on pantry ingredients and plan meals by date and servings.
- Turn missing meal ingredients into shopping-list items and track purchases.
- Share a household, follow pantry activity, and review goals and insights.
- Configure browser expiry reminders; install the app as a PWA and queue supported changes while offline.

## Technologies and architecture

- **Client:** React 19, Vite 8, JavaScript, and CSS. The single-page app calls the API through Vite's `/api` development proxy and includes a service worker for PWA/offline behavior.
- **Server:** Node.js, Express 5, and Mongoose 9. Express exposes REST endpoints for authentication, pantry inventory, meals, households, shopping, plans, insights, exports, and notifications.
- **Database:** MongoDB stores household, account, pantry, meal-plan, and shopping data.
- **Other integrations:** ZXing browser barcode scanning, optional Ollama or OpenAI meal suggestions, and Web Push notifications using VAPID keys.

```text
Browser (React / PWA) ── REST /api ──> Express server ── Mongoose ──> MongoDB
           └── Web Push subscription <── Express / VAPID ──> Push service
```

## Installation and execution

Requirements: Node.js with npm, and MongoDB running locally at `mongodb://127.0.0.1:27017`.

1. Clone the repository and enter its root:

   ```sh
   git clone https://github.com/Shreyys7/pantry-pal.git
   cd pantry-pal
   ```

2. Install both packages from the repository root:

   ```sh
   npm install --prefix server
   npm install --prefix client
   ```

3. (Recommended) Copy `server/.env.example` to `server/.env` and set a unique `SESSION_SECRET`. The app uses local pantry-based meal matches when no OpenAI key is configured; optional AI provider and push settings are documented in the example file. Keep `.env` private.

   In PowerShell, from the repository root:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

4. Start the server in a terminal from the repository root:

   ```sh
   cd server
   npm run dev
   ```

5. In a second terminal, start the client from the repository root:

   ```sh
   cd client
   npm run dev -- --host 127.0.0.1
   ```

6. Open <http://127.0.0.1:5173> and choose **Sign in or create account** from the profile menu to create a private household.

For production push reminders, configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in the server environment. The server must be running to send scheduled reminders.

## Short demo walkthrough

There is no hosted demo at present. For a brief live walkthrough after starting the app:

1. Create a household and add an item with a use-by date.
2. Open the use-soon pantry view and record using some of that item.
3. Generate a meal idea, plan it for a date, and add a missing ingredient to the shopping list.
4. Mark a shopping item as purchased, then show the household's insights.

## Testing

The client has lint and production-build checks:

```sh
cd client
npm run lint
npm run build
```

There is no automated unit or integration test suite in the repository yet. The client lint and build checks passed during preparation of this README.

## Known limitations

- MongoDB currently uses a local connection string in the server entry point; configure the server for your own deployment before hosting it.
- Browser push reminders require VAPID configuration and a continuously running server.
- Offline support is limited: supported writes can be queued locally, but pantry data cannot be browsed offline.
- The meal suggestion provider requires a running local Ollama model or an OpenAI API key for AI-generated recipes; pantry-based suggestions are available as a fallback.

## Code0 development activities

Code0 was used during development to:

- Plan and organize a 12-item improvement roadmap into data/workflow, guided-collaboration, and hardening work.
- Connect pantry tracking with meal planning, shopping-list creation, and purchase tracking.
- Add use-soon onboarding, household collaboration, notification controls, and richer food-use tracking.
- Improve goals and insights, progressive disclosure, mobile accessibility, and PWA/offline behavior.
