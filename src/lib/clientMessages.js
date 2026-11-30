import { supabase } from './supabase.js';

export async function listClientMessages(clientId) {
  const rows = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const {data,error} = await supabase.from('client_messages')
      .select('id,received_on,session_id,preview')
      .eq('client_id',clientId).order('received_on',{ascending:false}).order('id').range(offset,offset+pageSize-1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
export async function reflectOnClientMessage(clientId,messageId) {
  const {data} = await supabase.auth.getSession();
  const response = await fetch('/api/ai/client-message-reflection',{
    method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+data.session.access_token},
    body:JSON.stringify({clientId,messageId})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not prepare a reflection.');
  return result.reflections;
}
