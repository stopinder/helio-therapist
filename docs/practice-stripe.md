# Practice payments preview

Use Settings → Connections → Stripe → Sample payments for synthetic data on Vercel Preview. No migration or Stripe credentials are needed for samples. Real accounts require an isolated preview Supabase project with the practice payments migration, a separate server-only PRACTICE_STRIPE_MASTER and a Stripe App using OAuth. Keep preview separate from production data. See [OAuth setup](../stripe-app/README.md) for branch settings and upload steps.

Configure the app for read access to charges, invoices, balance transactions and payouts only. Register the branch preview origin plus /api/practice-stripe-return. Set PRACTICE_STRIPE_INSTALL to the Stripe Apps test OAuth install URL, PRACTICE_STRIPE_REDIRECT to that exact registered callback URL and PRACTICE_STRIPE_KEY to the corresponding developer test secret. Redeploy. Never use the Helios subscription key. Test connection, token renewal, link confirmation, disconnect and uninstall in Stripe before release.

The report reads up to 2,000 entries per resource, failing closed if any list exceeds that limit. Filters run locally. Refresh is manual and every two minutes while visible. The view covers the connected account including any unrelated charges. Use a dedicated practice account. Fees are charge and refund ledger fees. Currency conversion and full accounting reconciliation are outside this preview. A link applies to a Stripe customer and requires a customer ID. Disconnect deletes local credentials and links. Uninstall separately in Stripe.

## Restricted live keys on feature/stripe-payments-preview only

The branch preview supports a separate opt-in connection from Settings. The one-time view still discards the key. Saving checks all four Stripe reads and stores the key, customer links and Today preference in one AES-GCM encrypted record per Helios user in the isolated payments branch. The preview uses its existing Helios session, subscription and client ownership checks. It does not copy client names, emails or payment history to the preview database. Disconnection deletes the record. Revoke the key separately in Stripe when finished.

STRIPE_PREVIEW_MASTER (32 random bytes in base64) and STRIPE_PREVIEW_PUBLISHABLE are sensitive branch-only server variables. The isolated database policy checks a server-derived access value and opaque owner header. Keep the master and access header private. Replacing the master or deleting the branch makes existing connections inaccessible. Disconnect before retiring this preview. Never enable this branch-specific path in production.

## Production restricted keys

Production uses the server-only PRACTICE_STRIPE_MASTER (32 random bytes, base64) and the service-role practice_stripe and practice_payment_links tables. Keep the master stable. Replacing it requires re-encryption or disconnection first. Preview secrets and customer links are never imported. Only Professional and legacy users can save a restricted key. The server checks four read endpoints. The account holder must grant read-only permissions in Stripe. Removing the connection deletes the encrypted record and cascades to its customer links. Revoke the key separately in Stripe.
