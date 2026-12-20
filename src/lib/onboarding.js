import { supabase } from './supabase.js'
import { createSampleWorkspace } from './sampleWorkspace.js'

export async function onboarding(action = 'status') {
  try {
    const { data, error } = await supabase.rpc('therapist_onboarding', { p_action: action })
    return error ? null : data
  } catch { return null }
}

export async function exploreDaniel(router) {
  const data = await createSampleWorkspace()
  if (!data?.danielId || !data.danielWorkedExampleReady) throw new Error('Sample unavailable')
  await router.push({ name: 'ClientWorkspace', params: { clientId: data.danielId } })
}

export async function googleAvailable() {
  try {
    const response = await fetch(import.meta.env.VITE_SUPABASE_URL + '/auth/v1/settings', {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(5000)
    })
    return response.ok && (await response.json()).external?.google === true
  } catch { return false }
}
