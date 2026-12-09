<template>
  <PublicPageShell title="Use Zoom with Helios" eyebrow="Integration guide" summary="Connect your Zoom account, schedule appointments, and review imported transcripts in Helios.">
    <section>
      <h2 class="type-subsection">Connect Zoom</h2>
      <ol class="mt-2 list-decimal space-y-2 pl-6 type-body text-ink-secondary">
        <li>Create a Helios workspace or sign in to your existing workspace.</li>
        <li>Open <router-link class="text-action-link hover:underline" to="/settings">Settings</router-link>, find Zoom, and select <strong>Connect</strong>.</li>
        <li>Sign in to the Zoom account you use for your practice, review the permissions, and select <strong>Allow</strong>.</li>
        <li>Return to Helios Settings and confirm that Zoom shows <strong>Connected</strong>.</li>
      </ol>
    </section>
    <section>
      <h2 class="type-subsection">Schedule a Zoom appointment</h2>
      <p class="mt-2 type-body text-ink-secondary">Open the Calendar in Helios and start a new appointment. Select your client, choose the date and time, and select the Zoom option available in the scheduler. Once the appointment is saved, open it to find the meeting link.</p>
    </section>
    <section>
      <h2 class="type-subsection">Review an imported transcript</h2>
      <p class="mt-2 type-body text-ink-secondary">Transcript import requires a Zoom account that supports cloud recording and audio transcription, with those settings enabled. Follow your practice’s consent process before recording. After the meeting ends, wait for Zoom to finish processing the transcript.</p>
      <ol class="mt-2 list-decimal space-y-2 pl-6 type-body text-ink-secondary">
        <li>Open <strong>Transcript Inbox</strong> in Helios.</li>
        <li>Find the meeting and confirm the client and session before assigning it.</li>
        <li>Open the Clinical Workspace, review the transcript or Zoom note, and prepare a session summary. Review and edit the draft before saving it.</li>
      </ol>
    </section>
    <section>
      <h2 class="type-subsection">Disconnect and remove Helios</h2>
      <ol class="mt-2 list-decimal space-y-2 pl-6 type-body text-ink-secondary">
        <li>In Helios, open <strong>Settings</strong> and select <strong>Disconnect</strong> next to Zoom.</li>
        <li>In the <a class="text-action-link hover:underline" href="https://marketplace.zoom.us/">Zoom App Marketplace</a>, open <strong>Manage</strong> and then <strong>Added Apps</strong>.</li>
        <li>Find Helios, select <strong>Remove</strong>, and confirm.</li>
      </ol>
      <p class="mt-2 type-body text-ink-secondary">Disconnecting removes the saved Zoom connection from Helios and stops future imports through that connection. Previously imported transcripts and saved clinical documents remain in your workspace. For help with removing stored data, see the <router-link class="text-action-link hover:underline" to="/privacy">Privacy Notice</router-link> or contact support.</p>
    </section>
    <section>
      <h2 class="type-subsection">Troubleshooting</h2>
      <p class="mt-2 type-body text-ink-secondary">If Zoom will not connect, confirm that you are using the intended Zoom account and check whether your Zoom administrator requires app approval. If a transcript is missing, confirm that Zoom has finished processing it and that it was recorded under the connected account. If you still need help, visit <router-link class="text-action-link hover:underline" to="/support">Helios Support</router-link>.</p>
    </section>
  </PublicPageShell>
</template>

<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
</script>
