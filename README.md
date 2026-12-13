# TCE Annual Newsletter 2026 — Content Submission Portal

Production-ready MERN stack web application for **Thiagarajar College of Engineering, Madurai** to collect, validate, review, and publish Annual Newsletter 2026 submissions across all 18 official reporting categories and departments.

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router v6, Axios, React Hook Form, Zod, Lucide React, React Toastify
- **Backend:** Node.js, Express, MongoDB (Mongoose & GridFS), JWT (`jsonwebtoken`), `bcrypt`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`, `multer`, `sharp`, `jszip`, `nodemailer`, `zod`
- **Testing:** Vitest, React Testing Library, Supertest

## Local Setup & Development

1. Copy environment templates (never commit `.env` files):
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
2. Install all dependencies:
   ```bash
   npm run install:all
   ```
3. Ensure MongoDB is running locally (`mongodb://127.0.0.1:27017/tce_newsletter_2026`) or configure `MONGO_URI` with a MongoDB Atlas SRV string.
4. Provision an administrator account (admin signup is intentionally disabled on public endpoints):
   ```bash
   ADMIN_EMAIL=editor@tce.edu ADMIN_PASSWORD=StrongAdminPassword#2026 ADMIN_NAME="Chief Editor" npm --prefix server run seed:admin
   ```
5. Provision the 18 sector administrator accounts. Set `SECTOR_ADMIN_ACCOUNTS_JSON` in the server's secret environment to a JSON array containing one `designatedCategory`, `officialEmail`, and strong `password` per official category, then run:
   ```bash
   npm --prefix server run seed:sector-admins
   ```
   The seeder validates an exact one-to-one mapping for all 18 designated categories, hashes passwords, and never prints credentials. Keep this value in a secret manager or ignored `server/.env`; never commit it or put it in client configuration. Sector administrator profile details are read-only; password changes use the emailed, single-use reset link.
6. Run development servers concurrently:
   ```bash
   npm run dev
   ```
   - Backend API: `http://localhost:5000`
   - Frontend App: `http://localhost:5173`

## Verification & Build Scripts

- Run all server & client tests:
  ```bash
  npm test
  ```
- Run server tests only:
  ```bash
  npm run test:server
  ```
- Run client tests only:
  ```bash
  npm run test:client
  ```
- Build production frontend bundle (`client/dist`):
  ```bash
  npm run build
  ```
- Start production backend:
  ```bash
  npm start
  ```

## Production Deployment Guide

### 1. Database (MongoDB Atlas)

1. Create a MongoDB Atlas cluster and database user with least-privilege `readWrite` permissions on the `tce_newsletter_2026` database.
2. Restrict network access to your Render backend outbound IPs (or VPC peering).
3. Copy the SRV connection URI into `MONGO_URI`.
4. Provision the first `ADMIN` user once against the production database:
   ```bash
   MONGO_URI="<atlas-uri>" ADMIN_EMAIL="editor@tce.edu" ADMIN_PASSWORD="<strong-password>" npm --prefix server run seed:admin
   ```
   Mongoose syncs schema indexes cleanly on server startup (`User`, `Submission`, `ReviewLog`, `Notification`, `PasswordResetToken`).
5. Configure `SECTOR_ADMIN_ACCOUNTS_JSON` as a production secret containing one `designatedCategory`, `officialEmail`, and strong `password` for each of the 18 official categories, then provision the accounts:
   ```bash
   MONGO_URI="<atlas-uri>" npm --prefix server run seed:sector-admins
   ```
   Do not commit the account mapping or passwords. Configure SMTP for password reset links and workflow email notifications.

### 2. File Storage (MongoDB GridFS)

1. Original photographs (`2000×1500` px / `1500×2000` px, 1–10 MB JPEG/PNG) are stored uncropped in MongoDB GridFS (`photographs` bucket) and streamed via `/api/photographs/file/:fileId`.
2. Word documents (`.docx`) and Excel supporting files (`.xlsx`/`.xls`) are stored in MongoDB GridFS (`documents` bucket) and streamed via `/api/documents/file/:fileId`.
3. All file download and streaming endpoints enforce authenticated role/ownership authorization on the backend.

### 3. Backend Hosting (Render)

1. Connect this repository on Render using [render.yaml](render.yaml) (or configure manually with Root Directory `server`, Build Command `npm install`, Start Command `npm start`).
2. Configure environment variables:
   - `NODE_ENV=production`
   - `MONGO_URI=<atlas-connection-uri>`
   - `JWT_SECRET=<64-char-cryptographic-secret>`
   - `CLIENT_URL=https://<your-vercel-domain>.vercel.app`
   - `COOKIE_SAME_SITE=none` (required when Vercel frontend & Render backend run on separate domains over HTTPS)
   - `SECTOR_ADMIN_ACCOUNTS_JSON=<secret-json-array>` (required only when provisioning the 18 sector accounts; do not expose this to the frontend)
   - Optional SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) for password reset & review status emails
3. Set Render Health Check Path to `/api/health`.

### 4. Frontend Hosting (Vercel)

1. Import this repository in Vercel. The included [vercel.json](vercel.json) configures `cd client && npm install && npm run build`, output directory `client/dist`, and SPA rewrites to `/index.html`.
2. Add Environment Variable:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
3. Redeploy after setting `CLIENT_URL` on Render to match your live Vercel origin.

## Health Check Endpoints

- `GET /api/health` — Returns service status, MongoDB connectivity state, MongoDB GridFS file storage readiness, and 18 official category count.
- `GET /api/health/categories` — Returns the 18 official TCE designated person categories.
