import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test('first visit, returning therapist, isolated fictional practice and private totals', async () => {
  const db = new PGlite()
  const uid = n => '00000000-0000-4000-8000-00000000000'+n
  const visit = async action => (await db.query('select public.therapist_onboarding($1) as state',[action])).rows[0].state
  try {
    await db.exec(`create schema auth; create schema private;
      create role anon; create role authenticated;
      create table auth.users(id uuid primary key, created_at timestamptz default now(), email_confirmed_at timestamptz, deleted_at timestamptz);
      create function auth.uid() returns uuid language sql as $body$select current_setting('test.uid')::uuid$body$;
      create table public.clients(id uuid,user_id uuid);
      create table private.sample_clients(client_id uuid,user_id uuid);
      insert into auth.users(id) values ('${uid(1)}');
      set test.uid='${uid(1)}';`)
    await db.exec(await readFile(new URL('../supabase/migrations/20261220134000_therapist_onboarding.sql',import.meta.url),'utf8'))
    assert.equal((await visit('status')).welcome,false)
    await db.exec(`insert into auth.users(id) values ('${uid(2)}'),('${uid(3)}'); set test.uid='${uid(2)}'`)
    assert.equal((await visit('status')).welcome,true)
    assert.equal((await visit('finish')).welcome,false)
    assert.equal((await visit('status')).welcome,false)
    await db.exec(`insert into public.clients values ('${uid(4)}','${uid(2)}');
       insert into private.sample_clients select * from public.clients;`)
    assert.deepEqual((await visit('explore')).samples,[uid(4)])
    await visit('explore')
    await db.exec(`set test.uid='${uid(3)}'`)
    assert.deepEqual(await visit('status'),{welcome:true,samples:[]})
    const totals = async () => (await db.query('select sample_explorers::int as samples,first_real_client::int as real from private.onboarding_totals')).rows[0]
    assert.deepEqual(await totals(),{samples:1,real:0})
    await db.exec(`insert into public.clients values ('${uid(5)}','${uid(3)}')`)
    assert.equal((await visit('status')).welcome,false)
    assert.deepEqual(await totals(),{samples:1,real:1})
    await assert.rejects(visit('unknown'))
    await db.exec('set role anon')
    await assert.rejects(visit('status'))
  } finally { await db.close() }
})
