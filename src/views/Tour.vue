<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
import {ref} from 'vue'
const transcript = [
  "Daniel said, “A coffee with someone from work. Twenty minutes, maybe.”",
  "I nearly missed that last word.",
  "Before Daniel arrives, I open his client workspace in Helios.",
  "We’ve met five times. Where did we leave things?",
  "In Therapy Focus, I can see what matters to Daniel.",
  "He wants to join in, even when he feels anxious.",
  "And there’s the small step he chose. Coffee with a colleague.",
  "I open our last session and go back to the transcript.",
  "Daniel says he sometimes leaves before anyone has a chance to respond.",
  "From the transcript, I can generate a draft session summary.",
  "I check it against his words and edit what needs changing.",
  "But there’s something else I want to think about.",
  "When Daniel suggested coffee, I felt relieved.",
  "At last, we had a plan.",
  "I open Reflect on my practice and write that down, privately.",
  "What was it about having a plan that mattered so much to me?",
  "In my journal, I find a moment from our first session.",
  "Daniel was taking his sandwich back to his desk. I was already working out how he could manage lunch.",
  "I select “Urge to intervene”. Four entries come up.",
  "I compare the first with the most recent.",
  "The urge is still there. This time, I noticed it before I acted.",
  "Then I spot a word I used. “Test.”",
  "A week earlier, Daniel had told me he didn’t want every lunch to become a test.",
  "Had we both slipped into trying to get it right?",
  "I can take that moment into supervision, with one question.",
  "Whose need for a plan was I answering?",
  "Explore Daniel’s sample practice at Helio dot works."
]
const player=ref(null)
const chapters=[[0,'Introduction'],[9.9,'Client workspace'],[19.45,'Therapy Focus'],[32.54,'Session summary'],[49.89,'Reflect on my practice'],[69.37,'Private journal'],[80.1,'Patterns over time'],[106.4,'Supervision']]
function jump(seconds) {
  player.value.currentTime=seconds
  player.value.play().catch(()=>player.value.focus())
}
</script>
<template>
  <PublicPageShell title="A session in Helios" eyebrow="Two-minute tour" summary="Follow a fictional case from preparation to supervision. Narration is captioned throughout.">
    <section>
      <video ref="player" aria-label="Helios guided tour with Daniel Reed, narrated and captioned" class="w-full rounded-panel bg-slate-900" controls playsinline preload="metadata" src="/daniel-reed-tour.mp4" />
      <div class="mt-4 flex flex-wrap gap-2">
        <button v-for="[seconds,label] in chapters" :key="seconds" class="border border-border rounded-control py-2 px-3 text-action-link text-sm" @click="jump(seconds)">{{ label }}</button>
      </div>
      <details class="mt-5"><summary class="cursor-pointer">Read the walkthrough</summary>
        <ol class="mt-4 list-decimal pl-5 space-y-3">
          <li v-for="line in transcript" :key="line">{{ line }}</li>
        </ol>
      </details>
    </section>
    <section><h2 class="type-subsection">Explore a fictional practice</h2>
      <p class="my-4">In an empty workspace, open Clients and select Add sample practice.</p>
      <RouterLink class="button-primary" to="/clients">Open Clients</RouterLink>
      <RouterLink class="ml-4 underline" to="/get-started">Create a workspace</RouterLink>
    </section>
  </PublicPageShell>
</template>
