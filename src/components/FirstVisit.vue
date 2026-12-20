<template>
  <main class="welcome">
    <section aria-labelledby="welcome-title">
      <img src="/brand/helios-logo.png" alt="Helios" width="126">
      <h1 id="welcome-title">Welcome to Helios</h1>
      <p>Meet Daniel, a fictional client. Read his session notes, revisit his aims and try three questions in Ask Helios.</p>
      <button class="button-primary" :disabled="!!busy" @click="choose('sample')">{{ busy === 'sample' ? 'Preparing Daniel’s session…' : 'Explore a sample client →' }}</button>
      <small>No client details needed. The examples use none of your AI allowance.</small>
      <p v-if="failed" role="alert">We couldn’t open the example. Try again or skip to your workspace.</p>
      <button class="button-secondary" :disabled="!!busy" @click="choose('new')">Add my first client</button>
      <router-link v-if="!busy" to="/tour">Watch the two-minute tour</router-link>
      <button :disabled="!!busy" @click="choose('skip')">Skip to my workspace</button>
    </section>
  </main>
</template>
<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { exploreDaniel, onboarding } from '../lib/onboarding.js'
const emit = defineEmits(['done'])
const router = useRouter()
const busy = ref('')
const failed = ref(false)
async function choose(action) {
  if (busy.value) return
  busy.value = action
  failed.value = false
  try {
    if (action === 'sample') await exploreDaniel(router)
    else {
      await onboarding('finish')
      if (action === 'new') await router.push('/clients?start=new')
    }
    emit('done')
  } catch { failed.value = true }
  finally { busy.value = '' }
}
</script>
<style scoped>
.welcome {min-height:100dvh;display:grid;place-items:center;background:#e7ede8;padding:20px;color:#18333c}
section {width:min(100%,520px);padding:clamp(22px,5vw,46px);border:1px solid #bdccc3;border-radius:20px;background:#fffefa;text-align:center}
img {margin:0 auto 28px}
h1 {font:500 clamp(31px,5vw,42px)/1.12 var(--font-editorial, Georgia);letter-spacing:-.03em}
p {margin:16px 0 24px;line-height:1.55}
button,a {display:flex;align-items:center;justify-content:center;min-height:46px;width:100%;margin-top:8px}
a {color:#11605a;text-decoration:underline}
small {display:block;margin:10px 0 20px;line-height:1.5;color:#485f59}
button:last-child {color:#465e58;font-size:14px}
</style>
