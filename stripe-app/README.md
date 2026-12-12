# Helios · Stripe Apps OAuth

This is an API-only app. Helios supplies the user interface. The proposed ID is works.helio.payments. Stripe checks availability at first upload. The app requests four read permissions. No credential belongs in this folder.

## First upload on Windows

Install Node.js with npm and the [Stripe CLI](https://docs.stripe.com/cli/install). From the repository root in PowerShell, run the following command on the OAuth branch.

```powershell
.\stripe-app\Upload-Helios.ps1
```

Use -Login if you need to sign in to the Stripe account that owns Helios. The script uploads in live mode. Check the CLI account prompt before confirming. The script stages the manifest, a dependency-free npm package with lockfile and a 300 × 300 copy of the Helios mark in a temporary directory. Add -PrepareOnly to stop before login. Uploading a version leaves review and publication as separate steps. Increment the version before a later upload.

## Configure an external test

1. Open [Created apps](https://dashboard.stripe.com/apps/created), select Helios and enable External test. Get the OAuth authorisation URL from Test OAuth. Use the link matching the developer key mode.
2. Before testing on a separate deployment, add its exact stable HTTPS callback ending in /api/practice-stripe-return to allowed_redirect_uris and upload the updated manifest. The test branch requires PRACTICE_STRIPE_SANDBOX=true, the isolated payments Supabase branch (ojygqgykjjfsuxbxreji) with the payments migration, a separate PRACTICE_STRIPE_MASTER and a Professional or legacy test user. Use the same HTTPS origin for login, Settings and callback. Keep test credentials isolated.
3. Set PRACTICE_STRIPE_TESTERS to a comma-separated list of approved Helios auth user UUIDs. External channel links are hidden from everyone else. This only gates initiation inside Helios. Keep external links private. Set server-only PRACTICE_STRIPE_INSTALL to the complete Stripe authorisation URL including client_id, PRACTICE_STRIPE_REDIRECT to the registered callback and PRACTICE_STRIPE_KEY to a separate restricted developer key with only Connect OAuth set to Write in Vercel. Redeploy. Keep the existing production PRACTICE_STRIPE_MASTER unchanged. Never reuse the therapist’s key or the subscription webhook signing secret.
4. Sign in with an unconnected eligible account. Check cancellation, successful consent, payment history, Today totals, refresh after an hour and disconnect. Verify an existing restricted-key user still sees their original payments. Disconnect deletes the Helios connection and customer associations. Uninstall in Stripe to revoke the app there.

## Release

Use https://helio.works/settings for Marketplace onboarding and https://helio.works/api/practice-stripe-return for the production callback. Configure the public OAuth link from the app Settings tab for review. Public installation requires publication. Keep the external test URL out of the public rollout. Removing the install link stops new connections. Leave the developer key in place for renewal. No migration is needed beyond the existing practice_payments migration.

[OAuth guide](https://docs.stripe.com/stripe-apps/api-authentication/oauth) · [Publication checklist](https://docs.stripe.com/stripe-apps/publish-app)
