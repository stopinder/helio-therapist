// We use a dynamic import or require-style check to avoid top-level side effects during testing
// if supabase is not initialized.
let supabase;

const EMPTY_WORKSPACE_REFLECTION = Object.freeze({
  stoodOut: '',
  emotionalResponse: '',
  countertransference: '',
  uncertainties: '',
  supervisionQuestions: '',
  nextSession: ''
});

const EMPTY_REFLECTIVE_MAP = Object.freeze({
  innerPosition: '',
  protectiveIntention: '',
  trigger: '',
  impact: '',
  spaceCreated: '',
  supervisionQuestion: ''
});

async function getClient(supabaseClient) {
  if (!supabaseClient && !supabase) {
    const module = await import('./supabase.js');
    supabase = module.supabase;
  }
  const client = supabaseClient || supabase;
  if (!client) throw new Error('Supabase client not initialized');
  return client;
}

export function emptyWorkspaceReflection() {
  return { ...EMPTY_WORKSPACE_REFLECTION };
}

export function emptyReflectiveMap() {
  return { ...EMPTY_REFLECTIVE_MAP };
}

export function normalizeReflectiveMap(content) {
  const source = content && typeof content === 'object' && !Array.isArray(content) ? content : {};
  return Object.fromEntries(
    Object.keys(EMPTY_REFLECTIVE_MAP).map(key => [key, typeof source[key] === 'string' ? source[key] : ''])
  );
}

export function normalizeWorkspaceReflection(content) {
  const source = content && typeof content === 'object' && !Array.isArray(content) ? content : {};
  const normalized = Object.fromEntries(
    Object.keys(EMPTY_WORKSPACE_REFLECTION).map(key => [key, typeof source[key] === 'string' ? source[key] : ''])
  );
  if (source.reflectiveMap) normalized.reflectiveMap = normalizeReflectiveMap(source.reflectiveMap);
  if (['quick_capture','ask_helios'].includes(source.captureSource)) normalized.captureSource = source.captureSource;
  if (source.quickCaptureState === 'captured' || source.quickCaptureState === 'developed') normalized.quickCaptureState = source.quickCaptureState;
  return normalized;
}

export function workspaceReflectionBody(content) {
  const reflection = normalizeWorkspaceReflection(content);
  return Object.keys(EMPTY_WORKSPACE_REFLECTION)
    .map(key => reflection[key])
    .map(value => value.trim())
    .filter(Boolean)
    .join('\n\n');
}

export async function createQuickReflection({ supabaseClient, body, clientId = null, sessionId = null, guidedPractice = null }) {
  const client = await getClient(supabaseClient);
  const text = String(body || '').trim();
  if (!text) throw new Error('Write or dictate a reflection before saving');
  if (text.length > 20000) throw new Error('Reflection is too long');
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await client
    .from('private_reflections')
    .insert({
      user_id: user.id,
      body: text,
      client_id: clientId || null,
      session_ref: sessionId || null,
      workspace_content: guidedPractice ? { captureSource: 'practice_reflection', guidedPractice } : { captureSource: 'quick_capture', quickCaptureState: 'captured' }
    })
    .select()
    .single();
  if (error) throw new Error(error.message || 'Could not save quick reflection');
  return data;
}

export function isCapturedThought(reflection) {
  return reflection?.workspace_content?.captureSource === 'quick_capture'
    && reflection?.workspace_content?.quickCaptureState === 'captured';
}

export async function developQuickReflection({
  supabaseClient,
  reflectionId,
  body,
  theme = '',
  mapping = {},
  includedInSupervision = false
}) {
  const client = await getClient(supabaseClient);
  const text = String(body || '').trim();
  if (!text) throw new Error('Write a reflection before saving');
  if (text.length > 20000) throw new Error('Reflection is too long');
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: existing, error: fetchError } = await client
    .from('private_reflections')
    .select('id, workspace_content')
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .single();
  if (fetchError || !existing) throw new Error('Could not load captured thought');

  const workspaceContent = existing.workspace_content && typeof existing.workspace_content === 'object' && !Array.isArray(existing.workspace_content)
    ? existing.workspace_content
    : {};
  const nextWorkspaceContent = {
    ...workspaceContent,
    captureSource: 'quick_capture',
    quickCaptureState: 'developed',
    reflectiveMap: normalizeReflectiveMap(mapping)
  };

  const { data, error } = await client
    .from('private_reflections')
    .update({
      body: text,
      theme: String(theme || '').trim(),
      included_in_supervision: Boolean(includedInSupervision),
      workspace_content: nextWorkspaceContent,
      updated_at: new Date().toISOString()
    })
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .select('*, clients ( id, display_name )')
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not develop this reflection');
  return data;
}

export async function saveReflectionMapping({ supabaseClient, reflectionId, mapping }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: existing, error: fetchError } = await client
    .from('private_reflections')
    .select('id, workspace_content')
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .single();
  if (fetchError || !existing) throw new Error('Could not load reflection mapping');

  const workspaceContent = existing.workspace_content && typeof existing.workspace_content === 'object' && !Array.isArray(existing.workspace_content)
    ? existing.workspace_content
    : {};
  const nextWorkspaceContent = {
    ...workspaceContent,
    reflectiveMap: normalizeReflectiveMap(mapping)
  };

  const { data, error } = await client
    .from('private_reflections')
    .update({ workspace_content: nextWorkspaceContent, updated_at: new Date().toISOString() })
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .select()
    .single();
  if (error) throw new Error(error.message || 'Could not save reflection mapping');
  return data;
}

export async function createSupervisionReflection({ supabaseClient, clientId, sessionId, body, supervisionQuestion, theme = '', urgency = 'normal' }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await client.from('private_reflections').insert({ user_id: user.id, client_id: clientId, session_ref: sessionId, body, supervision_question: supervisionQuestion, theme, urgency, included_in_supervision: true }).select().single();
  if (error) { console.error('[Reflections] Create error:', error); throw new Error(error.message || 'Could not create supervision reflection'); }
  return data;
}

export async function getPrivateReflection({ supabaseClient, clientId, sessionId }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await client.from('private_reflections').select('*').eq('user_id', user.id).eq('client_id', clientId).eq('session_ref', sessionId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) { console.error('[Reflections] Fetch error:', error); throw new Error(error.message || 'Could not fetch private reflection'); }
  return data;
}

export async function upsertPrivateReflection({ supabaseClient, clientId, sessionId, body, workspaceContent }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const existing = await getPrivateReflection({ supabaseClient: client, clientId, sessionId });
  const normalizedWorkspaceContent = workspaceContent === undefined ? undefined : normalizeWorkspaceReflection(workspaceContent);
  if (existing) {
    const updates = { body, updated_at: new Date().toISOString() };
    if (normalizedWorkspaceContent !== undefined) updates.workspace_content = normalizedWorkspaceContent;
    const { data, error } = await client.from('private_reflections').update(updates).eq('id', existing.id).eq('user_id', user.id).select().single();
    if (error) { console.error('[Reflections] Update error:', error); throw new Error(error.message || 'Could not update private reflection'); }
    return data;
  }
  const insert = { user_id: user.id, client_id: clientId, session_ref: sessionId, body };
  if (normalizedWorkspaceContent !== undefined) insert.workspace_content = normalizedWorkspaceContent;
  const { data, error } = await client.from('private_reflections').insert(insert).select().single();
  if (error) { console.error('[Reflections] Insert error:', error); throw new Error(error.message || 'Could not create private reflection'); }
  return data;
}

export async function getAllPrivateReflections({ supabaseClient, offset = 0, limit = 20 }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await client.from('private_reflections').select(`*, clients ( id, display_name )`).eq('user_id', user.id).order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (error) { console.error('[Reflections] Fetch all error:', error); throw new Error('Could not fetch reflections'); }
  return data;
}

export async function setReflectionSupervisionSelection({ supabaseClient, reflectionId, included }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await client.from('private_reflections').update({ included_in_supervision: included }).eq('id', reflectionId).eq('user_id', user.id).select().single();
  if (error) { console.error('[Reflections] Selection update error:', error); throw new Error('Could not update supervision selection'); }
  return data;
}

export async function updatePrivateReflectionBody({ supabaseClient, reflectionId, body }) {
  const client = await getClient(supabaseClient);
  const text = String(body || '').trim();
  if (!text) throw new Error('Write a reflection before saving, or delete it instead');
  if (text.length > 20000) throw new Error('Reflection is too long');
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: existing, error: fetchError } = await client
    .from('private_reflections')
    .select('id, client_id, session_ref, workspace_content')
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .single();
  if (fetchError || !existing) throw new Error('Could not load reflection');
  if (existing.client_id || existing.session_ref || existing.workspace_content?.captureSource === 'practice_reflection') {
    throw new Error('This reflection must be edited in its original reflective workspace');
  }

  const { data, error } = await client
    .from('private_reflections')
    .update({ body: text, updated_at: new Date().toISOString() })
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .select()
    .single();
  if (error || !data) throw new Error('Could not update reflection');
  return data;
}

export async function deletePrivateReflection({ supabaseClient, reflectionId }) {
  const client = await getClient(supabaseClient);
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await client
    .from('private_reflections')
    .delete()
    .eq('id', reflectionId)
    .eq('user_id', user.id)
    .select('id')
    .single();
  if (error || !data) throw new Error('Could not delete reflection');
  return data;
}

export async function practiceHistory({clientId, supabaseClient} = {}) {
  const db = await getClient(supabaseClient)
  const { data: { user } } = await db.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const rows = []
  for (let start=0;;start+=100) {
    let query = db.from('private_reflections')
      .select('id,client_id,created_at,body,workspace_content,supervision_question,included_in_supervision,clients(display_name)')
      .eq('user_id',user.id)
    if (clientId) query = query.eq('client_id',clientId)
    const {data,error} = await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+99)
    if (error) throw error
    rows.push(...data)
    if (data.length < 100) return rows
  }
}
