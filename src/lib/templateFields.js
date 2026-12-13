import {readFooter} from './therapistFooter.js'

export function fieldValues(client={},profile={},date=new Date()){
  const {credentials,number,body}=readFooter(profile.footer)
  return {
    'client name':client.display_name || client.name,
    'client reference':client.reference,
    'client email':client.email,
    'client address':client.address,
    'therapist name':profile.fullName,
    'professional title':profile.professionalTitle,
    credentials,
    'registration body':body,
    'registration number':number,
    'therapist email':profile.email,
    'practice name':profile.practiceName,
    'practice address':profile.address,
    date:date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})
  }
}

// Fields can span multiple adjacent text nodes if part of the name is bold.
// Match the whole run, keeping the style at the start of each replacement.
function transform(form,pattern,resolve){
  const replace=text=>text.replace(pattern,resolve)
  function run(nodes){
    const text=nodes.map(n=>n.text).join('')
    const parts=nodes.map(()=>[])
    let index=0,start=0,cursor=0
    function advance(end,copy){
      while(cursor<end){
        const node=nodes[index]
        const stop=Math.min(end,start+node.text.length)
        if(copy)parts[index].push(node.text.slice(cursor-start,stop-start))
        cursor=stop
        if(cursor===start+node.text.length){index++;start=cursor}
      }
    }
    for(const match of text.matchAll(pattern)){
      advance(match.index,true)
      parts[index].push(resolve(match[0]))
      advance(match.index+match[0].length,false)
    }
    advance(text.length,true)
    return nodes.map((node,i)=>({...node,text:parts[i].join('')})).filter(n=>n.text)
  }
  function visit(node){
    if(!node?.content)return node
    const content=[]
    let pending=[]
    for(const child of node.content){
      if(child.type==='text')pending.push(child)
      else{
        content.push(...run(pending),visit(child))
        pending=[]
      }
    }
    return {...node,content:content.concat(run(pending))}
  }
  const page={...form.page}
  for(const key of ['header','heading','details','footer']){
    if(typeof page[key]==='string' && !(key==='footer' && page.linkedFooter))page[key]=replace(page[key])
  }
  return {body:replace(form.body || ''),richContent:visit(form.richContent),page}
}
export function populate(form,client,profile){
  const values=fieldValues(client,profile)
  return transform(form,/\[[^[\]\n]+\]/g,token=>{
    const key=token.slice(1,-1).trim()
    const field=key==='Name'?'therapist name':key==='name'?'client name':key.toLowerCase()
    return Object.hasOwn(values,field) && values[field]?.trim() || token
  })
}
export function reusable(form,client,profile){
  const fields=Object.entries(fieldValues(client,profile))
    .filter(([key,v])=>v?.trim() && (key.startsWith('client ') || key==='therapist name' || key==='date'))
    .sort((a,b)=>b[1].length-a[1].length)
  const names=new Map(fields.map(([key,value])=>[value.trim().toLowerCase(),key]))
  const escaped=[...names.keys()].map(value=>value.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&'))
  const pattern=new RegExp('\\[[^\\[\\]\\n]+\\]|(?<![\\p{L}\\p{N}])(?:'+escaped.join('|')+')(?![\\p{L}\\p{N}])','giu')
  return transform({...form,page:{...form.page,details:''}},pattern,text=>{
    const field=names.get(text.toLowerCase())
    return field?'['+field+']':text
  })
}
