const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function readMessageSources(db, userId, clientId, ids = []) {
  if (!Array.isArray(ids) || ids.length > 30 || ids.some(id => typeof id !== 'string' || !uuid.test(id))) {
    throw Object.assign(new Error('Choose up to 30 client messages.'), {status:400, code:'INVALID_MESSAGES'});
  }
  if (!ids.length) return [];
  const unique = [...new Set(ids)];
  const {data, error} = await db.from('client_messages').select('id,received_on,body')
    .eq('user_id', userId).eq('client_id', clientId).in('id', unique).order('received_on').order('id');
  if (error) throw error;
  if (data.length !== unique.length) throw Object.assign(new Error('A selected client message is unavailable. Reopen the source selector.'), {status:409, code:'INVALID_MESSAGES'});
  if (data.reduce((size, row) => size + row.body.length, 0) > 80000) throw Object.assign(new Error('Select fewer messages for this draft (80,000 characters total).'), {status:422, code:'INVALID_MESSAGES'});
  return data.map(row => ({id:'message:'+row.id, messageId:row.id, kind:'client_message', receivedOn:row.received_on, body:row.body}));
}
export function messageManifest(messages) {
  return messages.map(({id,messageId,kind,receivedOn}) => ({id,messageId,kind,receivedOn}));
}
