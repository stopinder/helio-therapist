import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewSeries,wholeSession,exchanges,feedback,feedbackRoles} from '../api/_lib/practice-feedback.js'

const proof={rolesClear:true,move:'What matters?',reply:'Afterwards'}
const raw='Client: Before\nTherapist: What matters?\nClient: Afterwards'
test('requires unbroken, identified exchanges',()=>{
  for(const input of [raw.replace('Therapist','Unknown'),raw.replace('What matters?', 'What matters?\nOther: interrupted'),'Some notes','Client: a\nTherapist: b'])
    assert.throws(()=>exchanges(input),{status:409})
  assert.equal(exchanges(raw.replace('Therapist','Speaker 2'),{'Speaker 2':'Therapist'})[0].response,'What matters?')
})
test('binds every returned exchange to a real source and rejects invented lines',async()=>{
  for(const n of [1,3,5]){
    const sources=Array.from({length:n},(_,i)=>({date:i,exchanges:exchanges(raw)}))
    const result={earlierSession:1,laterSession:n,pattern:n===1?'A single exchange':'Sessions 1 and 2',shared:'Could this affect both of us?',helpfulSession:1,opening:'o',competingReading:'a',tryInstead:'t',question:'What might I hear in their reply?'}
    sources.forEach((s,i)=>result['session'+(i+1)]={...proof,line:2,observation:'x'})
    const generate=async()=>({completion:{choices:[{message:{content:JSON.stringify(result)}}]}})
    const answer=await feedback(sources,generate)
    assert.equal(answer.evidence.length,n)
    assert.equal(answer.evidence[0].after,'Afterwards')
    assert.ok(answer.helpful.endsWith('x'))
    if(n>1){
      result.pattern='Their replies differ.'
      assert.ok((await feedback(sources,generate)).pattern.startsWith('Sessions 1 and '+n))
      result.laterSession=1
      assert.equal((await feedback(sources,generate)).pattern,'Individual exchanges')
      result.laterSession=n
    }
    result.session1.line=9
    const safe=await feedback(sources,generate)
    assert.ok(safe.evidence.every(e=>e.line!==9))
    if(n===1)assert.equal(safe.fallback,true)
    else assert.equal(safe.evidence.length,n-1)
  }
})

test('rejects invented delivery, overclaims and formulaic questions',async()=>{
  const sources=[{exchanges:exchanges(raw)}]
  const result={session1:{...proof,line:2,observation:'x'},pattern:'A single exchange',shared:'Could this affect both of us?',helpfulSession:1,opening:'o',competingReading:'a',tryInstead:'t',question:'What did you notice?'}
  for(const sample of [{pattern:'.'},{session1:{...proof,line:2,observation:'I said hello.'}},{pattern:'You often ask'},{pattern:'You paused'},{session1:{...proof,line:2,observation:'Pausing to reflect'}},{opening:'This prompted the client to agree'},{question:'How do you decide what to do?'}]){
    const answer=await feedback(sources,async()=>({completion:{choices:[{message:{content:JSON.stringify({...result,...sample})}}]}}))
    const invalid=sample.session1?.observation??Object.values(sample)[0]
    assert.ok(!JSON.stringify(answer).includes(JSON.stringify(invalid)))
  }
})

test('keeps complete exchanges within budget even for five long sessions', async()=>{
  const sources=Array.from({length:5},()=>({exchanges:Array.from({length:12},(_,i)=>({line:i+1,before:'x'.repeat(260),response:'what?',after:'yes'}))}))
  let checked=false
  const generate=async({messages,responseFormat})=>{
    assert.ok(JSON.stringify({messages,responseFormat}).length<=12000)
    const {input}=JSON.parse(messages[1].content)
    for(const [k,v] of Object.entries(input)){
      assert.ok(v.length)
      assert.equal(v[0].therapistYou,'what?')
      assert.equal(v[0].clientAfter,'yes')
      assert.deepEqual(v.map(t=>t.line),responseFormat.json_schema.schema.properties[k].properties.line.enum)
    }
    checked=true
    throw new Error('test complete')
  }
  await assert.rejects(feedback(sources,generate,null,'x'.repeat(600)),/test complete/)
  assert.ok(checked)
})

test('keeps proposals tentative, preserves choice and requires a tentative shared reading',async()=>{
  const sources=[{exchanges:exchanges(raw.replace('Afterwards','Twenty minutes, maybe.'))}]
  const proof={rolesClear:true,move:'What matters?',reply:'Twenty minutes, maybe.'}
  const valid={session1:{...proof,line:2,observation:'They said maybe.'},pattern:'A suggestion.',shared:'Could the question invite a reply that encourages another question?',helpfulSession:1,opening:'Duration remains open.',competingReading:'A different possibility.',tryInstead:'You said maybe.',question:'What did I hear in their reply?'}
  const run=patch=>feedback(sources,async()=>({completion:{choices:[{message:{content:JSON.stringify({...valid,...patch})}}]}}))
  assert.ok((await run({})).pattern.includes(valid.shared))
  await run({pattern:'Their use of maybe leaves the duration and even the plan itself open.'})
  assert.doesNotMatch((await run({pattern:'The plan remains open. They made a firm plan.'})).pattern,/made a firm plan/)
  const proposed=await run({tryInstead:'I can pause here.',session1:{...proof,line:2,observation:'They suggested twenty minutes.'}})
  await run({opening:'It was a possibility, not a firm plan.'})
  assert.equal((await run({opening:'Not a firm plan. They agreed to go.'})).opening,null)
  assert.doesNotMatch(proposed.helpful,/reply includes/)
  assert.match(proposed.evidence[0].after,/maybe/)
  for(const patch of [{pattern:'A concrete self-generated plan.'},{session1:{...proof,line:2,observation:'They agreed to try it.'}},{tryInstead:'Would you like to talk through some options?'},{shared:'You both need to succeed.'}]){
    const answer=await run(patch)
    assert.ok(!JSON.stringify(answer).includes(patch.session1?.observation??Object.values(patch)[0]))
  }
})

test('Zoom double spacing, fragments, explicit roles and version changes',()=>{
  const text=['[00:00:01] Speaker 1: Before','[00:00:02] Speaker 1: more',
    '[00:00:03] Speaker 2: Tell','[00:00:04] Speaker 2: me more',
    '[00:00:05] Speaker 1: After','[00:00:06] Unknown: Other'].join('\r\n\r\n')
  const row={original_transcript:text,id:'z',session_ref:'s',source_version:3}
  assert.throws(()=>feedbackRoles(row,{},[]),e=>e.code==='FEEDBACK_ROLES'&&e.request.speakers.length===3)
  const choice={id:'z',version:3,roles:['Client','Therapist','Exclude']}
  const roles=feedbackRoles(row,{},[choice])
  assert.deepEqual(exchanges(text,roles),[{line:5,time:'00:00:03',before:'Before more',response:'Tell me more',after:'After'}])
  assert.throws(()=>feedbackRoles(row,{},[{...choice,version:2}]),{code:'FEEDBACK_ROLES'})
  assert.throws(()=>exchanges(text.replace('Speaker 2: me more','Unknown: other'),roles),{code:'FEEDBACK_EXCHANGES'})
})

test('rejects reversed, invented, uncertain and mismatched evidence before display',async()=>{
  const sources=[{exchanges:exchanges(raw+'\nTherapist: And now?\nClient: I am unsure.')}]
  const valid={session1:{...proof,line:2,observation:'The client clarified.'},pattern:'The question leaves space.',shared:'Could the reply invite another question?',helpfulSession:1,opening:'A qualification.',competingReading:'A correction.',tryInstead:'What stands out?',question:'How did I respond to their reply?',further:[]}
  const run=patch=>feedback(sources,async()=>({completion:{choices:[{message:{content:JSON.stringify({...valid,...patch})}}]}}))
  assert.equal((await run({})).evidence[0].move,proof.move)
  for(const field of [{rolesClear:false},{move:'Afterwards'},{reply:'What matters?'},{reply:'I am unsure.'},{move:'Invented words'}])
    assert.equal((await run({session1:{...valid.session1,...field}})).fallback,true)
  for(const field of ['pattern','opening','shared','competingReading','question'])
    assert.doesNotMatch(JSON.stringify(await run({[field]:'How does that connect to your past?'})),/your past/)
  const other={rolesClear:true,line:4,move:'And now?',reply:'I am unsure.',reflection:'The short question meets uncertainty.'}
  assert.equal((await run({further:[other]})).moments.length,1)
  assert.equal((await run({further:[{...other,reflection:'You expressed a desire for authenticity.'}]})).moments.length,0)
  assert.equal((await run({further:[{...other,reply:'Afterwards'}]})).moments.length,0)
})
test('does not present first-person client history as a therapist intervention',()=>{
  assert.throws(()=>exchanges(raw.replace('What matters?', 'My partner and I drink together.')),{code:'FEEDBACK_EXCHANGES'})
})

test('retains the first exchange and repairs just the failed observation once',async()=>{
  const sources=[{exchanges:exchanges(raw+'\nTherapist: And now?\nClient: I am unsure.')}]
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  const first={session1:{...proof,line:2,observation:'Your question invited a reply.'},
    further:[{...proof,line:4,reflection:'Wrong anchors.'}]}
  let calls=0,repairs=0,request
  const answer=await feedback(sources,async()=>{
    calls++
    return {...wrap(first),repairFeedback:async options=>{
      request=JSON.parse(options.messages[1].content)
      repairs++
      return wrap({repairs:[{index:0,rolesClear:true,move:'And now?',reply:'I am unsure.',reflection:'You asked about the present. The client remained unsure.'}]})
    }}
  })
  assert.equal(calls,1)
  assert.equal(repairs,1)
  assert.deepEqual(request.exchanges.map(x=>x.therapistYou),['And now?'])
  assert.equal(answer.evidence[0].line,2)
  assert.equal(answer.moments[0].line,4)
  assert.match(answer.pattern,/Your question/)
  const partial=await feedback(sources,async()=>({...wrap(first),repairFeedback:async()=>{throw Error('offline')}}))
  assert.equal(partial.evidence[0].line,2)
  assert.equal(partial.moments.length,0)
})
test('malformed output falls back to original exchanges and disputed roles are never displayed',async()=>{
  const sources=[{exchanges:exchanges(raw)}]
  const fallback=await feedback(sources,async()=>({completion:{choices:[]}}))
  assert.equal(fallback.fallback,true)
  assert.equal(fallback.evidence[0].move,'What matters?')
  assert.equal(fallback.evidence[0].reply,'Afterwards')
  await assert.rejects(feedback(sources,async()=>({completion:{choices:[{message:{content:JSON.stringify({session1:{line:2,rolesClear:false}})}}]}})),{code:'FEEDBACK_UNCERTAIN'})
})

test('fills missing moments in a single repair and hides a duplicate optional paragraph',async()=>{
  const turns=exchanges(raw+'\nTherapist: And now?\nClient: I am unsure.\nTherapist: What else?\nClient: That is all.')
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  const pattern='The question leaves space.'
  let calls=0
  const result=await feedback([{exchanges:turns}],async()=>({
    ...wrap({session1:{...proof,line:2,observation:pattern},pattern,competingReading:pattern,further:[]}),
    repairFeedback:async options=>{
      calls++
      const rows=JSON.parse(options.messages[1].content).exchanges
      return wrap({repairs:rows.map((r,index)=>({index,move:r.therapistYou,reply:r.clientAfter,rolesClear:true,reflection:index?'A closing statement followed.':'The question drew a qualification.'}))})
    }
  }))
  assert.equal(calls,1)
  assert.equal(result.moments.length,2)
  assert.equal(result.alternative,null)
})

test('use server evidence by ID and keep a later reading when the first is unsafe',async()=>{
  const text='Client: It was a long walk.\nTherapist: Did you enjoy the walk?\nClient: I am unsure about that.\nTherapist: What was the hardest stretch?\nClient: I was anxious about crossing the bridge.'
  const sources=[{exchanges:exchanges(text)}]
  const enquiry='What led me to ask about the hardest stretch as the client spoke about the bridge?'
  const result=await feedback(sources,async({responseFormat})=>{
    const props=responseFormat.json_schema.schema.properties.session1.properties
    assert.deepEqual(props.line.enum,[2,4])
    assert.equal(props.move,undefined)
    assert.equal(props.reply,undefined)
    return {completion:{choices:[{message:{content:JSON.stringify({
      session1:{line:2,rolesClear:false,observation:'Do not display.'},
      further:[{line:4,rolesClear:true,reflection:'Your question about the hardest stretch was followed by a concern about the bridge.',enquiry}],
      question:'What did I notice in myself as the client replied?'
    })}}]}}
  })
  assert.equal(result.evidence.length,1)
  assert.equal(result.evidence[0].move,'What was the hardest stretch?')
  assert.equal(result.evidence[0].reply,'I was anxious about crossing the bridge.')
  assert.equal(result.question,enquiry)
  assert.doesNotMatch(JSON.stringify(result),/Do not display/)
})
test('repair uses a bounded index without copying dialogue and omits generic questions',async()=>{
  const result=await feedback([{exchanges:exchanges(raw)}],async()=>({
    completion:{choices:[{message:{content:'{}'}}]},
    repairFeedback:async({responseFormat})=>{
      const fields=responseFormat.json_schema.schema.properties.repairs.items.properties
      assert.equal(fields.reply,undefined)
      assert.deepEqual(fields.index.enum,[0])
      return {completion:{choices:[{message:{content:JSON.stringify({repairs:[
        {index:0,rolesClear:true,reflection:'The client refers to afterwards.',enquiry:'What did I notice in myself as the client replied?'}
      ]})}}]}}
    }
  }))
  assert.equal(result.evidence[0].reply,'Afterwards')
  assert.equal(result.question,null)
  assert.match(result.pattern,/afterwards/)
})

test('synthesis needs two supported moments and optional material stays with the main reply',async()=>{
  const text='Client: We travelled together.\nTherapist: You mentioned the station.\nClient: I guess the platform was crowded.\nTherapist: What about the return journey?\nClient: The carriage was almost empty.'
  const sources=[{exchanges:exchanges(text)}]
  const run=patch=>feedback(sources,async()=>({completion:{choices:[{message:{content:JSON.stringify({
    session1:{line:2,rolesClear:true,observation:'I offered the station as a starting point.'},
    further:[{line:4,rolesClear:true,reflection:'I redirected attention to the return journey, as I had suggested.'}],
    overviewLines:[2,4],pattern:'You asked about the station and the return journey. The client distinguished the crowded platform from the empty carriage.',
    competingReading:'The client may have felt misunderstood about the platform.',
    tryInstead:'What does the carriage mean to you?',...patch
  })}}]}}))
  const review=await run({})
  assert.equal(review.overview,true)
  assert.match(review.evidence[0].observation,/^You offered/)
  assert.match(review.moments[0].reflection,/^You redirected/)
  assert.doesNotMatch(JSON.stringify(review),/reply includes/)
  assert.equal(review.alternative,null)
  assert.equal(review.tryInstead,null)
  const partial=await run({overviewLines:[2,99],tryInstead:'What stands out about that crowded platform?'})
  assert.ok(!partial.overview)
  assert.equal(partial.moments.length,1)
  assert.match(partial.tryInstead,/crowded platform/)
  assert.equal(partial.pattern,partial.evidence[0].observation)
})

test('overview follows correction and only receives accepted readings even after losing the primary',async()=>{
  const text='Client: A quiet day.\nTherapist: What changed?\nClient: I walked to school.\nTherapist: Which route?\nClient: The road beside the river.\nTherapist: And after that?\nClient: The station was busy.'
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  const events=[]
  const answer=await feedback([{exchanges:exchanges(text)}],async({responseFormat})=>{
    assert.equal(responseFormat.json_schema.schema.properties.pattern,undefined)
    return {...wrap({
      session1:{line:2,rolesClear:false,observation:'Disputed speaker'},
      further:[
        {line:4,rolesClear:true,reflection:'I asked about the route. The client named the river.'},
        {line:6,rolesClear:true,reflection:'You described your childhood at the station.'}
      ]}),
      repairFeedback:async({messages})=>{
        const entries=JSON.parse(messages[1].content).exchanges
        events.push(entries[0].rewrite)
        return wrap({repairs:[{index:0,rolesClear:true,reflection:'Your curiosity about what followed brought the busy station into the conversation.'}]})
      },
      synthesiseFeedback:async({messages})=>{
        events.push(JSON.parse(messages[1].content).map(t=>t.line))
        return wrap({overviewLines:[4,6],pattern:'You might notice how your curiosity about the route and the station invited different details.',question:''})
      }}
  })
  assert.deepEqual(events,['You described your childhood at the station.',[4,6]])
  assert.match(answer.evidence[0].observation,/You asked/)
  assert.equal(answer.overview,true)
  assert.doesNotMatch(JSON.stringify(answer),/childhood|Disputed/)
})
test('unavailable synthesis leaves both observations intact',async()=>{
  const sources=[{exchanges:exchanges(raw+'\nTherapist: And now?\nClient: I am unsure.')}]
  const reply={session1:{line:2,rolesClear:true,observation:'Your framing left space for the reply.'},
    further:[{line:4,rolesClear:true,reflection:'You might notice what happened between you.'}]}
  const out=await feedback(sources,async()=>({completion:{choices:[{message:{content:JSON.stringify(reply)}}]},
    synthesiseFeedback:async()=>{throw Error('timeout')}}))
  assert.equal(out.moments.length,1)
  assert.equal(out.pattern,reply.session1.observation)
})

test('retain reciprocal insight independently, with chronological links and enquiry from either moment',async()=>{
  const text='Client: A quiet day.\nTherapist: What about the station?\nClient: I walked to school.\nTherapist: Which route?\nClient: The road beside the river.'
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  let sequence
  const answer=await feedback([{exchanges:exchanges(text)}],async()=>({
    ...wrap({session1:{line:4,rolesClear:true,observation:'You asked about the route and You followed the reply.'},
      further:[{line:2,rolesClear:true,reflection:'You named the station and the client spoke of school.'}]}),
    synthesiseFeedback:async({messages})=>{
      sequence=JSON.parse(messages[1].content)
      return wrap({overviewLines:[2,4],pattern:'I felt anxious about school and the river.',
        reciprocal:'Your question about the station might invite a different story. The mention of school might draw you towards the route.',
        question:'What drew me towards asking about the station?'})
    }
  }))
  assert.deepEqual(sequence.map(t=>t.line),[2,4])
  assert.equal(sequence[0].nextLine,4)
  assert.equal(answer.overview,true)
  assert.match(answer.pattern,/draw you towards/)
  assert.doesNotMatch(answer.pattern,/anxious/)
  assert.match(answer.question,/station/)
  assert.match(answer.evidence[0].observation,/and you followed/)
})
test('brief assent cannot support a claim of acceptance',async()=>{
  const source=exchanges('Client: I like reading.\nTherapist: Could it be a ritual?\nClient: Yeah, I guess. I read on holiday.')
  const result=await feedback([{exchanges:source}],async()=>({completion:{choices:[{message:{content:JSON.stringify({
    session1:{line:2,rolesClear:true,observation:'The client accepted the idea of a ritual.'}
  })}}]}}))
  assert.equal(result.fallback,true)
})

test('contextual judgement allows natural language, repairs the overview and derives supervision from it',async()=>{
  const text='Client: A quiet day.\nTherapist: What about school?\nClient: I walked to school.\nTherapist: Which route?\nClient: The road beside the river.'
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  const calls=[]
  const result=await feedback([{exchanges:exchanges(text)}],async()=>({
    ...wrap({session1:{line:2,rolesClear:true,observation:'You lingered over school.'},further:[{line:4,rolesClear:true,reflection:'You circled back to the route.'}]}),
    evaluatePractice:async({messages})=>{
      const items=JSON.parse(messages[1].content)
      calls.push(items.length)
      return wrap({decisions:items.map(x=>({id:x.id,verdict:'supported',final:x.draft})),overviewDraft:'First reading'})
    },
    synthesiseFeedback:async()=>{calls.push('overview');return wrap({supported:false,indices:[0,1],overview:'Unsafe reading'})},
    repairOverview:async()=>{calls.push('repair');return wrap({supported:true,indices:[0,1],overview:'You lingered over school and circled back to the route. The river gave the conversation a new direction.',question:'What drew me back to the route?'})}
  }))
  assert.deepEqual(calls,[2,'overview','repair'])
  assert.equal(result.overview,true)
  assert.match(result.pattern,/circled back/)
  assert.match(result.question,/route/)
  assert.doesNotMatch(JSON.stringify(result),/Unsafe reading/)
})
test('unreviewed or misattributed text never reaches the therapist',async()=>{
  const sources=[{exchanges:exchanges(raw)}]
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  for(const candidate of [null,'Your mother asked what matters.', 'You said “invented quote”.']){
    const result=await feedback(sources,async()=>({
      ...wrap({session1:{line:2,rolesClear:true,observation:'Unchecked draft'}}),
      evaluatePractice:async({messages})=>{
        if(!candidate)throw Error('offline')
        return wrap({decisions:[{id:JSON.parse(messages[1].content)[0].id,verdict:'supported',final:candidate}]})
      }
    }))
    assert.equal(result.fallback,true)
    assert.doesNotMatch(JSON.stringify(result),/Unchecked draft|Your mother|invented quote/)
  }
})

test('depth pass preserves the preceding strand, repairs an unrelated reading and asks about therapist investment',async()=>{
  const text='Client: I was exhausted.\nTherapist: What helped?\nClient: I wanted rest but felt guilty for needing it.\nTherapist: How did you find rest?\nClient: I went walking alone.'
  const source={exchanges:exchanges(text),perspective:{thread:'offering solutions',counterexample:'walking'}}
  const wrap=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
  const draft={supported:true,indices:[0,1],focus:1,
    overview:'You asked what helped and took up rest. The client named walking while the guilt was left open.',
    otherReading:'The ocean might have felt peaceful.',challenge:'What remained unspoken between you?',
    question:'What might I hope to offer by asking about rest?'}
  let items,repairs=0
  const result=await feedback([source],async()=>({
    ...wrap({session1:{line:2,rolesClear:true,observation:'You asked what helped.'},further:[{line:4,rolesClear:true,reflection:'You asked about rest.'}]}),
    evaluatePractice:async req=>wrap({decisions:JSON.parse(req.messages[1].content).map(t=>({id:t.id,verdict:'supported',final:t.draft}))}),
    synthesiseFeedback:async req=>{items=JSON.parse(req.messages[1].content).items;return wrap(draft)},
    repairOverview:async()=>{repairs++;return wrap({...draft,otherReading:'Perhaps asking about rest let the client describe walking alone without having to defend it.'})}
  }))
  assert.match(items[1].before,/felt guilty/)
  assert.equal(items[0].replyRepeatedAt,1)
  assert.equal(repairs,1)
  assert.match(result.pattern,/without having to defend it/)
  assert.doesNotMatch(result.pattern,/ocean/)
  assert.equal(result.question,draft.question)
})


const conversation=()=>{
  const text='Client: A quiet day.\nTherapist: What about school?\nClient: I walked to school.\nTherapist: Which route?\nClient: The road beside the river.'
  return {exchanges:exchanges(text),dialogue:[[1,'C','start '.repeat(1900)],[2,'T','What about school?'],[3,'C','I walked to school.'],[4,'T','Which route?'],[5,'C','The road beside the river.']]}
}
const response=value=>({completion:{choices:[{message:{content:JSON.stringify(value)}}]}})
const engine=(conflicts=[],inspect=()=>{},extra={})=>async req=>{
  const scan=r=>response({conflicts:conflicts.map(c=>typeof c==='number'?{line:c,whole:true,uncertain:[]}:c).filter(c=>JSON.parse(r.messages[1].content).some(row=>row?.[0]===c.line))})
  assert.equal(req.promptVersion,'practice-feedback-v22')
  return {...scan(req),readSection:async r=>scan(r),writePractice:async request=>{
    inspect(JSON.parse(request.messages[1].content))
    return response({reflection:'You asked about school. The client named a route.',question:'What drew me towards the route?',
      moments:[{line:4,observation:'You asked about the route.'},{line:2,observation:'You asked about school.'},{line:2,observation:'Repeated.'},{line:99,observation:'Unknown.'}],...extra})
  }}
}
test('one writing pass sees first and last turns, preserves prose and binds unique server evidence',async()=>{
  let calls=0
  const out=await wholeSession(conversation(),engine([],({dialogue,exchanges})=>{
    assert.deepEqual(exchanges,[{before:1,intervention:2,reply:3},{before:3,intervention:4,reply:5}])
    calls++
    assert.deepEqual(dialogue,conversation().dialogue)
  }),'test','',async()=>{})
  assert.equal(calls,1)
  assert.equal(out.pattern,'You asked about school. The client named a route.')
  assert.deepEqual([...out.evidence,...out.moments].map(m=>m.line),[2,4])
  assert.equal(out.evidence[0].reply,'I walked to school.')
})
test('identity disputes are removed before writing and cannot supply evidence',async()=>{
  const out=await wholeSession(conversation(),engine([1],({dialogue,exchanges})=>{assert.equal(dialogue[0],null);assert.deepEqual(exchanges,[{before:3,intervention:4,reply:5}])}),'test','',async()=>{})
  assert.deepEqual(out.evidence.map(m=>m.line),[4])
  assert.equal(out.moments.length,0)
  await assert.rejects(wholeSession(conversation(),engine([3]),'test','',async()=>{}),{code:'FEEDBACK_UNCERTAIN'})
})
test('no silent fallback to a single observation or reversed speaker disclosure',async()=>{
  for(const extra of [{reflection:''},{question:''},{reflection:'You described your childhood.'},{moments:[{line:2,observation:''}]}])
    await assert.rejects(wholeSession(conversation(),engine([],undefined,extra),'test','',async()=>{}))
  const source=conversation()
  source.exchanges[0].time='00:39:40'
  source.exchanges[1].time='00:22:38'
  await assert.rejects(wholeSession(source,()=>assert.fail()),{code:'FEEDBACK_EXCHANGES'})
})

test('long exchanges are eligible without clipping',async()=>{
  const text='The road wound beside the river. '.repeat(120)
  const rows=exchanges('Client: A quiet day.\nTherapist: What did you see?\nClient: '+text)
  assert.equal(rows[0].after,text.trim())
})
test('mixed turn keeps source span, hides doubtful words and leaves wider context intact',async()=>{
  const source=conversation()
  source.dialogue[1][2]='What about school? Mixed voice.'
  source.exchanges[0].response=source.dialogue[1][2]
  const out=await wholeSession(source,engine([{line:2,whole:false,uncertain:[1]}],body=>{
    assert.doesNotMatch(JSON.stringify(body),/Mixed voice/)
    assert.equal(body.exchanges[0].visible[1],'What about school? […]')
  }),'test','',async()=>{})
  assert.equal(out.evidence[0].move,'What about school? […]')
  assert.doesNotMatch(JSON.stringify(out),/Mixed voice/)
})
test('reliable context outside link choices remains available without creating an excerpt',async()=>{
  const source=conversation()
  source.exchanges.shift()
  const out=await wholeSession(source,engine([],body=>{
    assert.equal(body.dialogue[1][2],'What about school?')
    assert.deepEqual(body.exchanges.map(x=>x.intervention),[4])
  }),'test','',async()=>{})
  assert.equal(out.evidence[0].line,4)
})

test('only trailing evidence references are stripped from supervision',async()=>{
  const src=conversation()
  src.dialogue[3][0]=1711
  src.exchanges[1].line=1711
  for(const [suffix,expected] of [[' at 1711',''],[' at 1990',' at 1990']]){
    const out=await wholeSession(src,engine([],undefined,{question:'What did I notice in myself'+suffix+'?'}),'test','',async()=>{})
    assert.equal(out.question,'What did I notice in myself'+expected+'?')
  }
})

test('series isolates repeated line numbers, timestamps and sources in one writing pass',async()=>{
  for(const n of [2,3,5]){
    const sources=Array.from({length:n},(_,i)=>{
      const s=conversation()
      s.date='day'+i
      s.dialogue[0][2]='A quiet day.'
      s.exchanges[0].time='00:01:00'
      s.exchanges[1].time='00:03:00'
      return s
    })
    let calls=0
    const run=wrong=>reviewSeries(sources,async req=>{
      assert.equal(req.promptVersion,'practice-feedback-v22')
      const scan=response({conflicts:[]})
      return {...scan,readSection:async()=>scan,writePractice:async request=>{
        calls++
        const {meetings,dialogue,challenge}=JSON.parse(request.messages[1].content)
        assert.equal(challenge,'Consider the change')
        assert.equal(meetings.length,n)
        assert.equal(dialogue.filter(r=>!r).length,n-1)
        const moments={}
        const schema=request.responseFormat.json_schema.schema.properties.moments.properties
        for(const [i,{meeting,first,last}] of meetings.entries()){
          const ids=schema[meeting].properties.line.enum
          assert.ok(ids.every(id=>id>=first&&id<=last))
          moments[meeting]={line:wrong&&i===1?2:ids[0],observation:'A reply '+i}
        }
        return response({reflection:'A recurring exchange.',question:'What changed for me?',moments})
      }}
    },'test','Consider the change',async()=>{})
    const out=await run(false)
    assert.equal(calls,1)
    assert.deepEqual(out.evidence.map(t=>[t.date,t.line]),sources.map(s=>[s.date,2]))
    await assert.rejects(run(true),{code:'PRACTICE_EVIDENCE'})
  }
})

test('long histories share the context budget without attaching adjacent meetings',async()=>{
  const sources=Array.from({length:5},(_,i)=>{
    const s=conversation()
    s.date='day'+i
    s.dialogue.push([6,'C','Unlinked text. '.repeat(4000)])
    return s
  })
  let sections=0
  const scan=()=>{sections++;return response({conflicts:[]})}
  const out=await reviewSeries(sources,async()=>({...scan(),readSection:scan,writePractice:async req=>{
    const {meetings,dialogue,exchanges}=JSON.parse(req.messages[1].content)
    assert.equal(meetings.length,5)
    assert.ok(meetings.every(m=>m.excerpted))
    assert.ok(sections<=16)
    assert.ok(JSON.stringify(req).length<200000)
    assert.equal(exchanges.length,10)
    assert.ok(dialogue.includes(null))
    return response({reflection:'Across these conversations.',question:'What was I hoping for?',
      moments:Object.fromEntries(meetings.map(m=>[m.meeting,{line:m.first+1,observation:'A reply.'}]))})
  }}),'test','',async()=>{})
  assert.equal(out.evidence.length,5)
})
