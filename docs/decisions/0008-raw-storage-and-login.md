# 0008 Raw storage on Vercel Blob, and login

## Context
On Vercel the file system is temporary, so raw SEC and Yahoo responses written to disk were lost after each run. The live site was also open to anyone, including the route that makes SEC requests.

## Choice
- Raw storage: a `RawStore` interface with `LocalStore` (RAW_DIR, used locally) and `BlobStore` (private Vercel Blob store `corpus-raw`, used on Vercel with RAW_STORE=blob). Files are named by SHA-256, written once and never overwritten. Every read checks the bytes against the stored hash and refuses a mismatch. Uses the official `vercel` Python SDK.
- Login: argon2 password hashes (`argon2-cffi`); 15-minute HS256 access tokens (`PyJWT`); random 14-day refresh tokens stored hashed, single use and rotated, with reuse revoking every token for that user. Both live in httpOnly, Secure, SameSite=Lax cookies.
- Deny by default: middleware requires a signed-in user on every `/v1` route except sign-in, refresh, sign-out and invite sign-up. POST requests must carry `X-Corpus: 1` (CSRF). Loading filings is admin only.
- Five failed sign-ins lock an email for 15 minutes, counted in Postgres so it holds across serverless instances. Unknown emails get the same answer and timing as wrong passwords.
- Accounts: admins are created only with `corpus create-user`, which reads the password from the terminal. Self sign-up works only with SIGNUP_CODE, which is unset in production.
- The API refuses to start without a JWT_SECRET of at least 32 characters.

## Alternatives
Neon's S3 settings (placeholders only, no bucket); Vercel password protection (paid add-on, no roles); an OIDC provider (another account and service for a one-person app).

## Amendment, 26 Dec 2026: sign-in is optional, and logos
- Anyone can browse and solve without an account. Signing in saves progress to `user_progress`, scoped to the user. Only `/v1/auth/me` and `/v1/progress` need a user, and loading filings still needs an admin.
- Progress merges the same way on server and browser: solved and revealed never flip back, attempts take the larger count. On sign-in the browser's progress and the account's are merged both ways.
- A stale or bad token no longer blocks reading; it only fails where a user is required.
- Logos: Clearbit's free logo URL shut down in December 2025. We take each company's website from its Yahoo profile (`catalog_company.website`, filled by `corpus backfill-domains` and on each profile view), clean it to a bare host, and show the site's own icon from Icon Horse (no key). A letter tile shows when there is no website or icon. Brandfetch or Logo.dev give sharper logos by ticker but need an account key.
