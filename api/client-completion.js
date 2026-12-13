import crypto from 'crypto'
import { getSupabaseClient } from './_lib/supabase.js'
import { calculatePhq9, isPhq9Definition } from '../src/lib/phq9.js'
import { resourceAttachmentLink } from './_lib/resource-content.js'
import { signedAnswers, formItems, validateStructuredAnswers } from '../src/lib/resourceForms.js'

const hash = token => crypto.createHash('sha256').update(String(token || '')).digest('hex')
const tokenFrom = value => String(value || '').trim()

const present = assignment => ({
  title: assignment.sent_snapshot?.title || assignment.resource_versions?.client_title || 'Questionnaire',
  description: assignment.sent_snapshot?.description || assignment.resource_versions?.client_description || '',
  instruction: assignment.client_requests?.therapist_instruction || assignment.therapist_instruction || '',
  dueAt: assignment.client_requests?.due_at || assignment.due_at || null,
  completionMode: assignment.resource_versions?.completion_mode,
  resourceKind: assignment.resource_versions?.resource_library_items?.resource_kind || null,
  status: assignment.status
})

async function findAssignment(supabase, token) {
  if (token.length < 32) return null
  const { data, error } = await supabase.from('client_request_items')
    .select('id,client_request_id,user_id,client_id,status,due_at,therapist_instruction,sent_snapshot,client_access_expires_at,resource_version_id,client_requests(therapist_instruction,due_at),resource_versions(resource_id,client_title,client_description,completion_mode,form_definition,resource_library_items(resource_kind))')
    .eq('client_access_token_hash', hash(token))
    .maybeSingle()
  if (error) throw error
  if (!data || ['assigned', 'cancelled'].includes(data.status) || (data.client_access_expires_at && new Date(data.client_access_expires_at) < new Date())) return null
  return data
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    const token = tokenFrom(req.method === 'GET' ? req.query.token : req.body?.token)
    const supabase = getSupabaseClient()
    const assignment = await findAssignment(supabase, token)

    if (!assignment) return res.status(404).json({ error: 'This questionnaire link is unavailable. Please contact your therapist.' })
    if (req.method === 'GET') {
      const { attachment, ...formDefinition } = assignment.resource_versions?.form_definition || {}
      const download = await resourceAttachmentLink(supabase, assignment.user_id, attachment)
      return res.status(200).json({ assignment: { ...present(assignment), formDefinition, download } })
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    if (['completed', 'awaiting_review', 'reviewed', 'cancelled'].includes(assignment.status)) {
      return res.status(409).json({ error: 'This item has already been submitted.' })
    }

    if (assignment.resource_versions?.completion_mode === 'read_only') return res.status(400).json({ error: 'This resource is for reading.' })
    const definition = assignment.resource_versions?.form_definition || {}
    if (!formItems(definition).length) return res.status(400).json({ error: 'This item does not yet have a client-completable form.' })
    const validation = validateStructuredAnswers(definition, req.body?.answers)
    if (!validation.valid) return res.status(400).json({ error: 'Please complete the required questions before submitting.', fieldErrors: validation.errors })

    const submittedAt = new Date().toISOString()
    const isMeasure = assignment.resource_versions?.resource_library_items?.resource_kind === 'outcome_measure'
    let result

    if (isMeasure && isPhq9Definition(definition)) {
      const score = calculatePhq9(req.body?.answers)
      if (!score) return res.status(400).json({ error: 'Please answer every question before submitting.' })
      result = await supabase.rpc('submit_client_completion', {
        p_assignment_id: assignment.id,
        p_answers: signedAnswers(definition,req.body.answers,submittedAt,assignment.resource_version_id),
        p_scores: { total: score.total, itemScores: score.itemScores },
        p_calculation_version: score.calculationVersion,
        p_submitted_at: submittedAt
      })
    } else {
      result = await supabase.rpc('submit_client_structured_response', {
        p_assignment_id: assignment.id,
        p_answers: signedAnswers(definition,req.body.answers,submittedAt,assignment.resource_version_id),
        p_submitted_at: submittedAt
      })
    }

    if (result.error?.code === '23505') return res.status(409).json({ error: 'This item has already been submitted.' })
    if (result.error) throw result.error
    if (!result.data?.submitted) throw new Error('Completion transaction returned an invalid result.')
    return res.status(201).json({ submitted: true })
  } catch (error) {
    console.error('[Client completion]', error)
    return res.status(error.status || 500).json({ error: error.message || 'Unable to submit this item.' })
  }
}
