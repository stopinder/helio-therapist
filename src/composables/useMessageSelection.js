import {computed,ref,watch} from 'vue'
import {listClientMessages} from '../lib/clientMessages.js'

export function useMessageSelection(clientId,scope,savedSources,dates){
  const rows=ref([]),busy=ref(false),error=ref(''),manual=ref(null),reload=ref(0)
  watch([clientId,reload],async ([id],_,onCleanup)=>{
    let current=true
    onCleanup(()=>{current=false})
    rows.value=[];error.value='';busy.value=!!id
    if(!id)return
    try{const messages=await listClientMessages(id);if(current)rows.value=messages}
    catch{if(current)error.value='Could not load client messages.'}
    finally{if(current)busy.value=false}
  },{immediate:true})
  watch([clientId,scope,()=>savedSources()?.map(s=>s.id).join(',')],()=>{manual.value=null},{flush:'sync'})
  const available=computed(()=>{
    const {start,end,sessions}=dates()
    return rows.value.filter(row=>sessions.includes(row.session_id) ||
      ((!start || row.received_on>=start) && (!end || row.received_on<=end)) ||
      savedSources()?.some(s=>s.messageId===row.id))
  })
  const ids=computed({
    get(){
      if(manual.value)return manual.value.filter(id=>available.value.some(row=>row.id===id))
      const saved=savedSources()
      if(saved)return saved.filter(s=>s.kind==='client_message').map(s=>s.messageId)
      return available.value.filter(row=>row.session_id && dates().sessions.includes(row.session_id)).map(row=>row.id)
    },
    set(value){manual.value=value}
  })
  return {available,busy,error,ids,retry:()=>{reload.value++}}
}
