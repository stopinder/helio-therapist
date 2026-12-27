<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
</script>
<template>
  <PublicPageShell eyebrow="Security and confidentiality" title="Helios Trust Centre"
    summary="Before you add a client, decide what you need to keep, who should see it and which services you want to use.">
    <section class="rounded-panel bg-brand-sage-soft p-6">
      <h2 class="type-subsection">Try the workflow with fictional data</h2>
      <p class="mt-2">In an empty workspace, open Clients and select Add sample practice. You can explore a draft and a client history before connecting any external accounts.</p>
    </section>
    <section>
      <h2 class="type-subsection">Assurance and current evidence</h2>
      <dl class="mt-3 space-y-3">
        <div><dt class="font-semibold">Access boundaries · described</dt><dd>Authenticated access, therapist-scoped database policies and explicit approval of clinical records are part of the application design.</dd></div>
        <div><dt class="font-semibold">Independent certification · not evidenced here</dt><dd>Helios does not claim independent SOC 2 or ISO 27001 certification, an external penetration test, or a verified recovery time on this page.</dd></div>
        <div><dt class="font-semibold">Processing arrangements · confirm before use</dt><dd>Request the current data processing agreement, subprocessor list, hosting region, retention and deletion arrangements and available security evidence from <a class="text-action-link underline" href="mailto:hello@helio.works?subject=Helios%20security%20and%20processing%20enquiry">hello@helio.works</a>. Do not include client information in your enquiry.</dd></div>
      </dl>
      <p class="mt-3">Before undertaking an assurance review, request evidence of access isolation tests, encryption and key management, backup restoration tests, retention and deletion tests, incident response arrangements and independent penetration testing. No independent audit results are presented here. These descriptions are not a substitute for your own practice’s confidentiality and data protection assessment.</p>
    </section>
    <section>
      <h2 class="type-subsection">Where your information goes</h2>
      <p class="mt-2">Supabase provides sign-in, database and file storage. Database row-level policies restrict access to therapist records. Helios also runs server functions on Vercel. Resend handles account email.</p>
      <p class="mt-2">If your practice requires a particular hosting region, retention period or processing agreement, confirm the arrangements with us before adding identifiable information.</p>
    </section>
    <section>
      <h2 class="type-subsection">What becomes part of a client record?</h2>
      <p class="mt-2">Imported transcripts and AI drafts are working material. Review the wording, speaker attribution and omissions before approval. An approved Clinical Record is locked. Use an amendment to correct it. Write about your own responses in Reflect, separately from the clinical record.</p>
    </section>
    <section>
      <h2 class="type-subsection">Recording is optional</h2>
      <p class="mt-2">Use Add session notes to document an encounter yourself, without recording it. If you have permission to import a transcript, check the client, date and speakers before generating a draft. Dictation of your own notes is separate from recording a therapy session.</p>
    </section>
    <section>
      <h2 class="type-subsection">AI and dictation</h2>
      <p class="mt-2">When you use AI, relevant material can be sent to OpenAI through the Helios server. Dictation involves sending audio for transcription. API content is excluded from model training by default. Processing may involve retention. Remove unnecessary identifiers before starting.</p>
      <p class="mt-2">When using session audio (if available), the microphone recording or selected file stays in the current browser tab until you choose transcription. Individual audio segments are then sent through the authenticated Helios endpoint to OpenAI. A transcript remains a draft until you explicitly import it; raw audio is not added to the client record by this workflow. The tab is not a secure long-term audio store. Any local downloads are your responsibility.</p>
      <RouterLink class="text-action-link underline" to="/ai-data">Read about AI processing and usage data</RouterLink>
    </section>
    <section>
      <h2 class="type-subsection">Optional connections</h2>
      <ul class="mt-3 space-y-3">
        <li><strong>Zoom.</strong> Check consent and the meeting’s recording settings before capture. Review imported material before assigning it. Removing a connection does not erase existing copies. <RouterLink class="text-action-link underline" to="/help/zoom">Zoom guide</RouterLink></li>
        <li><strong>Google Calendar.</strong> Review the requested permissions during sign-in. Keep sensitive clinical details out of calendar titles.</li>
        <li><strong>Stripe.</strong> The practice connection reads transactions, fees, invoices and payouts. It cannot issue refunds or move money. Protect downloaded CSVs as financial records. <RouterLink class="text-action-link underline" to="/help/stripe">Stripe guide</RouterLink></li>
      </ul>
    </section>
    <section>
      <h2 class="type-subsection">Leaving Helios or reporting a concern</h2>
      <p class="mt-2">Ending a subscription keeps your workspace on Free. For access, correction, retention or deletion requests, email <a class="text-action-link underline" href="mailto:hello@helio.works">hello@helio.works</a> from your account address. Explain the issue without including passwords, notes or client details. Approved records may need separate handling.</p>
      <RouterLink class="text-action-link underline" to="/privacy">Read the privacy notice</RouterLink>
    </section>
  </PublicPageShell>
</template>
