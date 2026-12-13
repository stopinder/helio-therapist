<script setup>
import { computed, ref } from 'vue'

const examples = [
  { title: 'Session note', text: 'The client described pausing before replying to a message from work. They noticed the urge to apologise and chose to wait until morning. We agreed to explore what made the pause possible.' },
  { title: 'Supervision', text: 'I felt relieved when the client said they waited. How might my own preference for firmer boundaries have shaped what I asked next?' },
  { title: 'Next session', text: 'Last time you mentioned waiting until morning. What was it like for you after we spoke about that?' }
]
const selected = ref(examples[0])
const feedback = computed(() => 'mailto:hello@helio.works?subject=' + encodeURIComponent('Practitioner feedback on Helios · ' + selected.value.title) +
  '&body=' + encodeURIComponent('Please keep feedback anonymous and leave out all client information.\n\nWhat would help in my practice?\n\nWhat would I change?\n\nPlease ask before quoting my feedback.'))
</script>

<template>
  <section id="worked-example" aria-labelledby="example-title">
    <div>
      <p class="type-eyebrow">Fictional example</p>
      <h2 id="example-title">One moment in a session</h2>
      <blockquote>“I nearly wrote back to say sorry. Then I put my phone down and waited until morning.”</blockquote>
    </div>
    <div>
      <div role="group" aria-label="Explore the example">
        <button v-for="example in examples" :key="example.title" type="button" :aria-pressed="selected.title === example.title" @click="selected = example">{{ example.title }}</button>
      </div>
      <p aria-live="polite">{{ selected.text }}</p>
      <small>Illustrative drafts for a therapist to review and edit.</small>
      <div class="feedback">
        <a :href="feedback">Give feedback by email</a>
        <router-link to="/pilot">Join the practitioner pilot</router-link>
      </div>
    </div>
  </section>
</template>

<style scoped>
#worked-example { margin-top:3rem; padding:clamp(1.25rem,4vw,3rem); background:#f3f6f1; color:#173d40; border-radius:1rem; display:grid; grid-template-columns: 2fr 3fr; gap:clamp(1.5rem,5vw,5rem); scroll-margin-top:6rem }
h2 { font: 600 1.65rem/1.2 var(--font-editorial); margin:.6rem 0 1rem }
blockquote { font:italic 1.25rem/1.55 var(--font-editorial) }
[role=group], .feedback { display:flex; flex-wrap:wrap; gap:.5rem }
button { padding:.6rem .85rem; border:1px solid #88a6a4; border-radius:2rem; font-size:.9rem }
button[aria-pressed=true] { background:#164e50; color:white }
[aria-live] { margin:1.2rem 0 .65rem; line-height:1.65; min-height:6.6em }
.feedback { margin-top:1rem; column-gap:1.3rem; font-size:.88rem }
.feedback a { text-decoration:underline; text-underline-offset:.2rem }
@media(max-width:800px){ #worked-example { grid-template-columns:1fr } }
</style>
