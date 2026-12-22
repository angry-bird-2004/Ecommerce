# Vercel deployment

This repository contains three independent applications. Create three Vercel
projects from the same Git repository and set each project's **Root Directory**
to the directory shown below. Do not deploy from the repository root.

| Project | Root Directory | Build command | Output directory |
| --- | --- | --- | --- |
| API | `backend` | Vercel default | Vercel default |
| Storefront | `frontend` | `npm run build` | `build` |
| Admin | `admin` | `npm run build` | `dist` |

The storefront and admin projects include SPA rewrites for client-side routes.
The backend rewrites every `/api/*` URL to one Vercel Function, which forwards
the original path to Express so routes with multiple path segments work.
The API accepts the configured storefront origin and storefront Vercel preview
deployments; set `FRONTEND_URL` to the production storefront URL (or a
comma-separated list of trusted storefront origins) when using a custom domain.

## Environment variables

Set these in the relevant Vercel project's **Settings → Environment Variables**.
Values from local `.env` files are not uploaded automatically.

### Storefront project

- `REACT_APP_API_URL`: `https://ecombackend-ochre-rho.vercel.app/api`
- `REACT_APP_GOOGLE_CLIENT_ID`: OAuth 2.0 Web client ID from Google Cloud Console
- `REACT_APP_STRIPE_PUBLIC_KEY`: Stripe publishable key, if card payments are enabled

### Admin project

- `VITE_API_URL`: `https://ecombackend-ochre-rho.vercel.app/api`

### API project

- `MONGO_URI`: MongoDB connection string
- `MONGO_DB_NAME`: database name (normally `ecommerce`)
- `JWT_SECRET`: a unique random secret of at least 32 characters
- `ADMIN_PASSWORD`: a unique admin password of at least 16 characters
- `FRONTEND_URL`: `https://ecomfrontend-rho.vercel.app`
- `GOOGLE_CLIENT_ID`: the same OAuth 2.0 Web client ID used by the storefront
- `ADMIN_URL`: `https://ecomadmin-one.vercel.app`
- `API_PUBLIC_URL`: `https://ecombackend-ochre-rho.vercel.app` (optional; set this if the API uses a different public domain)
- `BLOB_READ_WRITE_TOKEN`: create a **public** Vercel Blob store for this project and use its generated token. Product images and `.glb` models (up to 4 MB each) are stored there.
- `STRIPE_SECRET_KEY`: required only when card payments are enabled
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`: required for signup verification emails. Configure these with credentials from your SMTP email provider. Use port `587` with `SMTP_SECURE=false`, or port `465` with `SMTP_SECURE=true`.
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_RECIPIENT_PHONE`, `WHATSAPP_ORDER_TEMPLATE_NAME`, and `WHATSAPP_GRAPH_API_VERSION`: required for owner WhatsApp order alerts. `WHATSAPP_ORDER_TEMPLATE_LANGUAGE` defaults to `en`.

To enable order alerts, configure Meta's WhatsApp Business Cloud API for the store and add the owner recipient as an opted-in contact. Create and get approval for a utility message template named to match `WHATSAPP_ORDER_TEMPLATE_NAME`, with four body parameters in this order: order ID, customer name, total, and item summary. For example: `New order received. Order #{{1}}. Customer: {{2}}. Total: PKR {{3}}. Items: {{4}}.` Set `WHATSAPP_PHONE_NUMBER_ID` to the sending business phone-number ID from Meta, `WHATSAPP_RECIPIENT_PHONE` to the owner number in international format (`923094840711`), and `WHATSAPP_GRAPH_API_VERSION` to a currently supported version from Meta. Keep the access token only in the API project's environment variables; never add it to frontend configuration or commit it.

The API sends the alert only after a COD order is committed or a card payment is confirmed, and only once for an order. WhatsApp API failures are logged without undoing a successful order; the API waits up to five seconds for each notification attempt.

Signup sends a six-digit verification code to the supplied email address. Codes
expire after 10 minutes, can be requested once per minute, and allow up to five
verification attempts. The API stores only a keyed hash of each code in MongoDB.
Password reset links are also sent through the configured SMTP service, expire
after 15 minutes, and are stored as keyed hashes. Google-linked accounts can set
a password through this reset flow and then use either sign-in method.

Google sign-in uses Google Identity Services in the storefront and verifies the
returned ID token in the API. Create an OAuth 2.0 Web application client in
Google Cloud Console, add the storefront's production and local origins to its
authorized JavaScript origins, and set its client ID in both projects above.
Frontend environment values are embedded at build time, so redeploy the
storefront after changing its client ID. If `/api/auth/google` returns `401`,
confirm that the deployed storefront's `REACT_APP_GOOGLE_CLIENT_ID` and the
API's `GOOGLE_CLIENT_ID` are the same Web client ID, and redeploy both projects
after changing either value.

The admin uploads images one at a time (maximum 4 MB each) to stay within
Vercel Function request-size limits. Images are stored in Vercel Blob instead
of the function's temporary filesystem. Product/category changes and order
management require the admin password; the admin session expires after eight
hours. Older product and order image URLs that point to `localhost` are served
from the checked-in `backend/upload/images` assets through the API.

Admins can also select **Edit bill** directly from a confirmed COD order in the
order list to change individual product prices, the order-wide discount, and
shipping. Each prior bill total and product-price snapshot is kept in the
order's adjustment history. Confirmed orders paid by card, and COD orders that
have moved beyond the confirmed status, cannot be repriced.

Order placement, inventory reservation, and the matching cart update use a
MongoDB transaction; cancellation restores inventory in a transaction. Use
MongoDB Atlas or another replica-set deployment; standalone MongoDB instances
do not support these order workflows. For local MongoDB, enable a replica set
in the MongoDB server configuration (for example, `replication.replSetName:
rs0`), restart the server, then run `rs.initiate()` once in `mongosh`. Paid
Stripe orders are automatically refunded when cancellation succeeds.

Shipping charges and the order-wide discount are stored in MongoDB and managed
from the admin **Shipping & Discounts** page. Product-level discounts are set
by entering a regular price and a lower sale price, or by applying a discount
percentage when adding or editing a product. Deploy the API before the frontends
so `/api/store-settings` is available for storefront totals and admin updates.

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
   `{"success":true,"server":"running","database":"connected"}`. Also verify
   `/api/store-settings` returns the current shipping and discount settings.
   Then deploy the storefront and admin and test sign-in, product image and
   `.glb` model uploads, product discounts, shipping totals, and checkout.

Vercel's deployments are serverless; the API does not listen on a fixed port.
Local development still uses `npm start`/`npm run dev` for the frontends and
`node index.js` for the backend.
