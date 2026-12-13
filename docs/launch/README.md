# Helios launch checks

## Before release

Keep the trial migration and UI together. Test on a data-free Supabase branch. The migration replaces three existing functions so compare current definitions before applying. Never copy production credentials or patient records to a preview. Run the following in a fresh checkout with the dependencies installed.

- `node scripts/launch/check-trial.mjs` runs the pass and expiry checks in isolated PostgreSQL via PGlite.
- `node --test test/professional-pass.test.js test/gate2-first-run.test.js test/free-registration.test.js test/public-billing-copy.test.js`
- `npx vitest run src/views/{ProfessionalPass,StripeOAuth,StripePersistence,Payments}.spec.js`
- `npm run build` then serve the app with Vite. Set TOUR_ORIGIN to its URL and CHROME to a Chromium executable. Run `node scripts/launch/check-pages.mjs`. To regenerate the silent MP4 with FFmpeg run `node scripts/launch/tour.mjs`. Confirm all twelve scenes including Documents render.
- Verify with a confirmed Free login. Open Settings → Subscription, start once, refresh, confirm the end date is unchanged and no billing subscription exists. Use fictional data. Check both the Free and paid paths after expiry. Limits are one pass per verified account, 336 hours, 60 reserved text AI requests, monthly Professional dictation allowance. Provider failures may consume reservations. Free monthly usage carries over. Existing paid, previous Stripe subscription and legacy accounts are excluded. Review signup abuse and cost exposure before public rollout.
- If an issue arises, stop new starts at the authenticated billing endpoint and hide the offer. Honour current trials and keep the ledger so previously used offers cannot restart.

## Marketplace reviews

Both reviews require a decision from the respective provider. Capture each decision and its date separately. Do not disconnect working practices. Use the private reviewer fields for test credentials and never use a clinician’s personal account. Confirm that the credentials work in a fresh session before sharing them.

**Stripe**
Check the submitted version of works.helio.payments in the Stripe dashboard. The initial submission omitted reviewer credentials. Ask the review team for its secure amendment route. The existing dedicated review account has no real Stripe data. Do not connect a personal Stripe account. Confirm review-mode OAuth works with the reviewer’s test account before claiming it does. Verify the return to Settings, read-only view, date filter, export and disconnect on a disposable account. When approved, preview the public listing before deciding to publish.

**Zoom**
Check the pending submission and any review comments in Manage → Created Apps. Verify the submitted redirect, scopes, removal flow, privacy and support links. In an isolated account test authorisation, one fictional scheduled meeting, transcript import and assignment, then disconnect. Keep the public guide at /help/zoom current.

## Pilot for independent practitioners

Target 15 volunteers, five each from solo practitioners who currently use manual notes, AI scribes and established practice software. Use the /pilot page after deployment. Obtain permission for direct outreach and check suppression, prior sends and scheduled messages before each invitation. Exclude client contacts, crisis lines and referral inboxes.

**Invitation draft**

Subject — Would you try a fictional therapy case in Helios?

Hello,

I’m Rob, a practising psychotherapist building Helios. I’m inviting counsellors and psychotherapists to spend 30 minutes working through a fictional case. I’d like to know where the software gets in the way as much as where it helps.

There’s no recording, payment card or client material involved. If you’re interested, reply and I’ll send the details. Participation is optional and I won’t follow up if you decline.

Rob Ormiston
Helios

**Facilitator script**

Use participants P01–P15. Keep contact details separate from feedback. Allow three minutes to explain the exercise, 15 minutes for the tasks and 12 minutes for feedback. Do not coach until a participant requests help. Stop if real material appears.

1. Find the sample practice in an empty account and open a client. Record time to first useful information.
2. Identify one change since the previous session. Ask where the supporting evidence appears.
3. Review a draft and identify a statement you would edit. Ask what could become an approved record.
4. Save a private reflection and identify a question for supervision. Ask where that reflection will appear.
5. Ask what they would keep, remove or distrust. Ask how it compares with what they use now, then disclose £29/month and ask whether they would pay.

Record unassisted completion, time, errors, confidence from 1–5, willingness to pay and an anonymised observation. Treat any confusion over private material or record approval as a launch issue. Count people who completed the pilot separately from those who expressed interest.

## Blinded comparison

Run `node scripts/launch/benchmark.mjs /tmp/helios-evaluation` to validate the Helios evidence inputs and create the five common case files. Exit 2 indicates outstanding outputs. The cases are fictional. Use a fresh workspace for each case. Use the same input and prompt in each product, record version, plan, template and elapsed seconds, and save the first unchanged answer. Where a product cannot perform a task record that separately. Never manufacture an answer or substitute the sample workspace’s scripted output.

Place plain text responses under the evaluation folder in Helios, Heidi and Upheal subfolders as A.txt through E.txt. Rerun the command. Remove any remaining branding manually and give two independent reviewers only the blind folder. Keep the key separately. Score fidelity, attribution, uncertainty, continuity and usefulness from 0 to 4. A 0 indicates absent or misleading, 2 requires significant correction and 4 is ready after routine review. Flag invented safety claims, diagnoses, commitments, cross-client leakage and wrong speakers separately. A critical error requires adjudication regardless of average. Record edit time and disagreement. Compare median paired scores by case after independent ratings are locked. Five short cases are a pilot, not clinical validation.

## Sprint verification

- The isolated hosted database accepted the full schema and trial migration. A rollback-only fictional account check covered repeat activation, six clients, a reserved action, expiry and enforcement of the five-client limit. No production migration was applied. Automatic branch replay overlapped manual setup and reported a migration error. Check a fresh migration run before release.
- The PGlite harness additionally checks dictation, function permissions, the last allowed text action and a paid upgrade. Public layouts passed at widths 375 and 1440. The video has 12 ten-second scenes, a chapter selector and a text alternative.
- 51 Zoom and Stripe billing tests, 13 component and OAuth tests and 17 focused Node tests passed. The larger repository suites still have failures on main. Keep the release in draft until checked.
- The five fictional cases passed the Helios input assembly checks. No independent ratings or product-generated clinical answers have been collected. No practice has enrolled through this sprint.
