# RR Fashion — Supabase backend for GitHub Pages

This package keeps your existing `index.html` storefront and GitHub Pages hosting. Supabase provides authentication, PostgreSQL, product catalogue, order storage, stock updates, contact messages and protected admin access.

## Included
- `index.html` — your original RR Fashion design, with the Supabase client and adapter connected.
- `backend.js` — customer auth, live product loading, secure checkout RPC, order history/tracking and contact form integration.
- `admin.html` + `admin.js` — protected admin dashboard for orders, product catalogue and customer messages.
- `config.example.js` — configuration template; copy to `config.js`.
- `supabase/schema.sql` — tables, RLS policies, checkout/tracking functions, sample product seed data and product image bucket.

## 1. Create the Supabase project
1. Create a project at https://supabase.com/dashboard.
2. Open **Project Settings → API** (or API Keys).
3. Copy the Project URL and the publishable key (older projects may call it the `anon` key).
4. In this repository, edit `config.js`:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `UPI_ID` — your real UPI VPA, e.g. `yourshop@bank`
   - Keep WhatsApp number `918368568776` only if it is still correct.

The publishable/anon key is designed for browser use when Row Level Security is enabled. Never put a `service_role`, secret key, database password or other privileged credential in GitHub.

## 2. Create the database
1. In Supabase Dashboard, open **SQL Editor → New query**.
2. Paste all contents of `supabase/schema.sql`.
3. Run it and check for success.
4. Open **Table Editor → products**. Review the 19 sample products, edit prices/stock and replace placeholder catalogue information as needed.

The SQL creates RLS policies. Customers can read active products and their own orders. Admin privileges are checked in the database, not by hiding an admin link.

## 3. Create your admin account
1. Open **Authentication → Users** in Supabase.
2. Add/invite the email address you will use for the store admin. Set a strong password.
3. Copy that user's UUID.
4. Run this SQL in SQL Editor, replacing the UUID:
   ```sql
   insert into public.user_roles (user_id, role)
   values ('PASTE-ADMIN-USER-UUID-HERE', 'admin')
   on conflict (user_id) do update set role = excluded.role;
   ```
5. Open `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPO/admin.html` and sign in.
6. Confirm a normal customer account is denied access to the dashboard.

Never add an admin role through a public signup form.

## 4. Configure Auth URLs
In Supabase **Authentication → URL Configuration**:
- Set **Site URL** to your deployed GitHub Pages URL.
- Add the exact GitHub Pages URL under **Redirect URLs**.
- If you use a custom domain, add that URL too.
- Email confirmation can remain enabled; customers will need to confirm their email before login if enabled.

## 5. Deploy to GitHub Pages
Copy these files into the root of your existing GitHub repository:
```
index.html
backend.js
config.js
admin.html
admin.js
```
Also copy the `supabase/` folder. Commit and push to the branch/folder currently used by GitHub Pages. No Node build step is required. The Supabase JavaScript client is loaded from jsDelivr CDN.

If GitHub Pages is configured to deploy from `/docs` or another folder, put the website files in that published folder.

## 6. Test before announcing the shop
- Open the deployed storefront in a private/incognito browser.
- Register a test customer, confirm email if enabled, and log in.
- Add products and test checkout with a valid Indian 10-digit phone and 6-digit PIN.
- Check the new order in `admin.html`.
- Update the order status and confirm it appears in customer order history.
- Test order tracking with both order number and the same phone number.
- Submit the contact form and check Customer messages in admin.
- Test UPI only after setting your real UPI ID. UPI status remains **awaiting verification** until the shop verifies the transaction manually and marks it paid in the database/admin workflow.

## Payment behaviour
- COD orders are stored with payment status `pending`.
- UPI orders are stored with payment status `awaiting_verification`.
- The site can open a UPI payment app using your configured VPA and order amount. This is **manual UPI collection**, not an automatic payment gateway callback. Verify the money in your bank/UPI app before marking an order paid.
- Do not treat a screenshot or customer-provided UPI reference as proof of payment.

## Important production notes
- The checkout database function reads prices and stock from Supabase, calculates shipping (₹79 below ₹2,000; free at/above ₹2,000), creates the order and decrements stock in a database transaction. Browser-submitted prices are not trusted.
- Guest checkout is enabled to match the supplied storefront. Guest order tracking requires both the order number and phone.
- The current checkout RPC is rate-limit-light. Before a high-traffic public launch, add CAPTCHA/bot protection and consider moving checkout through a Supabase Edge Function for throttling and additional validation.
- Product images are not invented. The current site uses its original vector illustrations until you add real product image URLs in the admin catalogue.
- This is not a full payment gateway. To accept automatic online payments and receive verified payment callbacks, integrate a payment provider later using server-side Edge Functions and provider webhooks.
- Review shipping, returns, privacy, tax/GST and store contact information before taking live orders.

## Troubleshooting
- “Invalid API key” — check URL/key in `config.js`; use publishable/anon key, not secret key.
- Products not loading — run the SQL file and check `products` RLS policy.
- Admin access denied — confirm the logged-in user's UUID exists in `user_roles` with role `admin`.
- Email signup works but login does not — confirm the email if Supabase email confirmation is enabled.
- If the storefront appears unchanged after deployment, hard refresh (Ctrl+Shift+R) and verify the repository's GitHub Pages publishing source.

## Documentation
- Supabase JS CDN/install: https://supabase.com/docs/reference/javascript/installing
- Supabase client initialization: https://supabase.com/docs/reference/javascript/initializing
- Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- GitHub Pages deployment: https://docs.github.com/en/pages
