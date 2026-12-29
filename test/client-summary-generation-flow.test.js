import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const composer = await readFile(new URL('../src/components/workspace/ClientDocumentComposer.vue', import.meta.url), 'utf8')

test('client summary configures evidence before offering generation', () => {
  const perspective = composer.indexOf('>Perspective<')
  const continuity = composer.indexOf('>Sessions to include<')
  const anchor = composer.indexOf('>Include sessions through<')
  const additions = composer.indexOf('>Therapist additions ')
  const generate = composer.indexOf("hasExistingSummary ? 'Regenerate client summary' : 'Generate client summary'")

  assert.ok(perspective > -1)
  assert.ok(continuity > perspective)
  assert.ok(anchor > continuity)
  assert.ok(additions > anchor)
  assert.ok(generate > additions)
})

test('client summary setup explains scope and selected evidence compactly', () => {
  assert.match(composer, /Record scope/)
  assert.match(composer, /Choose which sessions to include\. Private reflections stay separate\./)
  assert.match(composer, /Approach/)
  assert.match(composer, /Choose a count or include all eligible sessions/)
  assert.match(composer, /Use the latest eligible session or select a cutoff/)
  assert.match(composer, /clinical-evidence-range/)
  assert.match(composer, /sourceTypesLabel\(session.sourceTypes\)/)
})

test('client summary generation is disabled until evidence is ready', () => {
  assert.match(composer, /:disabled="generatingSummary \|\| saving \|\| sourceSafetyChecking \|\| finalised \|\| loadingEvidence \|\| !evidenceWindow.length \|\| Boolean\(evidenceError\)/)
  assert.match(composer, /if\(generatingSummary.value \|\| saving.value \|\| sourceSafetyChecking.value \|\| finalised.value \|\| loadingEvidence.value \|\| !evidenceWindow.value.length \|\| evidenceError.value/)
  assert.match(composer, /v-if="evidenceWindow.length && !evidenceError"[\s\S]*?@click="generateSummary"/)
})

test('clinical intelligence intro no longer places a primary generate button before controls', () => {
  const sectionStart = composer.indexOf('aria-labelledby="clinical-intelligence-heading"')
  const setup = composer.indexOf('Record scope', sectionStart)
  const firstGenerate = composer.indexOf('Regenerate client summary', sectionStart)
  assert.ok(sectionStart > -1)
  assert.ok(setup > sectionStart)
  assert.ok(firstGenerate > setup)
  // The only shortcut before the scope controls is explicitly restricted to client copies.
  const intro = composer.slice(sectionStart, setup)
  assert.match(intro, /v-if="clientCopy && !optionsOpen && !hasExistingSummary && !generatingSummary"/)
  assert.equal((intro.match(/@click="generateSummary"/g) || []).length, 1)
})
