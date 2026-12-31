# Happy New Year 2027 · Configured Render edition

This ZIP is paired with the **happynewyear** Supabase project. Its Render table, access checks and scheduled cleanup are already installed. No SQL import, database password, or service-role key is needed.

## Run locally in VS Code

1. Open the extracted folder that contains package.json. Use Node.js 24.
2. In the VS Code terminal, run `npm run setup`. This creates a local .env file and generates a private owner code. Existing nonempty codes are preserved.
3. Open .env. In [your Supabase project](https://supabase.com/dashboard/project/feendcbbutrjaeyxvgsc), find Vault and copy the value of **NY_RENDER_KEY**. Paste it after `NY_RENDER_KEY=` and save. Leave NY_ADMIN_PASSWORD blank to use your original password.
4. Run `npm run check`. This checks configuration and asks Supabase whether the server can connect. It never reads coordinates or visitor records. Once it succeeds, run `npm start`.
5. Open [the greeting](http://127.0.0.1:3000/) in your browser. Choose sound and fireworks, then select **Preview my location** to request device access. If the browser has already recorded a choice, it may use that choice automatically. Use the browser’s site settings to change it. The preview is private until you explicitly share.
6. For the dashboard, visit [the local admin page](http://127.0.0.1:3000/admin). Enter **happynewyear**, the original admin password, and the **NY_OWNER_CODE** value from .env.
7. If you edit .env while the server is already running, stop it with Ctrl+C and run `npm start` again. The setup command can be rerun to check the format of the settings without displaying them.

Use the URL printed by `npm start`. Opening index.html directly or using VS Code Live Server only starts the offline greeting.

Never send .env to anyone or include it in a repository. The local server uses the same live Supabase project as the matching Render setup. Visitor location sharing remains optional.

## First deployment

1. Extract this ZIP. Upload the contents to a private GitHub repository. Keep render.yaml, package.json, package-lock.json and server.mjs at the repository root. Include all subfolders, especially ui, scripts and tests.
2. Open [your Supabase project](https://supabase.com/dashboard/project/feendcbbutrjaeyxvgsc). Find **Vault** under **Integrations** or through dashboard search. Find **NY_RENDER_KEY** and copy its secret value. Keep it private. Do not paste the key into chat or upload it to GitHub.
3. In [Render](https://dashboard.render.com/), choose **New → Blueprint**. Connect your repository, select the branch, and supply the value from Vault in the private **NY_RENDER_KEY** field. The Blueprint generates **NY_OWNER_CODE** automatically. Check the service plan and deploy.
4. Open the service’s HTTPS URL. The public greeting has sound, fireworks and optional location sharing. If the third prompt is absent, check that the key matches and the Supabase project is running.

If updating an existing Blueprint, add **NY_RENDER_KEY** under the service’s **Environment** settings before deploying. Verify that **NY_OWNER_CODE** has a generated value of at least 32 characters. Keep both values in Render only.

## Admin login

Open your deployed address with **/admin** at the end.

| Field | Value |
| --- | --- |
| Admin ID | happynewyear |
| Password | The password you supplied for this project |
| Render owner code | Copy NY_OWNER_CODE from the web service’s Environment settings |

The owner code is separate from the database connection key. **Never enter NY_RENDER_KEY in the login form.** Only sign in on the HTTPS domain of your own deployment. Sessions last 30 minutes and end if the server restarts. Use one service instance.

The ZIP contains a password verifier tied to the deployment key. The password itself is excluded. Because the original password appeared in chat, we recommend setting a new, unique password of 16 to 256 characters in the optional Render environment variable **NY_ADMIN_PASSWORD**. Save and redeploy. The override replaces the original password while set. The owner code remains required.

## What the deployed app does

- The greeting is public on Render. The original ChatGPT site is separate.
- Sharing is voluntary. Visitors may continue without sharing. A location preview stays on the visitor’s device until they choose to send a point or explicitly start a live session.
- Each saved point includes location, accuracy and time. The site owner can view it in the dashboard. One-time shares expire after 24 hours and visitors can remove them earlier from the same browser.
- Live updates are attempted every five seconds for up to 15 minutes, depending on device and network availability. A visible Stop button, hiding the page or leaving it ends live updates. Only the latest point is stored. It expires 20 seconds after the last successful update.
- Expired points disappear from the dashboard. A database job removes them every minute. The new table is **public.ny_render_2027** with row-level security. The world map uses bundled artwork.
- Storage requires a valid connection. When the connection fails, local development shows setup help at step three. The deployed greeting then shows only the sound and fireworks steps. The static index.html file is an offline preview with no administrator or location features.

## Technical details

The Blueprint uses Node.js 24 with no third-party runtime dependencies. Use a **Web Service** to run the backend. Uploading index.html by itself only provides the offline preview.

| Setting | Value |
| --- | --- |
| Build command | `npm ci && npm run build && npm test` |
| Start command | `npm start` |
| Health check | `/healthz` |
| Node environment | `production` |
| Production host | 0.0.0.0 on the port provided by Render |

Run the same commands locally with Node.js 24. By default, localhost on port 3000 serves the offline-capable greeting. Automated tests use simulated data. Local server testing with real keys will connect to the same Supabase database as Render. Keep .env private. The application never needs a database password or a Supabase secret key.

The source pages are in ui/. Font licenses are in the greeting. The Natural Earth map uses world-atlas data with its license in ui/map-license.txt.

[Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Supabase Vault](https://supabase.com/docs/guides/database/vault)
