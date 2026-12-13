<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
import {ref} from 'vue'
import scenes from '../lib/tour.json'
const transcript = scenes.map(([,title,body])=>title+' '+body)
const player=ref(null)
const chapters=[[0,'Client workspace'],[10,'Transcript Inbox'],[30,'Session Capture'],[50,'Ask Helios'],[70,'Reflection and supervision'],[90,'Documents'],[110,'Sample practice']]
function jump(seconds) {
  player.value.currentTime=seconds+0.3
  player.value.play().catch(()=>player.value.focus())
}
</script>
<template>
  <PublicPageShell title="A session in Helios" eyebrow="Two-minute tour" summary="Follow a fictional case from preparation to supervision. All instructions appear on screen.">
    <section>
      <video ref="player" aria-label="Helios guided tour, silent with on-screen text" class="w-full rounded-panel bg-slate-900" controls playsinline preload="metadata" src="/helios-tour.mp4" />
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
