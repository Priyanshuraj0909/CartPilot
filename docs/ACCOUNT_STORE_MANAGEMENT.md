# Account and store management continuation

The user explicitly requested development beyond the Phase 14 submission boundary.
Current verification and deployment status (21 October 2026) are in FINAL_STATUS.md
and docs/RELIABILITY_RELEASE.md; older verification paragraphs below are historical.

Implemented: account signup/login/logout, server-stored revocable 8-hour sessions,
scrypt password hashing with individual salts, hashed session tokens, production
read-API authentication, server-bound merchant scope including legacy unscoped product
analysis, filtered merchant listings, authenticated product create/edit/archive,
price-history preservation, atomic bounded sales import with reference deduplication,
sales ranking/revenue summaries and on-demand low-stock alerts.

Run migrations before starting: `python -m alembic upgrade head` applies `15_accounts`
and `16_reliability` (shared auth limits and saved orchestration ownership).
Existing seeded merchants cannot be claimed by signing up with their email; signup
creates a separate new store. Add products through Products, then upload sales CSV.
Required headers: `reference,product_id,quantity,unit_price,ordered_at`. One product
per reference, up to 500 rows, timezone-aware past timestamps. This is a simple CSV
format; quoted commas are not supported. Import does not adjust physical inventory.
Archive retains historical orders. Externally sourced products must be managed in
the source store. Price edits record history and remain subject to stale action checks.

Production always requires authentication. For authenticated local development set
backend REQUIRE_AUTH=true and frontend VITE_REQUIRE_AUTH=true, then restart/rebuild.
Anonymous seeded demos remain supported only in development/test by default. The
frontend stores the session token in sessionStorage and sends Authorization headers.
The dashboard top bar provides a **Sign out** action. It revokes the current session
server-side and returns to sign-in, so another merchant account can be used. HTTPS is
required for hosted deployment.

Account Settings is available from the sidebar and top-bar settings button. Its Danger
zone permanently deletes the signed-in account and its merchant-owned catalog, orders,
recommendations, agent summaries, commerce data and sessions. Deletion is available
only to an authenticated session and requires the current password plus the exact
`DELETE` confirmation. The server derives the account/store from the bearer session;
clients cannot select a different account. The operation is committed as one database
transaction, and a failure rolls it back. A successful deletion revokes all sessions
and returns the browser to sign-in. This cannot be undone.

Account deletion verification: backend account lifecycle tests cover successful scoped
deletion, session revocation, preservation of a different merchant, wrong-password
rejection and invalid confirmation. Frontend account tests cover the confirmation flow,
session clearing, and a rejected request that leaves the account signed in. The
frontend production build passes. Full verification on 1 December 2026: 740 backend
tests passed and 5 were skipped; 183 frontend tests passed across 22 files; the
TypeScript/Vite production build passed.

Production action writes and Shopify routes remain blocked even for logged-in users.
No supplier orders, Shopify writes, email provider, email verification or admin console
was added. A forgotten CartPilot login email can be changed using the exact store name,
account password and a replacement email. The old email is not required. The change is
immediate, updates the account and merchant contact email together, and revokes all
existing sessions. CartPilot doesn't verify delivery to the new address, so enter an
inbox you can access. If both the store name and account password are unavailable,
there is no automated recovery path. Low-stock notifications are computed on demand,
not persistent delivered email. Database-backed authentication attempt budgets are
implemented. Provider ingress limits and broader security/browser/load
audits remain necessary before general public launch.

Historical report/PPT and Phase 14 results describe the previous verified MVP; this
continuation supersedes their authentication/product-management limitations only.
Old anonymous deployment smoke commands must now supply an authenticated bearer token
for protected business reads; root health remains public.

Verification: **569 backend tests passed in 17.18 seconds**, including account lifecycle,
expiry, foreign-store denial, CRUD/archive, repeat/conflicting imports, authenticated
production restrictions and five-product new-store orchestration. **78 frontend tests**
passed across 10 files, including account signin/logout. TypeScript/Vite build and fresh
SQLite migrations through 15_accounts passed. No new browser/Lighthouse/load test or
managed PostgreSQL migration was performed; changes remain local and unpushed.

Deployment smoke accepts an optional CARTPILOT_SMOKE_TOKEN process environment variable.
Use a fresh account session and at least one owned product; do not put tokens in command
arguments or checked-in files. The smoke keeps its authenticated production 403 checks.

## Visible workspace update — 4 October 2026

Navigation now includes Manage Store, Sales & Insights and Notifications. Account entry
is visible in anonymous demo workspaces; production builds always present account access.
Sales ranking and stock alerts load on page entry; CSV sample download and product IDs
are visible. Footer version marker: `Merchant workspace v15.1`.

Verification: 583 backend tests and 87 frontend tests passed; production build passed.
A fresh isolated real-browser walkthrough created an account and product, uploaded a
sales CSV, displayed 40.00 recorded revenue and checked notifications/mobile layout.
The configured Neon DB was read-only checked at revision 15_accounts. This does not
prove the Vercel backend uses that same database. Requests to the supplied public frontend
URL timed out from the execution environment; live deployment has not been certified.
# Dashboard shortcuts

The dashboard now exposes product management, sales import/insights and stock
notifications directly in a merchant workspace panel. New accounts start with an
empty store; add products and import sales before expecting populated revenue or
product recommendations. These pages are also available from the sidebar.

## Account screen design

Login and signup use a responsive CartPilot brand panel and a dedicated vertical
form. Store name has its own labeled input and helper text. Inputs include autofill
hints; password visibility uses a named toggle; submission disables the fieldset;
errors use an alert; keyboard focus is visible. Desktop and 390px mobile layouts
were inspected in a real browser (no horizontal overflow or browser errors).


## Easier sales import — 4 October 2026

Sales & Insights now accepts a chosen CSV, a dragged file, pasted CSV text, and files
available through the browser clipboard. Every method stages the same validated rows
for a preview; only **Import sales** submits them. Clipboard file support depends on
browser/OS; the file picker and text area remain available. Limits: 500 rows, 200 KB,
required header, integer IDs/quantities, nonnegative decimal prices, unique references,
and past timezone-aware dates. Backend validation and merchant ownership remain final.

For a beginner test: choose the product under **Product for test example**, click
**Insert test example**, review the two rows, and click **Import sales**. The app fills
its real ID and current selling price. Quantity is 2 + 1, so a 1099.00 product adds
3297.00 revenue. Use a test store. The preview has not written anything before import.
Click **Import sales** again with the same preview: the backend skips matching references.
Editing the pasted text invalidates the preview. Sample download remains available.
Import messages now retain imported/skipped counts; revenue uses the INR formatter.

Verification: 122 frontend tests and production build pass, including picker/drop/file
paste/text staging, explicit submission, duplicate counts, failure retry, malformed input,
size/row limits and missing timezone. Browser walkthrough of the importer used isolated
mock responses to avoid writing to the configured merchant database.

### File-picker/drop follow-up

The upload area now has an explicit **Choose CSV file** button, immediate reading/ready
filename feedback and inline errors. Preview appears before the test-example panel.
Drops are captured across the upload area, including the picker button, and read file
items when the browser supplies an empty file list. FileReader supports browsers without
File.text. Cancelling the picker is silent; dropping a link shows an actionable error.
Verification: 127 frontend tests and build passed. Real Chrome read a native CSV through
the picker and a native DataTransfer file dropped on the button, with immediate readiness
and preview. API responses were mocked for the UI check; no merchant data was imported.

### Individual analysis from AI Manager

AI Manager Step 2 now shows **View & analyze** beside each loaded product. Search by
name, SKU or category, then click that button to open the existing product drawer.
Click **Run Restock Analysis** to test restocking, or choose Pricing, Promotion or
Listing analysis. Opening the drawer does not select the checkbox or run a store plan.
Verification: 128 frontend tests and the production build passed. A real browser opened
the drawer from AI Manager with all four analysis buttons and no browser errors.
