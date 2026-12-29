import { clientSessionSummarySystemPrompt } from '../api/_lib/ai-client-session-summary.js';
const globalPrompt=clientSessionSummarySystemPrompt('integrative');
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../src/views/SessionWorkspace.vue', import.meta.url), 'utf8')
const apiSource = await readFile(new URL('../api/ai/session-summary.js', import.meta.url), 'utf8')
const clientsSource = await readFile(new URL('../src/lib/clients.js', import.meta.url), 'utf8')
const migration = await readFile(new URL('../supabase/migrations/20261029120000_add_client_summary_preference.sql', import.meta.url), 'utf8')
const ifsMigration = await readFile(new URL('../supabase/migrations/20261029114239_allow_ifs_summary_preference.sql', import.meta.url), 'utf8')

test('SessionWorkspace presents inline summary customization before first generation', () => {
  assert.match(source, /data-testid="session-summary-options"/)
  assert.match(source, /Prepare \{\{ summaryKind === 'across'/)
  assert.match(source, /summaryKind === 'across' \? 'Across-session review'/)
  assert.match(source, /Summary approach/)
  assert.match(source, /Clinical/)
  assert.match(source, /Integrative/)
  assert.match(source, />CBT</)
  assert.match(source, /Internal Family Systems \(IFS\)/)
  assert.match(source, /Transactional Analysis/)
  assert.match(source, /Evidence/)
  assert.match(source, /This session/)
  assert.match(source, /Current encounter and up to two earlier sessions/)
  assert.match(source, /Add emphasis or instruction/)
  assert.match(source, /Generate summary/i)
  assert.match(source, /v-if="transcript && !isGenerating && summaryDocument\?\.status !== 'completed'/i)
})

test('SessionWorkspace offers Regenerate only for non-finalised summary content', () => {
  // The simplified controls deliberately share a generate/regenerate action.
  assert.match(source, /v-if="transcript && !isGenerating && summaryDocument\?\.status !== 'completed'/);
  assert.match(source, /summaryDocument\?\.content\?\.body \? 'Regenerate summary'/);
  assert.match(source, /@click="generateSummary" :disabled="sourceReviewNeedsTranscript \|\| isGenerating \|\| transcriptLoading \|\| !!transcriptError \|\| !transcript"/);

  const guard = source.match(/async function generateSummary\(payload = null\)\s*\{\s*oversized\.value=false;\s*if\s*\(([^\n]+)\)return;/)?.[1]
  assert.ok(guard, 'Generation must retain its early-return guard')
  const blocksGeneration = new Function('sourceReviewNeedsTranscript', 'session', 'isGenerating', 'summaryDocument', 'transcript', 'transcriptLoading', 'transcriptError', 'reviewSaveBusy', `return Boolean(${guard})`)
  const check = (document, source = { id: 'source-1' }, loading = false, error = '', needsReview = false) => blocksGeneration({value:needsReview},{value:{id:'session-1'}},{value:false},{value:document},{value:source},{value:loading},{value:error},{value:false})
  assert.equal(check({status:'completed'}), true)
  assert.equal(check({status:'draft'}), false)
  assert.equal(check({status:'draft'}, null), true)
  assert.equal(check({status:'draft'}, {id:'source-1'}, true), true)
  assert.equal(check({status:'draft'}, {id:'source-1'}, false, 'Wrong encounter'), true)
  assert.equal(check({status:'draft'}, {id:'source-1'}, false, '', true), true)
})

test('SessionWorkspace sends the chosen approach, evidence scope and therapist guidance to AI', () => {
  assert.match(source, /lens:\s*summaryLens\.value/)
  assert.match(source, /window:\s*summaryWindow\.value/)
  assert.match(source, /therapistGuidance:\s*therapistGuidance\.value/)
  assert.match(source, /summaryGeneration:\s*generation/)
  assert.match(source, /showSummaryOptions\.value=false/)
  assert.match(source, /previousGeneration\?\.lens \|\| clientData\.preferred_summary_lens/)
})

test('Session summary approach is remembered per client', () => {
  assert.match(source, /updateClientSummaryPreference/)
  assert.match(source, /clientData\.preferred_summary_lens/)
  assert.match(clientsSource, /preferred_summary_lens/)
  assert.match(clientsSource, /updateClientSummaryPreference/)
  assert.match(migration, /preferred_summary_lens text not null default 'integrative'/)
  assert.match(migration, /transactional_analysis/)
  assert.match(ifsMigration, /internal_family_systems/)
})

test('SessionWorkspace handles generation state', () => {
  assert.match(source, /Generating session summary…/i)
  assert.match(source, /data-testid="summary-generation-progress"/)
  assert.match(source, /scrollToSummaryTarget\(summaryGenerationProgress\)/)
  assert.match(source, /isGenerating/i)
})

test('Session summary section includes selected-generation provenance', () => {
  assert.match(source, /generatedSummaryLabel/)
  assert.match(source, /Generated from transcript/)
  assert.match(source, /summaryApproachLabel/)
  assert.match(source, /summaryWindowLabel/)
})

test('Direct session summary keeps full fidelity for the current encounter and compacts earlier continuity evidence', () => {
  assert.match(apiSource, /PREVIOUS_TRANSCRIPT_EXCERPT_CHARS\s*=\s*12000/)
  assert.match(apiSource, /isCurrent:\s*index\s*===\s*0/)
  assert.match(apiSource, /!zoomSummary\s*\?\s*boundedTranscriptExcerpt\(transcript\)\s*:\s*''/)
  assert.match(apiSource, /transcript:transcriptForPrompt, zoom_note:zoomSummary/)
  assert.match(globalPrompt, /exactly these string fields/)
  assert.match(apiSource, /validateSummaryOutcome/)
  assert.match(apiSource, /summaryOutcomeResponseFormat\(validSourceIds\)/)
  assert.match(apiSource, /SUMMARY_POLICY_VERSION/)
})

test('SessionWorkspace keeps the previous summary visible when regeneration fails', () => {
  assert.match(source, /generationError\s*&&\s*!summaryDocument/)
  assert.match(source, /Generation failed — previous summary unchanged\./)
  assert.match(source, /<template v-else-if="summaryDocument && !summaryUnsafe">/)
  assert.match(source, /<SessionSummaryDocument/)
})

test('Session summary API supports current or recent transcript-backed evidence', () => {
  assert.match(apiSource, /SUMMARY_WINDOWS = new Set\(\['current', 'recent'\]\)/)
  assert.match(apiSource, /CLIENT_SESSION_SUMMARY_LENSES\.includes\(lens\)/)
  assert.match(apiSource, /clientSessionSummarySystemPrompt\(lens,summaryOptions\)/)
  assert.match(apiSource, /window === 'recent'/)
  assert.match(apiSource, /sources\.length >= \(window === 'recent' \? 3 : 1\)/)
  assert.match(apiSource, /therapist_guidance/)
  assert.match(apiSource, /promptVersion: window === 'current' \? PROMPT_VERSION : ACROSS_SESSION_REVIEW_VERSION/)
})

test('SessionWorkspace calls generateSessionSummary helper', () => {
  assert.match(source, /import \{[^}]*generateSessionSummary[^}]*\} from ['"]\.\.\/lib\/clientDocuments\.js['"]/)
  assert.match(source, /generateSessionSummary\(\{/i)
})
