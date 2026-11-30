import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
import {readMessageSources,messageManifest} from '../api/_lib/client-messages.js'
import {buildClientSessionSummaryInput} from '../api/_lib/ai-client-session-summary.js'

test('only selected originals reach the prompt and the manifest keeps stable IDs',async()=>{
  const id='11111111-1111-4111-8111-111111111111'
  const calls=[]
  const db={from(table){assert.equal(table,'client_messages');return this},
    select(fields){assert.equal(fields,'id,received_on,body');return this},
    eq(key,value){calls.push([key,value]);return this},
    in(key,ids){assert.deepEqual(ids,[id]);return this},
    order(key){return key==='id'?{data:[{id,received_on:'2026-11-21',body:'My own words.'}]}:this}}
  const messages=await readMessageSources(db,'owner','client',[id,id])
  assert.deepEqual(calls,[['user_id','owner'],['client_id','client']])
  assert.deepEqual(JSON.parse(buildClientSessionSummaryInput({clientMessages:messages})).clientMessages,messages)
  assert.deepEqual(messageManifest(messages),[{id:'message:'+id,messageId:id,kind:'client_message',receivedOn:'2026-11-21'}])
  assert.deepEqual(await readMessageSources(null,'owner','client'),[])
  await assert.rejects(readMessageSources(db,'owner','client',['invalid']),/Choose/)
})

test('client writing is owner-scoped, immutable and cannot link across clients',async()=>{
  const db=new PGlite()
  const u='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222'
  const c='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', foreign='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', session='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create table auth.users(id uuid primary key);create table clients(id uuid primary key,user_id uuid);
      create table sessions(id uuid primary key,client_id uuid,user_id uuid);
      create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
      grant usage on schema auth to authenticated;grant select on clients,sessions to authenticated;
      insert into auth.users values('${u}'),('${other}');insert into clients values('${c}','${u}'),('${foreign}','${other}');
      insert into sessions values('${session}','${foreign}','${other}');`)
    await db.exec(await readFile(new URL('../supabase/migrations/20261130170000_client_messages.sql',import.meta.url),'utf8'))
    await db.exec(`set role authenticated;set test.uid='${u}'`)
    await db.query('insert into client_messages(client_id,received_on,body,private_note) values($1,current_date,$2,$3)',[c,'original','private'])
    await db.exec("update client_messages set private_note='edited',revision=revision+1")
    await assert.rejects(db.exec("update client_messages set body='changed'"),/permission denied/)
    await assert.rejects(db.query('update client_messages set session_id=$1',[session]),/row-level security/)
    await db.exec(`set test.uid='${other}'`)
    assert.equal((await db.query('select id from client_messages')).rows.length,0)
    await assert.rejects(db.query("insert into client_messages(client_id,received_on,body) values($1,current_date,'foreign')",[c]),/row-level security/)
  } finally {await db.close()}
})
