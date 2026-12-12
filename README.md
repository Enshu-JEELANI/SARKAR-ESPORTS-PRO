# SARKAR ESPORTS PRO

Free Fire + BGMI tournament management starter app.

## Included
- Responsive public tournament and leaderboard page
- Server-side admin login (credentials are environment variables)
- Create tournaments and register teams
- Separate editable Free Fire and BGMI scoring rules
- Placement + kill points calculated on the server
- Match result entry and result deletion
- Screenshot upload/preview workflow via OCR text extraction (Tesseract.js)
- Persistent JSON data when deployed with the Render disk in `render.yaml`

## Important about screenshot detection
The included OCR is a **beta text reader**, not a game-aware AI model. It extracts text from a screenshot but does not guarantee correct team/rank/kill matching. Admin must verify and enter the values before saving points. A reliable game-specific AI parser needs sample result screenshots and additional model/API integration.

## Run locally
1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Set environment variables:
   - `ADMIN_USERNAME=admin`
   - `ADMIN_PASSWORD` to a strong password (12+ characters)
   - `SESSION_SECRET` to a long random secret
4. Run `npm start` and open `http://localhost:3000`.

For local testing only, if `ADMIN_PASSWORD` is unset, the demo login is `admin` / `change-me-now`. Never use this demo login on a public deployment.

## Deploy to Render
1. Push this folder's files to your GitHub repository.
2. In Render choose **New + → Blueprint** and connect the `SARKAR-ESPORTS-PRO` repository.
3. Render reads `render.yaml`. Set `ADMIN_USERNAME` and a strong `ADMIN_PASSWORD` when prompted.
4. Deploy. Open the generated URL and sign in.
5. Keep the Render persistent disk attached. The JSON database and uploaded screenshots are stored under `/var/data`.

## Production notes
- The app is a starter build, not a certified tournament platform.
- Use HTTPS (Render provides it), strong unique admin credentials, and restrict repository access if needed.
- JSON storage is intended for a small single-instance deployment. For multiple instances/high traffic, migrate to PostgreSQL.
- Public team registration is intentionally admin-only in this starter; teams are entered by the admin.
