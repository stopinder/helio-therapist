import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const client=source('src/views/ClientWorkspace.vue'), header=source('src/components/workspace/ClientWorkspaceHeader.vue'), session=source('src/views/SessionWorkspace.vue')
test('session history and private reflection are independent destinations',()=>{
  assert.match(client,/id:'history', label:'Session history'/)
  assert.match(client,/id:'reflection', label:'Reflect'/)
  const reflection=client.slice(client.indexOf('id="section-reflection"'),client.indexOf('id="section-history"'))
  assert.match(reflection,/<PracticeReflection[^>]*embedded/)
  assert.match(reflection,/Open private journal/)
  assert.doesNotMatch(client.slice(client.indexOf('id="section-history"'),client.indexOf('id="section-record"')),/<PracticeReflection/)
  assert.match(client,/tab==='Reflect'\|\|tab==='Reflection'/)
  assert.match(client,/tab==='Sessions'\|\|tab==='Session history'/)
  assert.match(client,/openFeedback\(\)[\s\S]*?selectWorkspaceSection\('reflection'\)/)
  assert.doesNotMatch(client,/createOrResumeSession/)
})
test('reflection links open the existing encounter directly in Reflection, without a new clinical record',()=>{
  const layout=source('src/layouts/ProfessionalDevelopmentLayout.vue')
  assert.match(layout,/function handleGoToSession\(reflection\)[^\n]*query:\{view:'reflection'\}/)
  assert.match(session,/route.query.view==='reflection'\?'Reflection'/)
  assert.match(session,/navigateSection\('Reflection'\)/)
  assert.match(session,/v-show="section==='Reflection'"/)
  assert.match(session,/section.value==='Notes'\)visitedRecord.value=true/)
  assert.match(session,/<ReflectionTab/)
  assert.doesNotMatch(session,/createOrResumeSession/)
})
test('only explicit notes confirmation creates a new record; appointment browse only pre-fills the form',()=>{
  assert.match(header,/@submit.prevent="confirmSessionNotes"/)
  assert.match(header,/if \(!session\) \{ showNoteForm/)
  assert.match(header,/const \{session\}=await createOrResumeSession\(props.client.id,\{occurredAt:date.toISOString\(\)\}\)/)
  for(const p of ['src/views/Calendar.vue','src/views/Overview.vue']){
    const s=source(p)
    assert.match(s,/Add appointment notes/)
    assert.match(s,/tab:'Session history',\s*noteAt:/)
    assert.doesNotMatch(s,/createOrResumeSession/)
  }
  const shell=source('src/layouts/AppShell.vue').split('async function joinNextAppointment()')[1]
  assert.ok(shell.indexOf('if (!response.ok) throw') < shell.indexOf('await createOrResumeSession'))
  assert.doesNotMatch(source('src/components/workspace/SessionWorkspaceHeader.vue'),/join-meeting/)
})
