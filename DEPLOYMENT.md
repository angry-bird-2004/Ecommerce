# Vercel deployment

This repository contains three independent applications. Create three Vercel
projects from the same Git repository and set each project's **Root Directory**
to the directory shown below. Do not deploy from the repository root.

| Project | Root Directory | Build command | Output directory |
| --- | --- | --- | --- |
| Storefront | `frontend` | `npm run build` | `build` |
| Admin | `admin` | `npm run build` | `dist` |
| API | `backend` | `npm install` | Vercel Functions in `api/` |

Current deployment URLs:

- Storefront: `https://ecomfrontend-rho.vercel.app`
- Admin: `https://ecomadmin-one.vercel.app`
- API: `https://ecombackend-ochre-rho.vercel.app`

The storefront and admin projects include SPA rewrites for client-side routes.
The backend exposes its Express app as a Vercel Function at `/api/*`.

## Environment variables

Set these in the relevant Vercel project's **Settings → Environment Variables**.
Values from local `.env` files are not uploaded automatically.

### Storefront project

- `REACT_APP_API_URL`: `https://ecombackend-ochre-rho.vercel.app/api`
- `REACT_APP_STRIPE_PUBLIC_KEY`: Stripe publishable key, if card payments are enabled

### Admin project

- `VITE_API_URL`: `https://ecombackend-ochre-rho.vercel.app/api`

### API project

- `MONGO_URI`: MongoDB connection string
- `MONGO_DB_NAME`: database name (normally `ecommerce`)
- `JWT_SECRET`: a unique random secret of at least 32 characters
- `ADMIN_PASSWORD`: a unique admin password of at least 16 characters
- `FRONTEND_URL`: `https://ecomfrontend-rho.vercel.app`
- `ADMIN_URL`: `https://ecomadmin-one.vercel.app`
- `API_PUBLIC_URL`: `https://ecombackend-ochre-rho.vercel.app` (optional; set this if the API uses a different public domain)
- `BLOB_READ_WRITE_TOKEN`: create a **public** Vercel Blob store for this project and use its generated token
- `STRIPE_SECRET_KEY`: required only when card payments are enabled

The admin uploads images one at a time (maximum 4 MB each) to stay within
Vercel Function request-size limits. Images are stored in Vercel Blob instead
of the function's temporary filesystem. Product/category changes and order
management require the admin password; the admin session expires after eight
hours. Older product and order image URLs that point to `localhost` are served
from the checked-in `backend/upload/images` assets through the API.

## Before deploying

1. Rotate the MongoDB password and any other credentials that were ever stored
   in `backend/.env` or `backend/.env.example`. The `.env` file was tracked in
   Git, so removing it from the latest version does not erase it from prior Git
   history.
2. Ensure the MongoDB Atlas cluster is running and its network access list
   permits connections from Vercel. The API's `/api/health` endpoint returns
   `503` until MongoDB connects.
3. Configure the environment variables above in the matching Vercel projects.
   Frontend variables are embedded at build time, so redeploy both frontend
   projects after changing them.
4. Deploy the API, then verify
   `https://ecombackend-ochre-rho.vercel.app/api/health` returns HTTP 200 and
   `{"success":true,"server":"running","database":"connected"}`. Then test
   storefront and admin routes, sign-in, product image upload, and checkout.

Vercel's deployments are serverless; the API does not listen on a fixed port.
Local development still uses `npm start`/`npm run dev` for the frontends and
`node index.js` for the backend.
