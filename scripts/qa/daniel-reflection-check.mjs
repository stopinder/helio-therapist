// Fixed fictional cases only. No account data, database reads, or user budgets.
import { writing } from './daniel-journal.js'
import { analyseWriting } from '../../api/_lib/journal-patterns.js'
import OpenAI from 'openai'
import { daniel } from './daniel-sessions.js'
import {
  generatePracticeReflection,
  roleText,
} from '../../api/_lib/practice-reflection.js'
import {
  AI_FEATURES,
  buildTemperatureParams,
  buildTokenLimitParams,
  getTextModel,
} from '../../api/_lib/ai-execution.js'

const release =
  process.env.VERCEL_ENV === 'production' &&
  process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith(
    'Daniel practice reflection QA (',
  )
const preview =
  process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'codex/consented-journal-patterns'
if (!release && !preview && !process.argv.includes('--run-synthetic'))
  process.exit(0)
if (!process.env.OPENAI_API_KEY) {
  console.info('DanielQA provider unavailable')
  process.exit(0)
}
const ai = new OpenAI({ timeout: 60000, maxRetries: 0 })
const chosen = getTextModel(
  AI_FEATURES.REFLECTION_ANALYSIS,
  'practice-reflection-v5',
)
for (const model of new Set(['gpt-4o-mini', chosen])) {
  async function generate({
    messages,
    temperature,
    responseFormat,
    maxTokens,
  }) {
    const completion = await ai.chat.completions.create({
      model,
      messages,
      ...buildTemperatureParams(model, temperature),
      ...buildTokenLimitParams(model, maxTokens),
      response_format: responseFormat,
    })
    return { completion }
  }
  try {
    const data = await analyseWriting(writing, generate)
    console.info('DanielJournal', model, JSON.stringify(data))
  } catch (e) {
    console.info('DanielJournal', model, 'failed', Number(e.status) || 0)
  }
  for (const selected of [daniel.slice(-1), daniel]) {
    const sources = selected.map(({ text }, index) => ({
      source: index + 1,
      kind: 'Transcript',
      passages: [roleText(text)],
    }))
    try {
      const result = await generatePracticeReflection(sources, generate)
      const { evidence, ...reflection } = result
      console.info(
        'DanielQA',
        selected.length,
        model,
        JSON.stringify(reflection),
      )
      for (const entry of evidence)
        console.info('DanielEvidence', selected.length, JSON.stringify(entry))
    } catch (error) {
      console.info(
        'DanielQA',
        selected.length,
        model,
        'failed',
        Number(error.status) || 0,
        error.code === 'PRACTICE_EVIDENCE' ? 'unverified evidence' : 'provider',
      )
    }
  }
}
