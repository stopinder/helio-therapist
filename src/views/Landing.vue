<template>
  <main class="landing-shell">
    <header ref="header" class="landing-header" :class="{ 'is-hidden': headerHidden && !menuOpen, 'is-raised': scrolled }"
      @focusin="headerHidden = false" @keydown.esc="menuOpen = false; menuButton?.focus()" @focusout="closeOnExit">
      <div class="landing-container header-inner">
        <router-link to="/" class="brand" aria-label="Helios home" @click="menuOpen = false">
          <img src="/brand/helios-logo.png" alt="Helios" class="brand-logo" />
        </router-link>

        <a class="tour-link" href="#tour" @click.prevent="playTour">See how Helios works</a>
        <button ref="menuButton" class="menu-button" :aria-expanded="menuOpen" aria-controls="landing-menu" @click="menuOpen = !menuOpen">Menu</button>
        <div id="landing-menu" :class="{ expanded: menuOpen }" @click="menuOpen = false">
        <nav class="header-nav" aria-label="Landing page sections">
          <router-link to="/security">Trust Centre</router-link>

        </nav>

        <nav class="account-nav" aria-label="Primary navigation">
          <a href="#pricing-cta" class="pricing-nav-link">Pricing</a>
          <router-link to="/sign-in" class="sign-in-link">Sign in</router-link>
          <router-link to="/get-started" class="header-cta action-standard">Start free →</router-link>
        </nav>
        </div>
      </div>
    </header>

    <section class="hero-section" aria-label="Welcome to Helios">
      <img :src="openingImage" alt="Sunlit workspace looking out over a distant horizon" class="hero-background" fetchpriority="high" />
      <div class="hero-overlay hero-overlay-side" aria-hidden="true" />
      <div class="hero-overlay hero-overlay-bottom" aria-hidden="true" />
      <div class="landing-container hero-layout">
        <div class="hero-copy">
          <p class="eyebrow eyebrow-light">Helios · Clinical workspace for therapists</p>
          <h1>Pick up where you left off.</h1>
          <p class="hero-lede">Turn transcripts into editable session notes, follow your client’s progress and reflect on your own part in the therapeutic relationship.</p>
          <div class="hero-actions">
            <router-link to="/get-started" class="button action-large button-light">Start free →</router-link>
            <button type="button" class="button action-large button-ghost" aria-controls="daniel-tour" @click="playTour"><span aria-hidden="true">▶</span> See how Helios works</button>
          </div>
          <a class="trial-link" href="#pricing-cta">Free for up to five active clients · No card required · Compare plans →</a>
        </div>
      </div>
    </section>

    <section class="practice-intro" aria-labelledby="practice-heading">
      <div class="landing-container practice-inner">
        <h2 id="practice-heading">Built by a psychotherapist <em>for fellow therapists.</em></h2>
        <p class="practice-credit">Robert Ormiston, MBACP · Psychotherapist and founder of Helios · Chrysalis Therapy Services</p>
      </div>
    </section>

    <section id="tour" aria-labelledby="tour-heading" class="landing-container tour-layout">
      <div>
        <p class="eyebrow">Two-minute tour · Fictional client</p>
        <h2 id="tour-heading">“Twenty minutes, maybe.”</h2>
        <p>Did Daniel agree to twenty minutes, or just suggest it? Watch his therapist search the transcript, check the draft note and challenge Helios’s AI response before supervision.</p>
        <button type="button" class="try action-large" @click="explore">Explore Daniel’s sample practice free →</button>
        <p>No account or client details needed for this preview.</p>
        <router-link to="/tour">Chapters and transcript →</router-link>
      </div>
      <button class="film-cover" type="button" @click="playTour" aria-label="Play Daniel Reed’s two-minute tour">
        <img :src="clientWorkspace" loading="lazy" alt="" />
        <span>▶　Watch Daniel’s story　·　2:00</span>
      </button>
    </section>

    <dialog ref="cinema" id="daniel-tour" aria-label="Daniel Reed demonstration" @close="tourVideo.pause()" @click.self="cinema.close()">
      <div class="film-body">
        <div class="bar"><span>Helios　/　Daniel Reed · Fictional client</span><button type="button" autofocus @click="cinema.close()">Close ✕</button></div>
        <video ref="tourVideo" aria-label="Daniel Reed, narrated and captioned tour" controls playsinline preload="none" src="/daniel-reflective-practice.mp4"></video>
        <div class="bar"><button class="try action-large" @click="explore">Explore Daniel’s sample practice free →</button><router-link to="/tour">Transcript</router-link></div>
      </div>
    </dialog>
    <dialog ref="sample" aria-labelledby="sample-title" class="sample" @click.self="sample.close()">
      <div class="sample-body">
        <div class="bar"><span>Fictional practice · Preview</span><button autofocus @click="sample.close()">Close ✕</button></div>
        <h2 id="sample-title">Daniel Reed</h2>
        <div class="choices" role="group" aria-label="Explore the session">
          <button v-for="(step,i) in steps" :key="step.title" :aria-pressed="selected===i" @click="selected=i">{{step.title}}</button>
        </div>
        <article aria-live="polite">
          <h3>{{steps[selected].heading}}</h3>
          <p>{{steps[selected].body}}</p>
          <button v-if="selected < steps.length-1" @click="selected++">Next · {{ steps[selected+1].title }} →</button>
        </article>
        <router-link to="/get-started" class="try action-large">Start free →</router-link>
        <p>To try the full workspace, create a free account and choose the sample practice in Clients.</p>
      </div>
    </dialog>

    <section id="workspace" class="workspace-section">
      <div class="landing-container workspace-proof">
        <div class="workspace-intro">
          <p class="eyebrow">The clinical workspace</p>
          <h2>Everything you need for your next session.</h2>
          <div id="capture" class="clinical-thread" aria-label="Clinical workflow stages">
            <article v-for="stage in clinicalStages" :key="stage.number">
              <span class="stage-number">{{ stage.number }}</span>
              <div>
                <h3>{{ stage.title }}</h3>
                <p>{{ stage.body }}</p>
              </div>
            </article>
          </div>
        </div>
        <div class="workspace-screen">
          <img
            :src="clientWorkspace"
            alt="Helios Client Workspace for a fictional sample client showing Therapy Focus, Session Capture, Transcript and Summary"
            class="workspace-screenshot"
          />
        </div>
      </div>
    </section>

    <section id="reflect" class="landing-container detail-note">
      <h2>From the session to supervision</h2>
      <p id="ask-helios">Ask Helios to look back across sessions. Keep your own reflections in a private journal and choose a question to take to supervision.</p>
      <button id="worked-example" class="try action-large" @click="explore">Try Daniel’s example →</button>
    </section>
    <section id="tools" class="tools-section">
      <div class="landing-container">
        <div class="split-heading tools-heading">
          <div>
            <p class="eyebrow">Practice tools</p>
            <h2>The rest of your working day.</h2>
          </div>
          <p>Check your diary before a session, prepare a letter afterwards or review payments at the end of the week.</p>
        </div>

        <div class="tool-clusters">
          <article v-for="cluster in toolClusters" :key="cluster.label" :class="['tool-cluster', cluster.tone]">
            <p class="eyebrow">{{ cluster.label }}</p>
            <h3>{{ cluster.title }}</h3>
            <div v-for="item in cluster.items" :key="item.title" class="cluster-item">
              <h4>{{ item.title }}</h4>
              <p>{{ item.body }}</p>
            </div>
          </article>
        </div>


      </div>
    </section>

    <section id="pricing" class="trust-section">
      <div class="landing-container">
        <div class="split-heading trust-heading">
          <div>
            <p class="eyebrow eyebrow-light">Therapist-controlled by design</p>
            <h2>You decide what enters the record.</h2>
          </div>
          <div><p><router-link to="/security" style="text-decoration:underline">Visit the Trust Centre →</router-link></p><p><router-link to="/pilot" style="text-decoration:underline">Help evaluate Helios with a fictional case →</router-link></p></div>
        </div>

        <div class="trust-list">
          <article v-for="item in trustPrinciples" :key="item.title">
            <h3>{{ item.title }}</h3>
            <p>{{ item.body }}</p>
          </article>
        </div>

        <div id="pricing-cta" class="pricing-cta">
          <h2>Pricing</h2>
          <p>Start with Free if you have up to five active clients. Choose the Professional trial to explore the full workspace before deciding whether to subscribe.</p>
          <div class="plans">
            <article class="free-plan">
              <h3>Free forever</h3>
              <strong>£0</strong>
              <p>Keep up to five active clients with no payment card required. Unlimited standard session summaries, subject to fair use.</p>
              <p>Each month includes 20 advanced AI actions and up to 60 minutes of dictation.</p>
              <p>Explore the sample practice free. Across-session reviews and AI refinements count towards the 20 actions.</p>
              <router-link to="/get-started" class="button action-large button-light">Start Free — no card required →</router-link>
            </article>
            <article>
              <h3>Professional trial</h3>
              <strong>14 days free</strong>
              <p>Unlimited active clients, unlimited standard summaries, 60 advanced AI actions across the trial and Professional dictation limits.</p>
              <p>No card or automatic charge. Your records stay available when you return to Free.</p>
              <router-link to="/get-started?redirect=%2Fsettings%23subscription" class="button action-large button-ghost">Try Professional for 14 days →</router-link>
            </article>
            <article>
              <h3>Professional</h3>
              <strong>£29/month</strong>
              <p>Or £290/year paid upfront. Save £58 a year.</p>
              <p>Unlimited active clients, extended AI access and up to 1,000 minutes of dictation each month.</p>
              <router-link to="/settings#subscription" class="button action-large button-ghost">See Professional subscription options →</router-link>
            </article>
          </div>
          <p class="start-note">Already on Free? <router-link to="/settings#subscription">Open Settings → Subscription</router-link> and select <b>Start my 14-day trial</b>. One trial per verified Free account with no previous subscription. Dictation is available across plans subject to fair use.</p>
        </div>
      </div>
    </section>

    <footer class="landing-footer">
      <div class="landing-container footer-inner">
        <div>
          <router-link to="/" class="footer-brand" aria-label="Helios home">
            <img src="/brand/helios-logo.png" alt="Helios" class="footer-brand-logo" />
          </router-link>
          <p>Clinical workspace software for therapists.</p>
        </div>
        <nav aria-label="Legal, data and support">
          <router-link to="/security">Trust Centre</router-link>
          <router-link to="/help/stripe">Stripe connection guide</router-link>
          <router-link to="/pilot">Practitioner pilot</router-link>
          <router-link to="/privacy">Privacy</router-link>
          <router-link to="/ai-data">AI &amp; data</router-link>
          <router-link to="/cookies">Cookies</router-link>
          <router-link to="/terms">Terms</router-link>
          <router-link to="/support">Support</router-link>
        </nav>
      </div>
      <div class="landing-container footer-bottom">
        <span>Helios is operated by Chrysalis Therapy Services.</span>
        <span>© {{ new Date().getFullYear() }} Helios</span>
      </div>
    </footer>
  </main>
</template>

<script setup>

import { onMounted, onBeforeUnmount, ref } from 'vue'

const menuOpen = ref(false)
const menuButton = ref(null)
const tourVideo = ref(null)

const header = ref(null)
const scrolled = ref(false)
const headerHidden = ref(false)
let lastY = 0

function followScroll() {
  // Ignore elastic overscroll and tiny trackpad movements.
  const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight))
  scrolled.value = y > 0
  if (y <= header.value.offsetHeight || menuOpen.value || header.value.querySelector(':focus-visible')) {
    headerHidden.value = false
  } else if (y < lastY - 2) {
    headerHidden.value = false
  } else if (y > lastY + 10) {
    headerHidden.value = true
  } else return
  lastY = y
}

function closeOutsideMenu(event) {
  if (!header.value.contains(event.target)) menuOpen.value = false
}

onMounted(() => {
  lastY = window.scrollY
  followScroll()
  window.addEventListener('scroll', followScroll, { passive: true })
  document.addEventListener('pointerdown', closeOutsideMenu)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', followScroll)
  document.removeEventListener('pointerdown', closeOutsideMenu)
})

function closeOnExit(event) {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) menuOpen.value = false
}

const cinema = ref(null)
const sample = ref(null)
const selected = ref(0)
const steps = [
  { title: 'Therapy Focus', heading: 'Joining in at work', body: 'Daniel wants to spend time with his colleagues without waiting for his anxiety to disappear. Last week he said he didn’t want every lunch to become a test.' },
  { title: 'Transcript', heading: 'Session five · An exchange', body: 'Therapist — “What would be small enough to test without making this an ordeal?”\n\nDaniel — “A coffee with someone from work. Twenty minutes, maybe.”' },
  { title: 'Session note', heading: 'Draft for review', body: 'Daniel described expecting rejection and sometimes leaving before anyone could respond. He suggested meeting a colleague for coffee and tentatively proposed twenty minutes.' },
  { title: 'Private journal', heading: 'What happened in me?', body: 'When he suggested coffee with someone from work I felt relieved we had something concrete. I almost missed the “maybe” after twenty minutes.' },
  { title: 'Supervision', heading: 'Whose need for a plan was I answering?', body: 'Daniel chose coffee. I supplied the word “test”. How might we both have slipped into trying to get it right?' }
]
function explore() {
  if (cinema.value.open) cinema.value.close()
  selected.value = 0
  sample.value.showModal()
}
function playTour() {
  menuOpen.value = false
  cinema.value.showModal()
  const video = tourVideo.value
  video.play().catch(() => video.focus({preventScroll:true}))
}
import { captureLandingPageView } from '../lib/landingAnalytics.js'
import openingImage from '../assets/helios-opening-light.webp'
import clientWorkspace from '../assets/client-workspace-final/index.js'

onMounted(captureLandingPageView)

const clinicalStages = [
  { number: '01', title: 'Before the session', body: 'Review your client’s aims, recent sessions and agreed follow-ups in Therapy Focus.' },
  { number: '02', title: 'After the session', body: 'Generate, edit and approve your session notes.' },
  { number: '03', title: 'Across sessions', body: 'Spot recurring themes, changes and questions to explore next.' },
]

const toolClusters = [
  {
    label: 'Practice',
    title: 'Keep the day organised.',
    tone: 'practice',
    items: [
      { title: 'Calendar', body: 'See the clinical day alongside Google Calendar.' },
      { title: 'Documents', body: 'Draft letters on your practice letterhead and save layouts as reusable templates.' },
    ],
  },
  {
    label: 'Capture',
    title: 'Get material in without fuss.',
    tone: 'capture',
    items: [
      { title: 'Dictation', body: 'Speak your own text into supported fields, then review it.' },
      { title: 'Zoom', body: 'Bring available transcript text into the workflow.' },
    ],
  },
  {
    label: 'Connect',
    title: 'Carry only what matters forward.',
    tone: 'connect',
    items: [
      { title: 'Supervision', body: 'Select the reflective material you deliberately want to take forward.' },
      { title: 'Integrations', body: 'Keep existing tools connected without making them the centre of practice.' },
    ],
  },
]

const trustPrinciples = [
  { title: 'Nothing silently becomes a Clinical Record.', body: 'AI-assisted drafts remain reviewable and editable until you take the deliberate record action.' },
  { title: 'Research stays separate from client context.', body: 'Published-evidence questions use a distinct Research mode rather than quietly carrying private clinical records into the request.' },
  { title: 'Reflection stays therapist-owned.', body: 'Private reflective material is not automatically copied into client summaries or formal records.' },
]
</script>

<style scoped>
.landing-shell {
  --landing-ink: #18333c;
  --landing-deep: #17323b;
  --landing-deep-2: #213f46;
  --landing-cream: #f6f2e8;
  --landing-paper: #f3f1eb;
  --landing-sage: #d7dfd7;
  --landing-warm: #e7e0d5;
  --landing-copper: #a47756;
  --landing-muted: #5f6d67;
  --landing-muted-2: #77817c;
  overflow-x: clip;
  --header-height: 82px;
  background: var(--landing-paper);
  color: var(--landing-ink);
  font-family: var(--font-ui);
}

.landing-container {
  width: min(1248px, calc(100% - 64px));
  margin: 0 auto;
}

.landing-header {
  position: sticky;
  top: 0;
  z-index: 30;
  height: var(--header-height);
  background: var(--landing-cream);
  border-bottom: 1px solid transparent;
  transition: transform 180ms ease-out, border-color 180ms ease;
}
.landing-header.is-raised { border-bottom-color: #18333c22 }
.landing-header.is-hidden { transform: translateY(-100%) }
.landing-header:focus-within:not(.is-hidden) { transform: none }
.landing-shell :is(section[id], #pricing-cta) {
  scroll-margin-top: calc(var(--header-height) + 12px);
}
@media (prefers-reduced-motion: reduce) {
  .landing-header { transition: none }
}

.header-inner {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.brand,
.footer-brand {
  display: inline-flex;
  align-items: center;
  flex: none;
}

.brand-logo {
  display: block;
  width: auto;
  height: 36px;
}

.footer-brand-logo {
  display: block;
  width: auto;
  height: 34px;
}

.header-nav,
.account-nav {
  display: flex;
  align-items: center;
}

.header-nav {
  gap: 28px;
  margin-left: auto;
}

.menu-button {display:none}
#landing-menu {display:flex; align-items:center; gap:24px}
.header-inner {white-space:nowrap; position:relative}
.tour-link {margin-left:auto}
.tour-link,
.header-nav a,
.pricing-nav-link,
.sign-in-link {
  color: var(--landing-muted);
  font-size: 12px;
  font-weight: 600;
}

.account-nav {
  gap: 18px;
  margin-left: 12px;
}

.header-cta {
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--landing-ink);
  color: var(--landing-cream);
  font-size: 12px;
  font-weight: 600;
}

.hero-section {
  position: relative;
  min-height: min(720px, 82vh);
  display: flex;
  align-items: flex-start;
  overflow: hidden;
  background: #efe8dc;
  color: var(--landing-cream);
}

.hero-background,
.hero-overlay {
  position: absolute;
  inset: 0;
}

.hero-background {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(1.04) saturate(.84) contrast(.98);
}

.hero-overlay {
  pointer-events: none;
}

.hero-overlay-side {
  background: linear-gradient(90deg, rgba(18,45,54,.82) 0%, rgba(18,45,54,.56) 39%, rgba(18,45,54,.14) 68%, transparent 87%);
}

.hero-overlay-bottom {
  background: linear-gradient(0deg, rgba(20,48,56,.3), transparent 54%);
}

.hero-layout {
  position: relative;
  z-index: 2;
  width: min(1248px, calc(100% - 64px));
  padding-top: 92px;
  padding-bottom: 84px;
}

.hero-copy {
  max-width: 760px;
}

.hero-copy h1,
.workspace-intro h2,
.ask-copy h2,
.reflect-copy h2,
.capture-copy h2,
.trust-heading h2 {
  font-family: var(--font-editorial);
  font-weight: 500;
  letter-spacing: -.04em;
}

.hero-copy h1 {
  text-wrap: balance;
  max-width: 13ch;
  margin: 20px 0 0;
  font-size: clamp(54px, 5.7vw, 82px);
  line-height: 1.01;
}

.hero-lede {
  max-width: 650px;
  margin-top: 24px;
  color: rgba(248,244,234,.96);
  font-size: 18px;
  line-height: 1.65;
}

.eyebrow,
.mini-label {
  font-weight: 600;
  text-transform: uppercase;
  color: var(--landing-copper);
}

.eyebrow {
  font-size: 11px;
  line-height: 1.1;
  letter-spacing: .16em;
}

.eyebrow-light {
  color: #e7b877;
}

.mini-label {
  font-size: 9px;
  letter-spacing: .1em;
}

.hero-actions {
  display: flex;
  gap: 10px;
  margin-top: 28px;
}

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 12px 17px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.button-light {
  background: var(--landing-cream);
  color: var(--landing-ink);
}

.button-ghost {
  border: 1px solid rgba(246,242,232,.62);
  background: rgba(18,45,54,.14);
  color: var(--landing-cream);
}

.pill,
.ask-tabs span {
  display: inline-flex;
  align-items: center;
  min-height: 25px;
  padding: 6px 10px;
  border-radius: 999px;
  background: #e9ede8;
  color: var(--landing-muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.1;
}

.pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hairline {
  width: 100%;
  height: 1px;
  background: #bcc6bf;
}

.workspace-section {
  padding: 58px 0 68px;
  background: #e7e9e3;
}

.workspace-proof {
  display: grid;
  grid-template-columns: minmax(320px, 2fr) minmax(0, 3fr);
  gap: clamp(32px, 5vw, 72px);
  align-items: center;
}

.workspace-intro h2 {
  margin-top: 12px;
  font-size: clamp(34px, 3.2vw, 46px);
  line-height: 1.06;
  text-wrap: balance;
}

@media (max-width: 900px) {
  .workspace-proof {
    grid-template-columns: 1fr;
    max-width: 680px;
    gap: 24px;
  }
}

.workspace-screen {
  position: relative;
  overflow: hidden;
  padding: 10px;
  border: 1.3px solid #aab7ad;
  border-radius: 18px;
  background: #cfd8d0;
  box-shadow: 0 20px 46px rgba(32,51,44,.08);
}

.workspace-screenshot {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid #b7c3ba;
  border-radius: 10px;
  background: #f4f3ee;
}

.clinical-thread {
  margin-top: 22px;
}

.clinical-thread article {
  display: grid;
  grid-template-columns: 24px 1fr;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid #b4beb6;
}

.workspace-intro .clinical-thread p {
  font-size: 15px;
  line-height: 1.5;
}

.stage-number {
  color: var(--landing-copper);
  font-family: var(--font-editorial);
  font-size: 15px;
}

.clinical-thread h3,
.ask-mode-list h3,
.capture-steps h3 {
  margin-top: 0;
  font-family: var(--font-editorial);
  font-size: 21px;
  font-weight: 500;
  line-height: 1.15;
}

.clinical-thread p,
.ask-mode-list p,
.capture-steps p {
  margin-top: 5px;
  color: var(--landing-muted);
  font-size: 11px;
  line-height: 1.55;
}

.ask-section {
  padding: 68px 0 72px;
  background: var(--landing-deep);
  color: var(--landing-cream);
}

.ask-layout {
  display: grid;
  grid-template-columns: minmax(0, 470px) minmax(0, 710px);
  gap: 56px;
  align-items: center;
}

.ask-copy h2 {
  max-width: 510px;
  margin-top: 14px;
  font-size: clamp(48px, 4.1vw, 58px);
  line-height: 1.03;
}

.ask-lede {
  max-width: 500px;
  margin-top: 16px;
  color: #c5ceca;
  font-size: 14px;
  line-height: 1.65;
}

.ask-mode-list {
  margin-top: 14px;
  border-top: 1px solid #516b67;
}

.ask-mode-list article {
  display: grid;
  grid-template-columns: 34px 1fr;
  gap: 16px;
  padding: 14px 0;
}

.ask-mode-list h3 {
  margin-top: 0;
  color: var(--landing-cream);
  font-size: 23px;
}

.ask-mode-list p {
  margin-top: 5px;
  color: #b6c2be;
  font-size: 11px;
}

.boundary-copy {
  max-width: 500px;
  margin-top: 8px;
  color: #93a6a0;
  font-size: 10px;
  line-height: 1.6;
}

.ask-panel {
  padding: 15px;
  border: 1.5px solid #617a74;
  border-radius: 20px;
  background: #e8ece7;
  color: var(--landing-ink);
  box-shadow: 0 20px 48px rgba(7, 30, 37, .18);
}

.ask-panel-top {
  min-height: 22px;
}

.ask-tabs {
  display: flex;
  gap: 5px;
  margin-top: 9px;
  padding: 6px;
  border-radius: 11px;
  background: #e3e7e2;
}

.ask-tabs span {
  border-radius: 8px;
  background: transparent;
}

.ask-tabs .active {
  border: 1px solid #ccd4cd;
  background: #fcfbf7;
  color: var(--landing-ink);
}

.ask-query,
.ask-answer {
  border-radius: 14px;
}

.ask-query {
  max-width: 560px;
  margin-top: 10px;
  padding: 11px 13px;
  background: #dce5de;
}

.ask-query p {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.45;
}

.ask-answer {
  margin-top: 10px;
  padding: 15px 16px 14px;
  border: 1.1px solid #b9c5bc;
  background: #f5f4ef;
}

.ask-answer h3 {
  margin-top: 10px;
  font-family: var(--font-editorial);
  font-size: 19px;
  font-weight: 500;
  line-height: 1.15;
}

.ask-answer > p {
  max-width: 610px;
  margin-top: 5px;
  color: var(--landing-muted);
  font-size: 11.5px;
  line-height: 1.55;
}

.ask-answer .pill-row {
  margin-top: 12px;
}

.reflect-section {
  padding: 58px 0 64px;
  background: #d5ddd5;
}

.reflect-layout {
  display: grid;
  grid-template-columns: minmax(0, .84fr) minmax(620px, 1.16fr);
  gap: 52px;
  align-items: start;
}

.reflect-copy {
  padding-top: 4px;
}

.reflect-copy h2 {
  max-width: 500px;
  margin-top: 14px;
  font-size: clamp(46px, 4vw, 58px);
  line-height: 1.02;
}

.reflect-lede,
.reflect-boundary {
  max-width: 500px;
  color: var(--landing-muted);
  line-height: 1.7;
}

.reflect-lede {
  margin-top: 18px;
  font-size: 14px;
}

.reflect-boundary {
  margin-top: 12px;
  font-size: 12px;
}

.reflect-feature-list {
  display: grid;
  gap: 0;
  margin-top: 24px;
  border-top: 1px solid #aebbb0;
}

.reflect-feature-list article {
  padding: 14px 0;
  border-bottom: 1px solid #aebbb0;
}

.reflect-feature-list h3 {
  font-family: var(--font-editorial);
  font-size: 19px;
  font-weight: 500;
  line-height: 1.15;
}

.reflect-feature-list p {
  max-width: 470px;
  margin-top: 5px;
  color: #56665e;
  font-size: 11px;
  line-height: 1.55;
}

.reflect-workspace {
  padding: 18px;
  border: 1.4px solid #9cac9f;
  border-radius: 20px;
  background: #ece9e1;
  box-shadow: 0 18px 40px rgba(34,54,47,.07);
}

.latest-reflection,
.practice-map-card,
.stance-summary-card,
.learning-edge-card {
  border: 1px solid #bdc7bf;
  border-radius: 15px;
}

.latest-reflection {
  padding: 18px 20px;
  background: #f5f2ea;
}

.reflect-workspace-label,
.learning-edge-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.reflect-meta,
.learning-edge-head > span:last-child {
  color: #728078;
  font-size: 9px;
}

.latest-reflection h3 {
  margin-top: 12px;
  font-family: var(--font-editorial);
  font-size: 24px;
  font-weight: 500;
  line-height: 1.1;
}

.latest-reflection blockquote {
  margin: 14px 0 0;
  padding-left: 14px;
  border-left: 2px solid #b48562;
  color: #42564e;
  font-family: var(--font-editorial);
  font-size: 15px;
  line-height: 1.55;
}

.reflect-workspace-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 12px;
}

.practice-map-card,
.stance-summary-card {
  min-height: 220px;
  padding: 17px;
}

.practice-map-card {
  background: #dfe7df;
}

.stance-summary-card {
  background: #e7e2d8;
}

.practice-map-card h3,
.stance-summary-card h3,
.learning-edge-card h3 {
  margin-top: 10px;
  font-family: var(--font-editorial);
  font-weight: 500;
  line-height: 1.12;
}

.practice-map-card h3,
.stance-summary-card h3 {
  font-size: 20px;
}

.practice-map-card > p,
.stance-summary-card > p {
  margin-top: 10px;
  color: #5e6c66;
  font-size: 10px;
  line-height: 1.55;
}

.theme-chips,
.stance-indicators {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}

.theme-chips span,
.stance-indicators span {
  display: inline-flex;
  align-items: center;
  min-height: 25px;
  padding: 6px 9px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 600;
}

.theme-chips span {
  border: 1px solid #b3c0b6;
  background: #eef2ed;
  color: #526259;
}

.stance-indicators span {
  border: 1px solid #c6b9a8;
  background: #f2ece4;
  color: #655b50;
}

.stance-boundary {
  color: #766f66 !important;
  font-style: italic;
}

.learning-edge-card {
  margin-top: 12px;
  padding: 18px 20px;
  border-color: #879a8c;
  background: #becbbf;
}

.learning-edge-card h3 {
  max-width: 590px;
  font-size: 24px;
}

.learning-edge-question {
  margin-top: 14px;
  padding: 14px 15px;
  border: 1px solid #a0b0a3;
  border-radius: 12px;
  background: rgba(244,247,242,.58);
}

.learning-edge-question > span {
  color: #6a786f;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .06em;
  text-transform: uppercase;
}

.learning-edge-question p {
  margin-top: 7px;
  color: #314a40;
  font-family: var(--font-editorial);
  font-size: 16px;
  line-height: 1.45;
}

.learning-edge-note {
  margin-top: 11px;
  color: #4f6258;
  font-size: 10px;
  line-height: 1.55;
}

.capture-section {
  padding: 58px 0 64px;
  background: #e6dfd4;
}

.capture-layout {
  display: grid;
  grid-template-columns: minmax(0, .78fr) minmax(650px, 1.22fr);
  gap: 52px;
  align-items: start;
}

.capture-copy {
  padding-top: 4px;
}

.capture-copy h2 {
  max-width: 500px;
  margin-top: 14px;
  font-size: clamp(46px, 4vw, 58px);
  line-height: 1.02;
}

.capture-lede {
  max-width: 500px;
  margin-top: 18px;
  color: var(--landing-muted);
  font-size: 14px;
  line-height: 1.7;
}

.capture-steps {
  display: grid;
  gap: 0;
  margin-top: 24px;
  border-top: 1px solid #b7aa9b;
}

.capture-steps article {
  display: grid;
  grid-template-columns: 34px 1fr;
  gap: 14px;
  padding: 14px 0;
  border-bottom: 1px solid #b7aa9b;
}

.capture-steps h3 {
  margin-top: 0;
  font-size: 19px;
}

.capture-steps p {
  margin-top: 5px;
  color: #655f57;
  font-size: 11px;
  line-height: 1.55;
}

.capture-boundary {
  max-width: 500px;
  margin-top: 18px;
  color: #6f685f;
  font-size: 11px;
  line-height: 1.6;
}

.session-workspace {
  padding: 18px;
  border: 1.4px solid #a89a8a;
  border-radius: 20px;
  background: #eee9e1;
  box-shadow: 0 18px 40px rgba(57,47,38,.07);
}

.session-workspace-top,
.session-capture-head,
.transcript-row-main,
.capture-record-boundary {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}

.session-workspace-top,
.session-capture-head {
  align-items: flex-start;
}

.session-workspace-top h3,
.session-capture-head h3 {
  max-width: 480px;
  margin-top: 8px;
  font-family: var(--font-editorial);
  font-weight: 500;
  line-height: 1.1;
}

.session-workspace-top h3 {
  font-size: 23px;
}

.session-capture-head h3 {
  font-size: 22px;
}

.transcript-queue {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}

.transcript-queue article {
  padding: 13px 14px;
  border: 1px solid #c7bcaf;
  border-radius: 12px;
  background: #f6f2ea;
}

.transcript-queue article.active {
  border-color: #9eac9f;
  background: #e5ebe4;
}

.transcript-queue article.fallback {
  border-style: dashed;
  background: #f0ece4;
}

.transcript-row-main {
  align-items: flex-start;
}

.transcript-row-main h4 {
  font-family: var(--font-editorial);
  font-size: 16px;
  font-weight: 500;
  line-height: 1.15;
}

.transcript-row-main p {
  margin-top: 5px;
  color: #7b746c;
  font-size: 9px;
  line-height: 1.4;
}

.pill.assigned {
  border: 1px solid #a9b6ab;
  background: #d9e3da;
  color: #4d6156;
}

.transcript-row-actions {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #c5d0c6;
  color: #53655b;
  font-size: 9px;
  font-weight: 600;
}

.transcript-fallback {
  display: grid;
  gap: 4px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #cbbfaf;
  color: #70675d;
  font-size: 9px;
  line-height: 1.45;
}

.transcript-fallback strong {
  color: #9a7358;
  text-transform: uppercase;
  letter-spacing: .08em;
}

.session-capture-card {
  margin-top: 12px;
  padding: 17px;
  border: 1px solid #a8b5aa;
  border-radius: 15px;
  background: #d8e1d9;
}

.capture-status {
  display: inline-flex;
  align-items: center;
  min-height: 25px;
  padding: 6px 9px;
  border: 1px solid #9dad9f;
  border-radius: 999px;
  background: #ecf1eb;
  color: #53655b;
  font-size: 9px;
  font-weight: 700;
}

.capture-choice-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 14px;
}

.capture-choice-grid > div {
  min-height: 92px;
  padding: 13px;
  border: 1px solid #b6c2b8;
  border-radius: 11px;
  background: #eef2ed;
}

.capture-choice-label {
  display: block;
  color: #748078;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.capture-choice-grid strong {
  display: block;
  margin-top: 7px;
  font-family: var(--font-editorial);
  font-size: 17px;
  font-weight: 500;
}

.capture-choice-grid > div > span:last-child {
  display: block;
  margin-top: 4px;
  color: #69766f;
  font-size: 9px;
  line-height: 1.45;
}

.capture-draft-preview {
  margin-top: 10px;
  padding: 13px 14px;
  border: 1px solid #b3beb5;
  border-radius: 11px;
  background: #edf0ea;
}

.capture-draft-preview p {
  margin-top: 7px;
  color: #465a50;
  font-family: var(--font-editorial);
  font-size: 14px;
  line-height: 1.48;
}

.capture-record-boundary {
  align-items: center;
  margin-top: 11px;
  padding-top: 11px;
  border-top: 1px solid #aab7ac;
  color: #55675d;
  font-size: 9px;
}

.capture-record-boundary strong {
  max-width: 330px;
  color: #324b3f;
  text-align: right;
}

.tools-section {
  padding: 60px 0 68px;
  background: #c4cec6;
}

.tools-heading h2 {
  max-width: 700px;
  font-size: clamp(46px, 3.9vw, 54px);
}

.tools-heading > p {
  color: #52625a;
  font-size: 13px;
}

.tool-clusters {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-top: 30px;
}

.tool-cluster {
  min-height: 280px;
  padding: 24px;
  border-radius: 18px;
}

.tool-cluster.practice {
  border: 1.25px solid #87998b;
  background: #b8c4ba;
}

.tool-cluster.capture {
  border: 1.25px solid #93a297;
  background: #c6d0c8;
}

.tool-cluster.connect {
  border: 1.25px solid #7f9284;
  background: #afbdb2;
}

.tool-cluster > h3 {
  margin-top: 14px;
  font-family: var(--font-editorial);
  font-size: 27px;
  font-weight: 500;
  line-height: 1.08;
}

.cluster-item {
  margin-top: 20px;
}

.cluster-item h4 {
  font-family: var(--font-editorial);
  font-size: 19px;
  font-weight: 500;
  line-height: 1.1;
}

.cluster-item p {
  margin-top: 6px;
  color: #52625a;
  font-size: 11px;
  line-height: 1.5;
}

.tools-note {
  display: grid;
  grid-template-columns: 470px 520px;
  gap: 24px;
  margin-top: 24px;
}

.tools-note strong {
  font-family: var(--font-editorial);
  font-size: 22px;
  font-weight: 500;
  line-height: 1.2;
}

.tools-note p {
  color: #53635b;
  font-size: 11px;
  line-height: 1.55;
}

.trust-section {
  padding: 64px 0 74px;
  background: var(--landing-deep-2);
  color: var(--landing-cream);
}

.trust-heading h2 {
  max-width: 660px;
  font-size: clamp(46px, 3.9vw, 54px);
}

.trust-heading > p {
  color: #bbc7c2;
  font-size: 13px;
}

.trust-list {
  margin-top: 28px;
  border-top: 1px solid rgba(88,112,108,.9);
}

.trust-list article {
  display: grid;
  grid-template-columns: minmax(0, 470px) minmax(0, 560px);
  gap: 54px;
  justify-content: space-between;
  padding: 18px 0;
  border-bottom: 1px solid rgba(88,112,108,.9);
}

.trust-list h3 {
  font-family: var(--font-editorial);
  font-size: 21px;
  font-weight: 500;
  line-height: 1.2;
}

.trust-list p {
  color: #b5c2bd;
  font-size: 11px;
  line-height: 1.6;
  text-align: right;
}

.feature-links {display:flex;justify-content:center;flex-wrap:wrap;gap:12px 30px;padding-bottom:24px;font-size:14px;font-weight:600}
#worked-example {scroll-margin-top: 100px}
.trial-link {
  display: inline-block;
  margin-top: 18px;
  color: var(--landing-cream);
  font-size: 14px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.practice-intro {
  background: #e6ece9;
  color: var(--landing-ink);
  text-align: center;
}
.practice-inner {
  padding-block: clamp(32px, 3.6vw, 52px);
  text-wrap: balance;
}
.practice-inner h2 {
  font: 400 clamp(25px, 3.2vw, 42px)/1.18 var(--font-editorial);
  letter-spacing: -.02em;
  margin: 0;
}
.practice-inner em {
  color: #38635f;
  font-style: italic;
}
.practice-credit {
  margin: 14px auto 0;
  color: #40575a;
  font-size: 15px;
  line-height: 1.6;
}
.practice-credit strong {font-weight: 600}
.tour-layout {
  display: grid;
  grid-template-columns: 1fr 1.8fr;
  gap: 6%;
  align-items: center;
  padding-block: clamp(36px, 5vw, 72px);
}
.tour-layout h2, .pricing-cta h2 {
  font: 500 clamp(36px, 4vw, 54px)/1.06 var(--font-editorial);
  margin: 14px 0 24px;
}
.tour-layout p:not(.eyebrow), .plans p, .start-note {
  font-size: 15px;
  line-height: 1.6;
}
.tour-layout a, .start-note a {
  display: inline-block;
  text-decoration: underline;
  text-underline-offset: 4px;
  font-weight: 600;
}
.tour-layout a {margin-top: 18px}
.hero-actions button.button-ghost { cursor: pointer; gap: .6rem; }
.tour-layout video {
  width: 100%;
  aspect-ratio: 16/9;
  border-radius: 16px;
  background: var(--landing-ink);
  box-shadow: 0 12px 32px #18333c24;
}

.plans {display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 18px}
.plans article {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: clamp(20px, 2.2vw, 32px);
  border: 1px solid #76908b;
  border-radius: 18px;
}
.plans h3 {font-weight: 600; font-size: 17px}
.plans strong {font: 500 clamp(30px, 3vw, 44px)/1.15 var(--font-editorial)}
.plans .button {margin-top:auto; font-size:14px; text-align:center; line-height:1.35}
.free-plan {background:var(--landing-cream);color:var(--landing-ink)}
.free-plan .button {color:white;background:#155b58}
.start-note {margin-top:22px;max-width:90ch;color:#dde8e3}
.landing-footer {
  background: #ddd7cc;
  color: var(--landing-muted);
}

.footer-inner {
  min-height: 110px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 36px;
}

.footer-brand {
  line-height: 1;
}

.footer-inner p {
  margin-top: 6px;
  font-size: 10px;
  line-height: 1.4;
}

.footer-inner nav {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 14px;
  font-size: 10px;
  font-weight: 600;
}

.footer-bottom {
  min-height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  border-top: 1px solid rgba(95,109,103,.2);
  color: #738078;
  font-size: 9px;
}

@media (max-width: 1120px) {
  .landing-container {
    width: min(100% - 48px, 960px);
  }

  .landing-shell {--header-height:68px}
  .header-inner {gap:12px}
  .menu-button {display:block; padding:10px; border-radius:8px; background:var(--landing-ink); color:var(--landing-cream); font-size:13px}
  #landing-menu {display:none}
  #landing-menu.expanded {
    display:block; position:absolute; top:100%; right:0; z-index:20;
    max-height:calc(100dvh - var(--header-height)); overflow-y:auto; overscroll-behavior:contain;
    background:var(--landing-cream); padding:12px 20px; border-radius:0 0 12px 12px;
    box-shadow:0 10px 24px #102f3826;
  }
  #landing-menu nav {flex-direction:column; gap:0; align-items:stretch; margin:0}
  #landing-menu a {padding-block:12px; font-size:14px}

  .ask-layout,
  .reflect-layout,
  .capture-layout {
    grid-template-columns: 1fr;
    gap: 38px;
  }

  .reflect-workspace,
  .session-workspace {
    max-width: 780px;
  }

  .hero-copy,
  .ask-copy,
  .reflect-copy,
  .capture-copy {
    max-width: 720px;
  }

  .ask-panel,
  .session-workspace {
    width: 100%;
    max-width: 780px;
  }

  .split-heading {
    grid-template-columns: 1fr;
    gap: 18px;
  }

  .split-heading > p {
    max-width: 620px;
  }

  .tool-clusters {
    grid-template-columns: 1fr;
  }

  .tool-cluster {
    min-height: 0;
  }

  .stance-growth-grid {
    grid-template-columns: 1fr;
  }

  .tools-note,
  .trust-list article {
    grid-template-columns: 1fr;
  }

  .trust-list p {
    max-width: 640px;
    text-align: left;
  }
}

@media (max-width: 900px) {
  .plans {grid-template-columns:1fr}
}

@media (max-width: 720px) {
  .landing-container {
    width: calc(100% - 36px);
  }

  .tour-layout {grid-template-columns:1fr; gap:22px}
  .header-inner {gap:6px}
  .brand-logo {height:clamp(21px,7vw,31px)}
  .tour-link {margin-inline:auto; padding-block:12px}

  .account-nav {
    gap: 14px;
    margin-left: auto;
  }

  .pricing-nav-link,
  .sign-in-link {
    display: inline-flex;
    white-space: nowrap;
  }

  #landing-menu .header-cta {display: block; text-align:center}

  .workspace-section,
  .ask-section,
  .reflect-section,
  .capture-section,
  .tools-section,
  .trust-section {
    padding-top: 46px;
    padding-bottom: 50px;
  }

  .hero-section {
    min-height: 650px;
  }

  .hero-layout {
    width: calc(100% - 36px);
    padding-top: 72px;
    padding-bottom: 68px;
  }

  .hero-copy h1 {
    font-size: clamp(46px, 13vw, 60px);
  }

  .hero-lede {
    font-size: 15px;
  }

  .hero-actions {
    flex-direction: column;
  }

  .hero-actions .button {
    width: 100%;
  }

  .split-heading h2,
  .ask-copy h2,
  .reflect-copy h2,
  .capture-copy h2,
  .trust-heading h2,
  .tools-heading h2 {
    font-size: clamp(40px, 11vw, 50px);
  }

  .ask-panel {
    min-height: 0;
  }

  .ask-query {
    max-width: none;
  }

  .reflect-workspace {
    padding: 14px;
  }

  .reflect-workspace-grid {
    grid-template-columns: 1fr;
  }

  .reflect-workspace-label,
  .learning-edge-head {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .session-workspace {
    padding: 14px;
  }

  .capture-choice-grid {
    grid-template-columns: 1fr;
  }

  .session-workspace-top,
  .session-capture-head,
  .transcript-row-main,
  .transcript-row-actions,
  .capture-record-boundary {
    align-items: flex-start;
    flex-direction: column;
  }

  .capture-record-boundary strong {
    max-width: none;
    text-align: left;
  }

  .tools-note {
    grid-template-columns: 1fr;
  }

  .footer-inner,
  .footer-bottom {
    align-items: flex-start;
    flex-direction: column;
  }

  .footer-inner {
    padding-top: 28px;
    padding-bottom: 28px;
  }

  .footer-inner nav {
    justify-content: flex-start;
  }

  .footer-bottom {
    padding-top: 12px;
    padding-bottom: 14px;
  }
}

.film-cover{display:grid;place-items:center;position:relative;overflow:hidden;border-radius:18px;background:#102e36;cursor:pointer;aspect-ratio:16/9;width:100%;box-shadow:0 12px 32px #18333c24}
.film-cover img{position:absolute;width:100%;height:100%;object-fit:cover;object-position:top;opacity:.72}
.film-cover span,.try{display:inline-block;background:#124958;color:white;padding:13px 18px;font-size:15px;line-height:1.45;font-weight:600;cursor:pointer;border-radius:12px}
.film-cover span{position:relative;background:#102e36;border-radius:40px}
.try{margin:18px 0 9px}
.try:hover,.film-cover:hover span{background:#206476}
dialog{margin:auto;padding:0;border:0;border-radius:16px;background:#09242c;color:white;width:min(95vw,calc((100dvh - 144px)*16/9));max-width:96vw;max-height:96dvh}
dialog::backdrop{background:#03161bee}
:global(html:has(#daniel-tour[open],dialog.sample[open])){overflow:hidden}
.film-body video{display:block;width:100%;aspect-ratio:16/9;background:#000}
.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;padding:8px 18px}
.bar button{cursor:pointer;min-height:40px}
.bar a{text-decoration:underline}
.bar .try{margin:0;background:#f7ecd9;color:#112f35;padding:9px 13px}
.sample{width:min(94vw,730px);background:#faf9f4;color:#123440}
.sample-body{padding:clamp(16px,3vw,34px)}
.sample .bar{padding:0}
.sample h2,.detail-note h2{font:400 clamp(30px,3.3vw,46px)/1.16 var(--font-editorial);margin:14px 0}
.sample p,.detail-note p{font-size:16px;line-height:1.55;white-space:pre-line}
.choices{display:flex;gap:6px;flex-wrap:wrap}
.choices button{cursor:pointer;border:1px solid #aac2bf;padding:8px 10px;border-radius:12px;font-size:14px}
.choices [aria-pressed=true]{background:#134857;color:white}
.sample article{margin-top:20px;padding:20px;background:#e6eeea;border-radius:14px}
.sample article button{cursor:pointer;margin-top:16px;font-weight:600}
.sample h3{font:500 24px/1.3 var(--font-editorial);margin-bottom:10px}
.detail-note{padding-block:36px;text-align:center;max-width:780px}
@media(max-width:650px){.bar{font-size:12px;padding:7px 10px}.bar .try{font-size:13px}.tour-layout{gap:20px}.film-cover span{font-size:14px}}
@media(max-height:480px) and (orientation:landscape){#daniel-tour{width:98vw}.film-body video{height:calc(96dvh - 100px)}.bar{padding-block:4px}}
</style>
