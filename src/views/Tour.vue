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
  "Could your relief make it easier for both of you to treat “maybe” as a definite plan?",
  "I called it a test. What part did I play?",
  "You brought “test” back after he had set it aside, which might have put him in a position to refuse it again with you.",
  "He was saying no to a test. I was inviting him into one.",
  "I ask for a supervision question.",
  "How might my relief at his suggestion have shaped the way I invited him into a test, even after he’d said no to one?",
  "In four journal entries, I’d noticed an urge to intervene.",
  "Comparing them, I see a difference. I can feel the urge and wait.",
  "Here’s what I want to take to supervision.",
  "Whose need for a plan was I answering?",
  "Explore Daniel’s sample practice free at Helio dot works."
]
const player=ref(null)
const chapters=[[0,"Introduction"],[9.75,"Session preparation"],[19.74,"Transcript search"],[23.39,"Draft and review"],[43.56,"Therapy Focus"],[53.32,"Private reflection"],[61.76,"Challenging the AI"],[97.02,"Patterns over time"],[106.92,"Supervision"]]
let pending = null

function cancelJump() {
  pending = null
}

function syncChapter() {
  const video = player.value
  if (!video || pending === null || video.seeking || !video.readyState) return
  const delta = video.currentTime - pending
  if (delta < -0.1 || delta > 2) {
    if (video.seekable.length && video.seekable.end(video.seekable.length - 1) >= pending) {
      video.currentTime = pending
    }
  } else if (delta > 0.1 && !video.paused) {
    cancelJump()
  }
}

function jump(seconds) {
  const video = player.value
  pending = seconds
  // Keep the first seek in the media URL if metadata is still loading.
  if (!video.readyState) {
    video.src = '/daniel-reflective-practice.mp4#t=' + seconds
  } else {
    video.currentTime = seconds
  }
  video.play().catch(error => {
    if (error.name === 'AbortError' || player.value !== video) return
    cancelJump()
    video.focus()
  })
}
</script>
<template>
  <PublicPageShell title="A session in Helios" eyebrow="Two-minute tour" summary="See how a therapist checks a draft against Daniel’s words and challenges an AI reply. The replies come from a Helios test with this fictional case.">
    <section>
      <video ref="player" aria-label="Helios guided tour with Daniel Reed, narrated and captioned" class="w-full rounded-panel bg-slate-900" width="1280" height="720" style="aspect-ratio: 16 / 9; height: auto" controls playsinline preload="auto"
        @canplay="syncChapter" @playing="syncChapter" @timeupdate="syncChapter"
        @pointerdown="cancelJump" @keydown="cancelJump" @error="cancelJump" src="/daniel-reflective-practice.mp4" />
      <div class="mt-4 flex flex-wrap gap-2">
        <button v-for="[seconds,label] in chapters" :key="seconds" class="border border-border rounded-control py-2 px-3 text-action-link text-sm" @click="jump(seconds)">{{ label }}</button>
      </div>
      <details class="mt-5"><summary class="cursor-pointer">Read the walkthrough</summary>
        <ol class="mt-4 list-decimal pl-5 space-y-3">
          <li v-for="line in transcript" :key="line">{{ line }}</li>
        </ol>
      </details>
      <details class="mt-5">
        <summary class="cursor-pointer">Read the full AI exchange at 1:02</summary>
        <div class="mt-4 space-y-3">
          <p>The film uses excerpts from one Free plan test with fictional material. The scripted prompts were kept the same across tests, including the challenge in the second message. The full replies from this run appear below. Responses can vary.</p>
          <p><strong>Therapist</strong>　I felt relieved when Daniel suggested coffee. I almost missed his “maybe”. What might we both be doing here?</p>
          <p><strong>Helios AI</strong>　Could your relief make it easier for both of you to treat “maybe” as a definite plan?</p>
          <p><strong>Therapist</strong>　That just repeats my words. I said “test” after he’d told me he didn’t want lunch to become a test. What part did I play?</p>
          <p><strong>Helios AI</strong>　You brought “test” back after he had set it aside, which might have put him in a position to refuse it again with you. What might you have been ready to hear if he had?</p>
          <p><strong>Therapist</strong>　I disagree. The difference matters. He was saying no to a test. I was inviting him into one. What question could I take to supervision about my relief?</p>
          <p><strong>Helios AI</strong>　How might my relief at his suggestion have shaped the way I invited him into a test, even after he’d said no to one?</p>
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

