import { supabase } from './supabase.js'
import { withSessionRecovery } from './api.js'

const clientSelect = 'id, user_id, display_name, preferred_name, date_of_birth, phone, email, address, gp_details, emergency_contact, notes, reference, current_focus, preferred_summary_lens, archived, archived_at, created_at, updated_at'

export async function getClient({ clientId }) {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await withSessionRecovery(() => supabase.from('clients').select(clientSelect).eq('id', clientId).single())
  if (error) throw new Error(error.message || 'Client not found')
  return { ...data, name: data.display_name, note: data.current_focus }
}

export async function getCurrentTherapistLabel() {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data: { user }, error } = await withSessionRecovery(() => supabase.auth.getUser())
  if (error || !user) return 'Current therapist'
  const metadata = user.user_metadata || {}
  return metadata.full_name || metadata.name || user.email || 'Current therapist'
}

export async function getTimelineEvents({ clientId }) {
  const { authenticatedFetch } = await import('./api.js')
  const fetchResponse = await authenticatedFetch(`/api/client-timeline?clientId=${encodeURIComponent(clientId)}`)
  const data = await fetchResponse.json()
  if (!fetchResponse.ok) throw new Error(data.error || 'Failed to load timeline')
  return data.events || []
}

async function requireUser(action) {
  const { data: { user }, error } = await withSessionRecovery(() => supabase.auth.getUser())
  if (error || !user) throw new Error(`You must be signed in to ${action}`)
  return user
}

export async function updateClient({ clientId, ...updates }) {
  if (!supabase) throw new Error('Supabase is not configured')
  const user = await requireUser('update a client')
  const { data, error } = await withSessionRecovery(() => supabase.from('clients').update({
    display_name: updates.name,
    preferred_name: updates.preferred_name || null,
    date_of_birth: updates.date_of_birth || null,
    phone: updates.phone || null,
    email: updates.email || null,
    address: updates.address || null,
    gp_details: updates.gp_details || null,
    emergency_contact: updates.emergency_contact || null,
    notes: updates.notes || null,
    current_focus: updates.note || '',
    updated_at: new Date().toISOString()
  }).eq('id', clientId).eq('user_id', user.id).select(clientSelect).single())
  if (error) throw new Error(error.message || 'Failed to update client')
  return { ...data, name: data.display_name, note: data.current_focus }
}

export async function updateClientFocus({ clientId, note }) {
  if (!supabase) throw new Error('Supabase is not configured')
  const user = await requireUser('update a client')
  const { data, error } = await withSessionRecovery(() => supabase.from('clients').update({
    current_focus: String(note || '').trim(),
    updated_at: new Date().toISOString()
  }).eq('id', clientId).eq('user_id', user.id).select(clientSelect).single())
  if (error) throw new Error(error.message || 'Failed to update current focus')
  return { ...data, name: data.display_name, note: data.current_focus }
}

export async function updateClientSummaryPreference({ clientId, lens }) {
  if (!supabase) throw new Error('Supabase is not configured')
  const allowed = new Set(['clinical', 'general', 'integrative', 'gentle_cbt', 'internal_family_systems', 'transactional_analysis'])
  if (!allowed.has(lens)) throw new Error('Choose a valid summary approach')
  const user = await requireUser('update a client summary preference')
  const { data, error } = await withSessionRecovery(() => supabase.from('clients').update({
    preferred_summary_lens: lens,
    updated_at: new Date().toISOString()
  }).eq('id', clientId).eq('user_id', user.id).select(clientSelect).single())
  if (error) throw new Error(error.message || 'Failed to save summary approach')
  return { ...data, name: data.display_name, note: data.current_focus }
}

export async function setClientArchived({ clientId, archived, allowOpenSession = false }) {
  if (!supabase) throw new Error('Supabase is not configured')
  const user = await requireUser(archived ? 'archive a client' : 'restore a client')
  if (archived && allowOpenSession !== true) {
    const { data: openSession, error: sessionError } = await withSessionRecovery(() => supabase
      .from('sessions').select('id').eq('client_id', clientId).eq('user_id', user.id).eq('status', 'in_progress').limit(1).maybeSingle())
    if (sessionError) throw sessionError
    if (openSession) {
      throw Object.assign(new Error('Finish the open session before archiving this client.'), { code: 'CLIENT_HAS_OPEN_SESSION', sessionId: openSession.id })
    }
  }
  const now = new Date().toISOString()
  const { data, error } = await withSessionRecovery(() => supabase.from('clients').update({
    archived,
    archived_at: archived ? now : null,
    updated_at: now
  }).eq('id', clientId).eq('user_id', user.id).select(clientSelect).single())
  if (error) throw new Error(error.message || (archived ? 'Failed to archive client' : 'Failed to restore client'))
  return { ...data, name: data.display_name, note: data.current_focus }
}

export async function listClients({ includeArchived = false } = {}) {
  if (!supabase) throw new Error('Supabase is not configured')
  let query = supabase.from('clients').select(clientSelect).order('display_name', { ascending: true })
  if (!includeArchived) query = query.eq('archived', false)
  const { data, error } = await withSessionRecovery(() => query)
  if (error) throw new Error(error.message || 'Failed to load clients')
  return (data || []).map(client => ({ ...client, name: client.display_name }))
}

export async function listUpcomingClientAppointments({ from = new Date() } = {}) {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await withSessionRecovery(() => supabase.from('appointments').select('id,client_id,status,starts_at,ends_at,timezone').in('status', ['scheduled', 'rescheduled']).gte('starts_at', from.toISOString()).order('starts_at', { ascending: true }))
  if (error) throw new Error(error.message || 'Failed to load upcoming appointments')
  return data || []
}

export async function createClient({ name, email = null, note = '' }) {
  if (!supabase) throw new Error('Supabase is not configured')
  const user = await requireUser('add a client')
  const { data, error } = await withSessionRecovery(() => supabase.from('clients').insert({
    user_id: user.id,
    display_name: name,
    reference: null,
    email: email || null,
    current_focus: note || ''
  }).select(clientSelect).single())
  if (error) throw new Error(error.message || 'Failed to create client')
  return { ...data, name: data.display_name, note: data.current_focus }
}
