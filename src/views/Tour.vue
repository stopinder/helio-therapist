<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
import {ref} from 'vue'
const transcript = [
  "Daniel said, “A coffee with someone from work. Twenty minutes, maybe.”",
  "I nearly missed that last word.",
  "Between appointments, I need to finish my notes and get ready for the next person.",
  "I open Daniel’s session. The transcript is already here.",
  "A search for “coffee” takes me straight to his words.",
  "I can generate a draft summary from the transcript, then check it alongside the conversation.",
  "Look at the word “agreed”. Did he agree to twenty minutes?",
  "I’d change that to “Daniel suggested twenty minutes, tentatively.”",
  "The summary lives in Daniel’s documents. I don’t need a separate filing system.",
  "Before we meet again, Therapy Focus brings his aims and our recent work together.",
  "I can pick up the thread without reading five sets of notes.",
  "But why did I feel so relieved to have a plan?",
  "That belongs in my private journal, outside Daniel’s clinical record.",
  "I choose what to share with the AI for one reply.",
  "It echoes my words. I push back.",
  "I’d called the coffee a test, after Daniel said he didn’t want one.",
  "The reply still misses something.",
  "I disagree. He was saying no to a test. I was inviting him into one.",
  "I ask for a question to take to supervision.",
  "This time, one question catches me.",
  "“What does your relief tell you about what you hoped for?”",
  "In four journal entries, I’d noticed an urge to intervene.",
  "Comparing them, I see a difference. I can feel the urge and wait.",
  "Here’s what I want to take to supervision.",
  "Whose need for a plan was I answering?",
  "Explore Daniel’s sample practice free at Helio dot works."
]
const player=ref(null)
const chapters=[[0,"Introduction"],[10.22,"Session preparation"],[20.45,"Transcript search"],[24.22,"Draft and review"],[44.87,"Therapy Focus"],[54.87,"Private reflection"],[63.55,"Challenging the AI"],[96.98,"Patterns over time"],[107.12,"Supervision"]]
function jump(seconds) {
  player.value.currentTime=seconds
  player.value.play().catch(()=>player.value.focus())
}
</script>
<template>
  <PublicPageShell title="A session in Helios" eyebrow="Two-minute tour" summary="See how a therapist checks a draft against Daniel’s words and challenges an AI reply. The case is fictional. The AI replies were captured in Helios.">
    <section>
      <video ref="player" aria-label="Helios guided tour with Daniel Reed, narrated and captioned" class="w-full rounded-panel bg-slate-900" controls playsinline preload="metadata" src="/daniel-session-review.mp4" />
      <div class="mt-4 flex flex-wrap gap-2">
        <button v-for="[seconds,label] in chapters" :key="seconds" class="border border-border rounded-control py-2 px-3 text-action-link text-sm" @click="jump(seconds)">{{ label }}</button>
      </div>
      <details class="mt-5"><summary class="cursor-pointer">Read the walkthrough</summary>
        <ol class="mt-4 list-decimal pl-5 space-y-3">
          <li v-for="line in transcript" :key="line">{{ line }}</li>
        </ol>
      </details>
      <details class="mt-5">
        <summary class="cursor-pointer">Read the full AI exchange at 1:04</summary>
        <div class="mt-4 space-y-3">
          <p>These are the original messages from a recorded demonstration with a fictional client. The therapist’s part was scripted for the tour. Replies can vary.</p>
          <p><strong>Therapist</strong>　I felt relieved when Daniel suggested coffee. I almost missed his “maybe”. What might we both be doing here?</p>
          <p><strong>Helios AI</strong>　You mention “relieved” and “missed”; Daniel says “maybe” and you notice “maybe”.</p>
          <p><strong>Therapist</strong>　That just repeats my words. I said “test” after he’d told me he didn’t want lunch to become a test. What part did I play?</p>
          <p><strong>Helios AI</strong>　You said “test” after Daniel said “test”; Daniel’s “test”, your “test”.</p>
          <p><strong>Therapist</strong>　I disagree. The difference matters. He was saying no to a test. I was inviting him into one. What question could I take to supervision about my relief?</p>
          <p><strong>Helios AI</strong>　Daniel: “didn’t want lunch to become a test”; you: “inviting him into one.” What does your relief tell you about what you hoped for?</p>
        </div>
      </details>
    </section>
    <section><h2 class="type-subsection">Explore a fictional practice</h2>
      <p class="my-4">In an empty workspace, open Clients and select Add sample practice.</p>
      <RouterLink class="button-primary" to="/clients">Open Clients</RouterLink>
      <RouterLink class="ml-4 underline" to="/get-started">Create a workspace</RouterLink>
    </section>
  </PublicPageShell>
</template>
