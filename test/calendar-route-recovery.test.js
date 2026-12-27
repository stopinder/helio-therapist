import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCalendarRouteRecovery} from '../src/lib/calendarRouteRecovery.js'
const to={name:'Calendar'}, from={matched:[{}]}
test('stale Calendar import triggers exactly one fresh navigation retaining browser auth',()=>{
  let paths=[]
  const recover=createCalendarRouteRecovery({assign:path=>paths.push(path)})
  const failure=new TypeError('Failed to fetch dynamically imported module: /assets/calendar-old.js')
  assert.equal(recover(failure,to,from),true)
  assert.equal(recover(failure,to,from),false)
  assert.deepEqual(paths,['/calendar'])
})
test('unrelated errors, initial loads, offline and other routes do not reload',()=>{
  const loc={assign:()=>assert.fail('unexpected reload')}
  const recover=createCalendarRouteRecovery(loc)
  const failure=new Error('Importing a module script failed')
  assert.equal(recover(new Error('Invalid time value'),to,from),false)
  assert.equal(recover(failure,{name:'Clients'},from),false)
  assert.equal(recover(failure,to,{matched:[]}),false)
  assert.equal(createCalendarRouteRecovery(loc,()=>false)(failure,to,from),false)
})
