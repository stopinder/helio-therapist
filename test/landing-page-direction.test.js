import { test, describe } from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'

describe('Landing Page Direction', () => {
  const landingPath = path.join(process.cwd(), 'src', 'views', 'Landing.vue')
  const landingSource = fs.readFileSync(landingPath, 'utf8')

  test('restores the light photographic splash while keeping the clinical-workspace positioning', () => {
    assert.match(landingSource, /Pick up where you left off\./)
    assert.match(landingSource, /Before your next session/)
    const hero = landingSource.match(/<h1>[\s\S]*?<\/section>/)?.[0] || ''
    assert.match(hero, /Free for up to five active clients/)
    assert.match(hero, /No card required/)
    assert.match(hero, /playTour/)
    for (const [, target] of landingSource.matchAll(/href="#([\w-]+)"/g)) {
      assert.ok(landingSource.includes(`id="${target}"`), `Missing anchor ${target}`)
    }
    assert.match(landingSource, /Helios · Clinical workspace for therapists/)
    assert.match(landingSource, /helios-opening-light\.webp/)
    assert.match(landingSource, /class="hero-background"/)
    assert.match(landingSource, /hero-overlay-side/)
    assert.doesNotMatch(landingSource, /A place for your whole practice\./)
  })

  test('prioritizes pricing in the primary navigation and lands directly on the pricing block', () => {
    assert.match(landingSource, /<nav class="account-nav"[^>]*>\s*<a href="#pricing-cta"[^>]*>Pricing<\/a>/)
    assert.match(landingSource, /<section id="pricing" class="trust-section">/)
    assert.match(landingSource, /<div id="pricing-cta" class="pricing-cta">/)
  })

  test('makes section two a concise product-proof continuation rather than another synthetic hero', () => {
    assert.match(landingSource, /id="workspace"/)
    assert.match(landingSource, /Start with the client\. Keep the whole thread in view\./)
    assert.match(landingSource, /client-workspace-final\/index\.js/)
    assert.match(landingSource, /class="workspace-screenshot"/)
    for (const label of ['Before the session', 'During and after', 'Carry it forward']) {
      assert.ok(landingSource.includes(label), `Missing clinical-thread stage: ${label}`)
    }
    assert.doesNotMatch(landingSource, /workspace-summary-grid/)
    assert.doesNotMatch(landingSource, /workspace-sidebar/)
  })

  test('gives Ask Helios its approved dark two-column treatment', () => {
    assert.match(landingSource, /id="ask-helios"/)
    assert.match(landingSource, /One assistant\. Three deliberate ways to think\./)
    for (const mode of ['Workspace', 'Research', 'Reflect']) {
      assert.ok(landingSource.includes(`title: '${mode}'`), `Missing Ask Helios mode: ${mode}`)
    }
    assert.match(landingSource, /not a supervisor, autonomous clinician or clinical-record author/)
    assert.match(landingSource, /ask-panel/)
  })

  test('presents Reflect as an information-rich workspace with Therapist Stance and Learning Edge', () => {
    assert.match(landingSource, /id="reflect"/)
    assert.match(landingSource, /A space to think about the work — not document it\./)
    for (const label of ['Reflections', 'Practice Map', 'Therapist Stance', 'Learning Edge']) {
      assert.ok(landingSource.includes(`title: '${label}'`), `Missing Reflect concept: ${label}`)
    }
    assert.match(landingSource, /Latest reflection/)
    assert.match(landingSource, /What stayed with you from this session\?/)
    assert.match(landingSource, /What keeps returning\?/)
    assert.match(landingSource, /How do you tend to meet the work\?/)
    assert.match(landingSource, /The questions become more specific as your reflections accumulate\./)
    assert.match(landingSource, /Learning Edge draws on recurring themes in your saved practice reflections/)
    assert.match(landingSource, /It does not change the 15 Therapist Stance situations/)
    assert.doesNotMatch(landingSource, />02 · Growth</)
  })

  test('presents named Zoom notes as the primary Session Material path with explicit assignment and a fallback', () => {
    assert.match(landingSource, /id="capture"/)
    assert.match(landingSource, /From transcript to something clinically useful\./)
    assert.match(landingSource, /Name it before the session/)
    assert.match(landingSource, /Give the Zoom note a clear client\/session name before capture/)
    assert.match(landingSource, /Place it with the client/)
    assert.match(landingSource, /Helios does not guess/)
    assert.match(landingSource, /Recognise the note\. Then place it with the client\./)
    assert.match(landingSource, /Named in Zoom/)
    assert.match(landingSource, /Explicitly assigned to Jen/)
    assert.match(landingSource, /Fallback only/)
    assert.match(landingSource, /If a note arrives with a generic title/)
    assert.match(landingSource, /Open in Session Capture →/)
    assert.match(landingSource, /Shape the draft before it goes anywhere\./)
    assert.match(landingSource, /Summary approach/)
    assert.match(landingSource, /Continuity window/)
    assert.match(landingSource, /Editable draft/)
    assert.match(landingSource, /Nothing silently becomes a Clinical Record\./)
    assert.match(landingSource, /You review, edit and approve what belongs there\./)
    assert.doesNotMatch(landingSource, /transcript-panel/)
  })

  test('uses the approved clustered supporting-tools layout without page-wide ledger rows', () => {
    assert.match(landingSource, /id="tools"/)
    assert.match(landingSource, /The practical tools stay in their place\./)
    for (const group of ['Practice', 'Capture', 'Connect']) {
      assert.ok(landingSource.includes(`label: '${group}'`), `Missing tool cluster: ${group}`)
    }
    for (const tool of ['Calendar', 'Documents', 'Dictation', 'Zoom', 'Supervision', 'Integrations']) {
      assert.ok(landingSource.includes(`title: '${tool}'`), `Missing supporting tool: ${tool}`)
    }
    assert.match(landingSource, /grid-template-columns: repeat\(3, 1fr\)/)
    assert.doesNotMatch(landingSource, /tool-grid/)
    assert.doesNotMatch(landingSource, /documents-band/)
  })

  test('matches the approved tonal system and panel definition', () => {
    assert.match(landingSource, /--landing-deep: #17323b/)
    assert.match(landingSource, /--landing-sage: #d7dfd7/)
    assert.match(landingSource, /--landing-warm: #e7e0d5/)
    assert.match(landingSource, /tool-cluster\.practice[^}]*border: 1\.25px solid #87998b/)
    assert.match(landingSource, /tool-cluster\.capture[^}]*background: #c6d0c8/)
    assert.match(landingSource, /tool-cluster\.connect[^}]*background: #afbdb2/)
    assert.match(landingSource, /reflect-workspace[^}]*border: 1\.4px solid #9cac9f/)
    assert.match(landingSource, /latest-reflection[^}]*background: #f5f2ea/)
    assert.match(landingSource, /learning-edge-card[^}]*background: #becbbf/)
    assert.match(landingSource, /ask-panel[^}]*border: 1\.5px solid #617a74/)
  })

  test('retains therapist-control and current pricing boundaries', () => {
    assert.match(landingSource, /Therapist-controlled by design/)
    assert.match(landingSource, /Nothing silently becomes a Clinical Record/)
    assert.match(landingSource, /Research stays separate from client context/)
    assert.match(landingSource, /Reflection stays therapist-owned/)
    assert.match(landingSource, /five active clients[\s\S]*Unlimited standard session summaries[\s\S]*20 advanced AI actions/)
    assert.match(landingSource, /14 days free/)
    assert.match(landingSource, /£29\/month[\s\S]*£290\/year paid upfront/)
    assert.match(landingSource, /Dictation is available across plans subject to fair use/)
  })

  test('header and footer retain account, legal and support routes', () => {
    for (const route of ['sign-in', 'get-started', 'privacy', 'ai-data', 'cookies', 'terms', 'support']) {
      assert.ok(landingSource.includes(`to="/${route}"`), `Landing must retain /${route}`)
    }
  })

  test('uses the corporate Helios identity rather than founder-led positioning', () => {
    assert.doesNotMatch(landingSource, /Robert Ormiston MBACP/)
    assert.doesNotMatch(landingSource, /Psychotherapist · Founder of Helios/)
    assert.doesNotMatch(landingSource, /Independent, therapist-built practice software/)
    assert.match(landingSource, /Clinical workspace software for therapists\./)
    assert.match(landingSource, /Helios is operated by Chrysalis Therapy Services\./)
  })
})
