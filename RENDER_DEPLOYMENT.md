# Render API deployment

The API repository root contains `render.yaml`. It defines a Node.js web service,
builds the Prisma Client and TypeScript output, starts `dist/server.js`, checks
`/api/v1/health`, and disables automatic deployments. It does not run database
migrations or seed data during build or startup.

## Environment

Set these values in Render without committing them:

- `DATABASE_URL`: Neon production pooled connection string for API requests.
- `DATABASE_URL_UNPOOLED`: Neon production direct connection string for controlled
  schema migration releases only.
- `JWT_SECRET`: strong, private signing secret.
- `ADMIN_EMAILS`: comma-separated platform administrator email allowlist.
- `CORS_ORIGIN`: additional exact browser origin(s), comma-separated. The
  production frontend origin `https://laag-go-web.onrender.com` is explicitly
  allowlisted by the API; add any other approved origins here. Do not use `*`.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`:
  required for media upload and management.

The Blueprint sets `NODE_ENV=production` and
`DEFAULT_ORGANIZATION_SLUG=cj-cebu-adventures`. Render supplies `PORT`; do not
set a fixed port. `DATABASE_URL` should use Neon's pooled host (`-pooler`), while
`DATABASE_URL_UNPOOLED` must use its direct host (without `-pooler`).

## Production release sequence

1. Review the migrations and confirm the production branch is the intended target.
   The production Neon branch is currently empty; no production migration or
   seed was performed as part of preparing this configuration.
2. Run the existing migration workflow as a separately authorized release step,
   using the direct URL without changing the saved pooled URL:

   ```sh
   DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run db:deploy
   ```

   This executes `prisma migrate deploy` against the configured direct URL.
   Do not run this from API startup or the normal build command.
3. Before enabling production inquiry, registration, and admin workflows, create
   the active default organization and required roles/admin account through a
   separately reviewed, explicitly authorized data-bootstrap procedure. The
   existing seed script is manual (`npm run db:seed`), requires
   `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD`, and is not
   part of the Render Blueprint or startup process.
4. Configure the exact production frontend origin in `CORS_ORIGIN`, then
   manually deploy the service after approval. Check Render's health status and
   exercise health, login, registration, public itinerary, and inquiry flows.

The application CORS middleware allows requests without an `Origin` header and
browser requests only when their exact origin is listed in `CORS_ORIGIN`. Add
production and preview origins explicitly if both are required; do not allow
arbitrary origins.
