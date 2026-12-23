import { mount, flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import Practice from '../PracticeReflection.vue'
import Timeline from '../../../views/supervision/MyReflectivePractice.vue'
import { daniel } from '../../../../scripts/qa/daniel-sessions.js'
import { authenticatedFetch } from '../../../lib/api.js'
import {
  createQuickReflection,
  practiceHistory,
  setReflectionSupervisionSelection,
} from '../../../lib/reflections.js'
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { client: 'daniel' } }),
}))
vi.mock('../../../lib/api.js', () => ({ authenticatedFetch: vi.fn() }))
vi.mock('../../../lib/reflections.js', () => ({
  createQuickReflection: vi.fn(),
  practiceHistory: vi.fn(),
  setReflectionSupervisionSelection: vi.fn(),
}))
vi.mock('../../ui/WhisperMicButton.vue', () => ({
  default: { template: '<span />' },
}))
const sessions = daniel.map((d) => ({
  id: d.number,
  startedAt: '2026-10-0' + d.number,
}))
const click = async (w, text) => {
  const button = w.findAll('button').find((b) => b.text() === text)
  expect(button, text).toBeDefined()
  await button.trigger('click')
  await flushPromises()
}
async function open(single, items) {
  const w = mount(Practice, {
    props: { clientId: 'daniel', single, sessions: items },
  })
  w.element.open = true
  await w.trigger('toggle')
  if (!single)
    for (const box of w.findAll('input[type=checkbox]'))
      await box.setValue(true)
  return w
}
it('compares Daniel’s own selected themes, excludes unrelated clients and keeps supervision optional', async () => {
  const rows = []
  createQuickReflection.mockImplementation(
    async ({ body, guidedPractice, clientId }) => {
      const row = {
        body,
        client_id: clientId,
        workspace_content: { guidedPractice },
        id: rows.length + 1,
        clients: { display_name: 'Daniel Reed' },
        created_at: '2026-11-0' + (rows.length + 1),
      }
      rows.unshift(row)
      return row
    },
  )
  for (const [i, s] of sessions.entries()) {
    const w = await open(true, [s])
    expect(w.findAll('textarea')).toHaveLength(6)
    await click(w, 'Urge to intervene')
    await click(w, i < 2 ? 'I acted on it' : 'I noticed without acting')
    await w
      .get('textarea')
      .setValue('Private observation on ' + daniel[i].title)
    if (i === 1)
      await w.findAll('textarea')[5].setValue('What happened around the list?')
    await click(w, 'Save privately')
    expect(w.text()).toContain('Saved to your private reflections')
    w.unmount()
  }
  expect(authenticatedFetch).not.toHaveBeenCalled()
  expect(setReflectionSupervisionSelection).not.toHaveBeenCalled()
  practiceHistory.mockResolvedValue([
    ...rows,
    { client_id: 'other', body: 'Other private entry', id: 10 },
  ])
  const t = mount(Timeline)
  await flushPromises()
  expect(t.text()).not.toContain('Other private entry')
  await click(t, 'Change over time')
  expect(t.get('ol').text()).toContain('I noticed without acting')
  await click(t, 'Patterns')
  await click(t, 'Urge to intervene · 5')
  expect(t.text()).toContain('I noticed without acting')
  await click(t, 'Compare earliest and latest')
  expect(t.text()).toContain('Then and now')
  expect(t.get('section[tabindex="-1"]').text()).toContain(daniel[0].title)
  expect(t.get('section[tabindex="-1"]').text()).toContain(daniel[4].title)
  await t.get('input').setValue(true)
  expect(t.findAll('article')).toHaveLength(1)
  expect(t.text()).toContain('What happened around the list?')
  await click(t, 'Add to supervision')
  expect(setReflectionSupervisionSelection).toHaveBeenCalledWith({
    reflectionId: 2,
    included: true,
  })
  await click(t, 'Remove from supervision')
  expect(setReflectionSupervisionSelection).toHaveBeenLastCalledWith({
    reflectionId: 2,
    included: false,
  })
})
it('keeps all five guided areas private while comparing five Daniel sessions', async () => {
  const w = await open(false, sessions)
  for (const [i, field] of w.findAll('textarea').entries())
    await field.setValue('private ' + i)
  authenticatedFetch.mockResolvedValueOnce({ok:false,json:async()=>({error:{code:'FEEDBACK_MISSING'}})}).mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      success: true,
      data: {
        reflection: 'Other reading',
        evidence: sessions.map((s) => ({ source: s.id, date: s.startedAt })),
      },
    }),
  })
  await click(w, 'Compare sessions')
  expect(JSON.parse(authenticatedFetch.mock.lastCall[1].body)).toEqual({
    mode: 'practice_reflection',
    clientId: 'daniel',
    sessionIds: [1, 2, 3, 4, 5],
  })
  expect(w.text()).toContain('Other reading')
  await click(w, 'Save privately')
  const result = createQuickReflection.mock.lastCall[0]
  expect(result.guidedPractice.sessions).toHaveLength(5)
  for (let i = 0; i < 6; i++) expect(result.body).toContain('private ' + i)
  expect(result.body).not.toContain('Other reading')
})

it('opens response feedback without consent or generation and preserves private writing', async () => {
  const w = mount(Practice, { props: { clientId: 'daniel', sessions } })
  const before = authenticatedFetch.mock.calls.length
  await w.vm.openFeedback()
  await flushPromises()
  expect(w.element.open).toBe(true)
  expect(w.text()).toContain('Feedback on my practice')
  expect(w.text()).not.toContain('A second perspective')
  expect(w.findAll('button').filter(b=>b.text()==='Explore this session')).toHaveLength(1)
  const writing = w.get('textarea')
  await writing.setValue('Private draft')
  await w.vm.openFeedback()
  expect(writing.element.value).toBe('Private draft')
  expect(authenticatedFetch.mock.calls.length).toBe(before)
  w.unmount()
})

it('adds both questions to a private draft, focuses the editor and avoids duplicates', async () => {
  const w = mount(Practice, {attachTo:document.body,props:{clientId:'daniel',single:true,embedded:true,sessions:sessions.slice(0,1)}})
  const writing=w.get('textarea')
  await writing.setValue('My own words')
  const count=createQuickReflection.mock.calls.length
  authenticatedFetch.mockResolvedValueOnce({ok:false,json:async()=>({error:{code:"FEEDBACK_MISSING"}})}).mockResolvedValueOnce({ok:true,json:async()=>({success:true,data:{
    evidence:[{source:1,fragment:'Perhaps',speaker:'Client'}],reflection:'A moment',
    noticed:'What did I hear?',supervision:'What was I hoping for?'
  }})})
  await click(w,'Explore this session')
  await click(w,'Add to reflection')
  expect(document.activeElement).toBe(writing.element)
  expect(w.text()).toContain('Added to your draft.')
  await click(w,'Show in reflection')
  await click(w,'Add to reflection')
  expect(writing.element.value).toBe('My own words\n\nWhat did I hear?\n\nWhat was I hoping for?')
  expect(writing.element.selectionStart).toBe(writing.element.value.length)
  expect(createQuickReflection.mock.calls.length).toBe(count)
  w.unmount()
})

it('asks one question for a missing role and keeps writing private',async()=>{
  const w=mount(Practice,{props:{clientId:'daniel',single:true,embedded:true,sessions:sessions.slice(0,1)}})
  await w.get('textarea').setValue('private journal')
  authenticatedFetch.mockResolvedValueOnce({ok:false,json:async()=>({speakerRequest:{
    id:'track',speakers:[{label:'Named therapist',role:'Therapist',suggestion:'Therapist'},
      ...[1,2,3,4,5].map(count=>({label:'Speaker '+count,count,sample:'Example '+count,role:''}))]
  }})})
  await click(w,'Explore this session')
  expect(w.text()).toContain('Is this the client speaking?')
  expect(w.text()).toContain('Example 5')
  expect(w.text()).not.toContain('Speaker 2')
  expect(authenticatedFetch.mock.lastCall[1].body).not.toContain('private journal')
  await click(w,'No, change speakers')
  expect(w.text()).toContain('Speaker 2')
  w.unmount()
})

it('renders a single reading once without empty secondary headings',async()=>{
  const w=mount(Practice,{props:{clientId:'daniel',single:true,embedded:true,sessions:sessions.slice(0,1)}})
  const pattern='The question left room for a correction.'
  authenticatedFetch.mockResolvedValueOnce({ok:true,json:async()=>({success:true,data:{
    pattern,question:'What did I hear in their reply?',
    evidence:[{move:'What matters?',reply:'A different thing.',observation:pattern}],moments:[]
  }})})
  await click(w,'Explore this session')
  expect(w.text().split(pattern)).toHaveLength(2)
  expect(w.text()).not.toContain('Another way to respond')
  expect(w.text()).not.toContain('A moment to revisit')
  w.unmount()
})
it('protects the draft and prevents repeat generation on a stale tab',async()=>{
  const entry=document.createElement('script')
  entry.type='module'
  entry.src='/assets/index-old.js'
  const query=document.querySelector.bind(document)
  const spy=vi.spyOn(document,'querySelector').mockImplementation(selector=>
    selector==='script[type="module"][src]'?entry:query(selector))
  vi.stubEnv('PROD',true)
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,headers:{get:()=> 'text/html'},text:async()=>'<script type="module" src="/assets/index-new.js"></script>'}))
  const w=mount(Practice,{props:{clientId:'daniel',single:true,embedded:true,sessions:sessions.slice(0,1)}})
  try {
    await w.get('textarea').setValue('Keep my draft')
    await flushPromises()
    expect(w.get('textarea').element.value).toBe('Keep my draft')
    expect(w.text()).toContain('refresh this page')
    expect(w.findAll('button').find(b=>b.text()==='Explore this session').element.disabled).toBe(true)
  } finally {w.unmount();spy.mockRestore();vi.unstubAllEnvs();vi.unstubAllGlobals()}
})
