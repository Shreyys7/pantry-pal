# Pantry Pal

Pantry Pal is a household pantry, meal planning, shopping, and food-waste tracker.

## Run locally

1. Start MongoDB on `mongodb://127.0.0.1:27017`.
2. In `server`, run `npm run dev`.
3. In `client`, run `npm run dev -- --host 127.0.0.1`.
4. Open `http://127.0.0.1:5173` and choose **Sign in or create account** from the profile menu to create a private household.

## Background expiry alerts

The server sends browser push alerts every 15 minutes for pantry items that enter a household’s reminder window. The push includes the item name and its use-by date. Each signed-in browser must enable alerts from its profile menu.

VAPID keys and the session signing secret belong in `server/.env`. Keep that file private; the project `.gitignore` excludes it. The client receives only `VAPID_PUBLIC_KEY` through the notifications API.

For a new deployment, create a VAPID keypair with `npx web-push generate-vapid-keys`, set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`, and set a new random `SESSION_SECRET`. The server must remain online for scheduled pushes to go out.
