# Module 01: Environment Setup & Project Initialization

## Environment Variables (`server/.env`)

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Runtime mode (`development`, `test`, `production`) |
| `PORT` | Express HTTP port (default `5000`) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret key for signing JWT authentication cookies |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS (`http://localhost:5173`) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

## Architecture Decisions

- **ESM Everywhere:** Both `client/` and `server/` run with `"type": "module"`.
- **Centralized Security Baseline:** `helmet`, strict `CLIENT_URL` CORS with `credentials: true`, JSON payload size limit (`1mb`), `cookie-parser`, request input sanitization (`$` / `.` key stripping and `<script>` tag removal), and rate limiting are enabled at the application root (`server/app.js`).
- **TCE Academic Theme:** Configured in `client/tailwind.config.js` using Primary `#142F50`, Secondary `#0F766E`, Background `#F4F7FA`, Cards `#FFFFFF`, Accent `#D6A84F`, and Text `#263445`.
