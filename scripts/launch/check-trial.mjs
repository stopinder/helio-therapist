import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const sql = name=>readFileSync('supabase/migrations/'+name+'.sql','utf8')
const user = '00000000-0000-4000-8000-000000000001'
const query=async q=>(await db.query(q)).rows[0]
try {
await db.exec(`create schema private;create schema auth;
create role anon;create role authenticated;create role service_role;
create table auth.users(id uuid primary key, created_at timestamptz default now(), email_confirmed_at timestamptz default now(), deleted_at timestamptz);
create table public.clients(id uuid default gen_random_uuid(),user_id uuid,archived boolean default false);
create table private.dictation_requests(user_id uuid,created_at timestamptz default now());
create table private.sample_clients(client_id uuid,user_id uuid);
create table public.therapist_subscriptions(therapist_id uuid,status text);
insert into auth.users(id) values ('${user}');`)
await db.exec(sql('20261020154114_free_ai_monthly_budget').split('create or replace function')[0])
await db.exec(sql('20261103125000_dictation_cost_governor').split('create or replace function')[0])
await db.exec(sql('20261213090000_professional_pass'))
await db.exec(sql('20261220123000_free_standard_summaries'))
const standard = `select public.reserve_free_ai_action('${user}','client.standard_summary',60000,3000) n`
await db.exec('create trigger client_limit before insert or update on clients for each row execute function private.enforce_free_active_client_limit()')
const pass=async(start=false)=>(await query(`select public.professional_pass('${user}',${start}) p`)).p
assert.equal((await pass()).available,true)
assert.equal((await query("select has_function_privilege('authenticated','public.professional_pass(uuid,boolean)','execute') as allowed")).allowed,false)
const active=await pass(true)
assert.equal(active.active,true)
assert.equal((await pass(true)).endsAt,active.endsAt)
const clients=`insert into clients(user_id) values ('${user}')`
for(let i=0;i<6;i++)await db.exec(clients)
const dict=async()=>(await query(`select private.reserve_dictation_usage('${user}',10) r`)).r.plan
assert.equal(await dict(),'professional')
const ai=`select public.reserve_free_ai_action('${user}','client.session_summary',100,10) n`
await db.exec(`update private.professional_passes set ai_used=59`)
assert.equal((await query(ai)).n,null)
await assert.rejects(query(ai),/PASS_AI_LIMIT/)
assert.equal((await query(standard)).n,null)
await db.exec("update private.professional_passes set started_at=now()-interval '14 days'")
assert.equal((await pass(true)).active,false)
assert.equal((await pass()).available,false)
assert.equal((await query(ai)).n,1)
for(let i=2;i<=20;i++)assert.equal((await query(ai)).n,i)
await assert.rejects(query(ai),/FREE_AI_MONTHLY_LIMIT/)
assert.equal((await query(standard)).n,0)
await assert.rejects(query(ai),/FREE_AI_MONTHLY_LIMIT/)
assert.equal(await dict(),'free')
await assert.rejects(db.exec(clients),/5 active clients/)
assert.equal((await query('select count(*) n from clients')).n,6)
await db.exec(`insert into therapist_subscriptions values ('${user}','active')`)
await db.exec(clients)
assert.equal((await query(ai)).n,null)
console.log('PASS trial, permissions, idempotency, text cap, dictation, expiry, records, subscription')
} catch(e) {console.error(e.message,e.where,e.detail);process.exitCode=1}finally{await db.close()}
