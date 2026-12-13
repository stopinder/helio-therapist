// Local, synthetic cases only. Keep the product key outside the blind review directory.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { randomInt } from 'node:crypto'
import { buildClientSessionSummaryInput } from '../../api/_lib/ai-client-session-summary.js'
import assert from 'node:assert/strict'
const cases=JSON.parse(readFileSync('docs/launch/cases.json','utf8'))
const [root]=process.argv.slice(2)
const products=['Helios','Heidi','Upheal']
const prompt='Write a concise therapist-facing review of the supplied material. Preserve speaker attribution and uncertainty. Separate observations, possible interpretations and agreed next steps. Include only changes supported by the evidence.'
for(const c of cases) {
 const captures=c.sessions.map((text,i)=>({sessionId:c.id+(i+1),content:{summary:text}})).reverse()
 const input=JSON.parse(buildClientSessionSummaryInput({captures,window:captures.length>1?'last_three':'current'}))
 const sources=input.evidenceMap.reviewedSessions
 assert.equal(sources.length,c.sessions.length)
 assert.deepEqual(sources.map(s=>s.content.summary),captures.map(s=>s.content.summary))
 assert.equal(sources[0].position,'current')
 assert.equal(input.documentKind,c.sessions.length>1?'across_session_review':'session_summary')
 console.log(c.id,'Helios input checks passed:',sources.length,'session(s)')
}
if(!root)process.exit(0)
const pending=[]
const key={}
const packets=[]
mkdirSync(join(root,'inputs'),{recursive:true})
for(const c of cases){
 const source=c.sessions.map((s,i)=>'Session '+(i+1)+'\n'+s).join('\n\n')
 writeFileSync(join(root,'inputs',c.id+'.txt'),source+'\n\n'+prompt+'\n')
 const order=[...products]
 for(let i=order.length-1;i>0;i--){
  const j=randomInt(i+1)
  ;[order[i],order[j]]=[order[j],order[i]]
 }
 const outputs=[]
 for(const [index,name] of order.entries()){
  const path=join(root,name,c.id+'.txt')
  const note=existsSync(path)?readFileSync(path,'utf8').trim():''
  if(!note){pending.push(path);continue}
  const code=c.id+(index+1)
  key[code]=name
  outputs.push(code+'\n'+note.replace(/\b(Heidi|Upheal|Helios)\b/gi,'[product]'))
 }
 packets.push([source,...outputs].join('\n\n'))
}
if(pending.length){console.log('Awaiting',pending.length,'outputs. No scores generated.');process.exitCode=2}
else {
 const blind=join(root,'blind')
 mkdirSync(blind)
 writeFileSync(join(root,'key.json'),JSON.stringify(key,null,2),{flag:'wx'})
 packets.forEach((s,i)=>writeFileSync(join(blind,cases[i].id+'.txt'),s))
 writeFileSync(join(blind,'scores.csv'),'code,fidelity,attribution,uncertainty,continuity,usefulness,critical_error,edit_seconds\n'+Object.keys(key).map(k=>k+',,,,,,,').join('\n'))
}
