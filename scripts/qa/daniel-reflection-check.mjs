import { analyseSession, reviewSeries, exchanges, feedback } from '../../api/_lib/practice-feedback.js'
// Fixed fictional cases only. No account data, database reads, or user budgets.
import { writing } from './daniel-journal.js'
import { dialogue, analyseWriting } from '../../api/_lib/journal-patterns.js'
import { FREE_AI_MAX_OUTPUT_TOKENS } from '../../api/_lib/ai-budget.js'
import OpenAI from 'openai'
import { daniel } from './daniel-sessions.js'
import {
  generatePracticeReflection,
  roleText,
} from '../../api/_lib/practice-reflection.js'
import {
  AI_FEATURES,
  dispatchText,
  buildTemperatureParams,
  buildTokenLimitParams,
  getTextModel,
} from '../../api/_lib/ai-execution.js'

const feedbackQA = process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Daniel feedback QA (synthetic)') && ['preview','production'].includes(process.env.VERCEL_ENV)
const release =
  process.env.VERCEL_ENV === 'production' &&
  process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith(
    'Daniel practice reflection QA (',
  )
const preview =
  process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'codex/shared-reflective-enquiry'
const seriesQA=((process.env.VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='longitudinal-practice-v22') || process.env.VERCEL_ENV==='production') &&
  process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Daniel series QA (fictional)')
if (!seriesQA && !feedbackQA && !release && !preview && !process.argv.includes('--run-synthetic'))
  process.exit(0)
if (!process.env.OPENAI_API_KEY) {
  console.info('DanielQA provider unavailable')
  process.exit(0)
}
const ai = new OpenAI({ timeout: 60000, maxRetries: 0 })
if(seriesQA){
  // Synthetic transcripts only. Exercise the same v22 writer and evidence validation.
  for(const n of [3,5]){
    const sources=daniel.slice(-n).map(x=>({date:x.number,...analyseSession(x.text,{},'Daniel Reed',true)}))
    const result=await reviewSeries(sources,async req=>{
      const feature=AI_FEATURES.REFLECTION_ANALYSIS
      const base=getTextModel(feature,req.promptVersion)
      return dispatchText({...req,feature,outputLimit:req.maxTokens},async (messages,responseFormat,version,limit,model=base)=>{
        const completion=await ai.chat.completions.create({
          messages,model,response_format:responseFormat,store:false,
          ...buildTokenLimitParams(model,limit),...buildTemperatureParams(model,req.temperature),
          ...(model==='gpt-5.6-terra'?{reasoning_effort:'medium'}:{})
        })
        console.info('SeriesModel',n,version,completion.model,completion.choices[0].finish_reason)
        return {completion,model}
      })
    },undefined,'',async()=>{})
    if(result.evidence.length!==n)throw Error('Missing synthetic evidence')
    console.info('SeriesOverview',n,JSON.stringify(result.pattern))
    console.info('SeriesEnquiry',n,result.question)
    console.info('SeriesAlternative',n,result.alternative)
    for(const row of result.evidence)console.info('SeriesMoment',n,row.date,row.line,row.observation)
  }
  process.exit(0)
}
for (const isFree of [true, false]) {
  const tier = isFree ? 'Free' : 'Professional'
  async function generate({
    messages,
    temperature,
    responseFormat,
    maxTokens,
    promptVersion,
  }) {
    const selectedModel = getTextModel(
      AI_FEATURES.REFLECTION_ANALYSIS,
      promptVersion,
      isFree,
    )
    const limit = isFree
      ? Math.min(maxTokens, FREE_AI_MAX_OUTPUT_TOKENS)
      : maxTokens
    const completion = await ai.chat.completions.create({
      model: selectedModel,
      messages,
      ...buildTemperatureParams(selectedModel, temperature),
      ...buildTokenLimitParams(selectedModel, limit),
      response_format: responseFormat,
    })
    console.info(
      'DanielModel',
      tier,
      promptVersion,
      selectedModel,
      completion.model,
      limit,
    )
    if(feedbackQA && promptVersion==='practice-feedback-v4') console.info('SyntheticDraft',tier,completion.choices[0].finish_reason,completion.choices[0].message.content?.slice(-1750))
    return { completion }
  }
  if(feedbackQA){
    for(const n of [1,3,5]){
      try{
        const sources=daniel.slice(-n).map(x=>({date:x.number,exchanges:exchanges(x.text)}))
        const data=await feedback(sources,generate,undefined,!isFree && n===1?'Could the word test have been helpful rather than pressuring? What does maybe tell us?':'')
        console.info('FeedbackEvidence',tier,n,JSON.stringify(data.evidence.map(e=>[e.line,e.observation])))
        console.info('FeedbackQA',tier,n,JSON.stringify({...data,evidence:data.evidence.map(e=>e.line)}))
      }catch(e){ console.info('FeedbackQA',tier,n,'unavailable',e.status,e.code) }
    }
    continue
  }
  const relational =
    release &&
    process.env.VERCEL_GIT_COMMIT_MESSAGE.includes('(relational-replay)')
  if (
    relational ||
    (release &&
      process.env.VERCEL_GIT_COMMIT_MESSAGE.includes('(dialogue-replay)'))
  ) {
    const history = []
    for (const line of [
      'I felt relieved when Daniel suggested coffee. I almost missed his “maybe”. What might we both be doing here?',
      'That just repeats my words. I said “test” after he’d told me he didn’t want lunch to become a test. What part did I play?',
      'I disagree. The difference matters. He was saying no to a test. I was inviting him into one. What question could I take to supervision about my relief?',
    ]) {
      try {
        const { reply } = await dialogue(
          {
            consent: true,
            version: 'journal-dialogue-v1',
            context: '',
            history,
            writing: line,
          },
          generate,
        )
        console.info('DanielReplay', tier, history.length + 1, reply)
        history.push({ you: line, reply })
      } catch {
        console.info('DanielReplay', tier, 'failed')
        break
      }
    }
    if (!relational) continue
    try {
      const { reply } = await dialogue(
        {
          consent: true,
          version: 'journal-dialogue-v1',
          context: '',
          history: [],
          writing:
            'I suggested making a list of easier situations. He said he was already trying to give me the right answer, like at work. I caught myself trying to find the right question. What might we be keeping going together?',
        },
        generate,
      )
      console.info('DanielTransfer', tier, reply)
    } catch {
      console.info('DanielTransfer', tier, 'failed')
    }
  } else {
    try {
      const data = await analyseWriting(writing, generate)
      console.info('DanielJournal', tier, JSON.stringify(data))
    } catch (e) {
      console.info('DanielJournal', tier, 'failed', Number(e.status) || 0)
    }
    // Fixed fictional dialogue only. Never read or log user submissions.
    const history = []
    for (const line of [
      'When he said he was trying to give me the right answer, I wanted to get my next question right too.',
      'No, that does not quite fit. It was the silence. I felt my shoulders lift and held my breath.',
      'I want to stay here quietly without another question.',
    ]) {
      try {
        const { reply } = await dialogue(
          {
            consent: true,
            version: 'journal-dialogue-v1',
            context: writing.join('\n'),
            history,
            writing: line,
          },
          generate,
        )
        console.info('DanielDialogue', tier, history.length + 1, reply)
        history.push({ you: line, reply })
      } catch (e) {
        console.info('DanielDialogue', tier, 'failed', Number(e.status) || 0)
        break
      }
    }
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
        tier,
        JSON.stringify(reflection),
      )
      for (const entry of evidence)
        console.info('DanielEvidence', selected.length, JSON.stringify(entry))
    } catch (error) {
      console.info(
        'DanielQA',
        selected.length,
        tier,
        'failed',
        Number(error.status) || 0,
        error.code === 'PRACTICE_EVIDENCE' ? 'unverified evidence' : 'provider',
      )
    }
  }
}
