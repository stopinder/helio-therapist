<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
const subject = encodeURIComponent('Helios practitioner pilot')
const body = encodeURIComponent('I would like to take part.\nMy approach (optional) – \nI currently use (optional) – \nPreferred time for feedback – \nI am interested in: workflow review / AI response comparison / both – ')
</script>
<template>
  <PublicPageShell title="Try Helios with a fictional case" eyebrow="Independent practitioner pilot"
    summary="We’re inviting 15–25 counsellors and psychotherapists to spend 30 minutes exploring a case and telling us where Helios helps or gets in the way.">
    <section class="rounded-panel bg-brand-sage-soft p-6">
      <h2 class="type-subsection">What you’ll do</h2>
      <ol class="list-decimal pl-5 mt-3 space-y-2">
        <li>Open a sample client and prepare for their next appointment.</li>
        <li>Review a draft and flag anything that goes beyond the evidence.</li>
        <li>Write a private reflection and choose a question for supervision.</li>
        <li>Tell us what was unclear, what you would change and whether you would use it again.</li>
        <li>Optionally compare anonymised outputs from the same fictional case, scoring factual grounding, usefulness, restraint and alternative interpretations before seeing which platform generated each response.</li>
      </ol>
    </section>
    <section>
      <h2 class="type-subsection">How we will evaluate the experience</h2>
      <p class="mt-2">We record completion without help, time, errors, clarity and whether the workflow supports your therapeutic orientation. For AI outputs, independent reviewers score grounding, usefulness, restraint, relational insight and alternative interpretations before seeing the provider. Report anything that feels unsafe or misleading, even if the rest works well.</p>
      <p class="mt-2">We welcome therapists from different orientations, including clinicians with no previous AI experience. An optional comparative review takes another 15 minutes. We will report anonymised findings, sample size, completion rates, and limitations, including negative feedback. Recruitment is open; independent results are not yet available.</p>
    </section>
    <section><h2 class="type-subsection">Taking part is optional</h2>
      <p class="my-4">Use only the supplied fictional material. No client information, payment card or recording is needed. You can stop at any point. We’ll use your email to arrange the pilot and your feedback to improve Helios. We’ll ask separately before quoting you publicly.</p>
      <a class="button-primary" :href="'mailto:hello@helio.works?subject='+subject+'&amp;body='+body">Email to volunteer</a>
      <p class="mt-4">Or contact hello@helio.works with the subject “Helios practitioner pilot”.</p>
      <RouterLink class="underline" to="/privacy">Privacy notice</RouterLink>
    </section>
  </PublicPageShell>
</template>
