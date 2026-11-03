# Vercel deployment

This repository contains three independent applications. Create three Vercel
projects from the same Git repository and set each project's **Root Directory**
to the directory shown below. Do not deploy from the repository root.

| Project | Root Directory | Build command | Output directory |e 
- API: `https://ecombackend-ochre-rho.vercel.app`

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
- `WHATSAPP_ACCESS_TOKEN`: Meta WhatsApp Cloud API access token
- `WHATSAPP_PHONE_NUMBER_ID`: the Cloud API sender phone-number ID
- `WHATSAPP_OWNER_PHONE`: your WhatsApp number in international format (for example, `+923001234567`)
- `WHATSAPP_ORDER_TEMPLATE_NAME`: name of your approved order-alert message template
- `WHATSAPP_ORDER_TEMPLATE_LANGUAGE`: template language code (defaults to `en_US`)
- `WHATSAPP_GRAPH_API_VERSION`: Graph API version (defaults to `v23.0`)

To enable order alerts, configure a WhatsApp Business Cloud API sender and
create/approve a template whose body has these seven placeholders in order:

1. Order ID
2. Customer name
3. Customer phone
4. Delivery address and city
5. Payment method
6. Order total (PKR)
7. Order items

For example: `New order {{1}} from {{2}}. Phone: {{3}}. Delivery: {{4}}. Payment: {{5}}. Total: PKR {{6}}. Items: {{7}}.`
The API sends the template to `WHATSAPP_OWNER_PHONE` when a COD or successfully
paid card order is confirmed. WhatsApp credentials are never sent to the
storefront. If the WhatsApp variables are omitted, orders continue normally
without sending alerts; API delivery failures are logged and do not undo a
saved order.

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
   Then deploy the storefront and admin and test sign-in, product image upload,
   product discounts, shipping totals, and checkout.

Vercel's deployments are serverless; the API does not listen on a fixed port.
Local development still uses `npm start`/`npm run dev` for the frontends and
`node index.js` for the backend.
