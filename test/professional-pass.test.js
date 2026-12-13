import test from 'node:test'
import assert from 'node:assert/strict'
import {professionalPass} from '../api/_lib/professional-pass.js'
import {resolvePlanEntitlements} from '../api/_lib/plan-entitlements.js'
import {reserveAiBudget} from '../api/_lib/ai-budget.js'
const user={id:'fixture',created_at:'2026-12-01'}
test('trial coexists with paid, Free and legacy access',()=>{
  const plan=(pass,subscription)=>resolvePlanEntitlements({user,pass,subscription}).plan
  assert.equal(plan({active:true}),'professional')
  assert.equal(plan({active:false}),'free')
  assert.equal(plan({active:true},{status:'canceled'}),'free')
  assert.equal(plan({active:false},{status:'active'}),'professional')
  assert.equal(resolvePlanEntitlements({user:{...user,created_at:'2025-01-01'},pass:{active:true}}).plan,'legacy')
})
test('pass is scoped to authenticated identity and only starts on explicit request',async()=>{
  const calls=[]
  const db={rpc:async(...args)=>{calls.push(args);return {data:{active:args[1].p_start}}}}
  assert.equal((await professionalPass(db,user)).active,false)
  assert.equal((await professionalPass(db,user,true)).active,true)
  assert.deepEqual(calls,[false,true].map(p_start=>['professional_pass',{p_user_id:user.id,p_start}]))
})
test('missing migration cannot grant access or claim a trial started',async()=>{
  const db={rpc:async()=>({error:{code:'PGRST202'}})}
  assert.equal(await professionalPass(db,user),null)
  await assert.rejects(professionalPass(db,user,true))
})
test('trial allowance returns a specific limit message',async()=>{
  const supabase={rpc:async()=>({error:{message:'PASS_AI_LIMIT'}})}
  await assert.rejects(reserveAiBudget({userId:user.id,feature:'client.session_summary',supabase}),{code:'PASS_AI_LIMIT'})
})
