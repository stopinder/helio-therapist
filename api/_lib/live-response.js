// Only display fields may leave a structured completion. Never forward raw
// JSON, tool calls, internal planning, source IDs or the model's evidence list.
export const fields = {
  reflection: [
    'reflection',
    'together',
    'difference',
    'personal',
    'supervision',
  ],
  clinical: [
    'directAnswer',
    'evidenceBasis',
    'uncertaintyOrAlternative',
    'usefulNextStep',
  ],
  summary: [
    'opening',
    'whatWeWorkedOn',
    'patternsOverTime',
    'changesAndExceptions',
    'strengthsAndResources',
    'perspectiveReflection',
    'betweenSession',
    'closing',
  ],
  capture: [
    'presentingConcerns',
    'sessionThemes',
    'interventionsUsed',
    'clientResponse',
    'riskSafeguarding',
    'progressGoals',
    'planNextSession',
  ],
}

// Incremental JSON string tokenizer. Escapes may span provider chunks.
export function strings(keys, send) {
  let quoted = false,
    escaped = false,
    token = '',
    last = '',
    key = '',
    visible = false,
    unicode = '',
    separated = false
  return (chunk) => {
    let output = ''
    for (const c of chunk) {
      if (!quoted) {
        if (c === ':') key = last
        else if (c === '"') {
          quoted = true
          visible = keys.includes(key)
          key = token = ''
        } else if (c.trim()) key = last = ''
        continue
      }
      let value = c
      if (unicode) {
        unicode += c
        if (unicode.length < 5) continue
        value = String.fromCharCode(parseInt(unicode.slice(1), 16))
        unicode = ''
      } else if (escaped) {
        escaped = false
        if (c === 'u') {
          unicode = 'u'
          continue
        }
        value = { n: '\n', t: '\t', r: '\r', b: '', f: '' }[c] ?? c
      } else if (c === '\\') {
        escaped = true
        continue
      } else if (c === '"') {
        quoted = false
        last = token
        if (visible && token) separated = true
        continue
      }
      if (visible) {
        if (separated) output += '\n\n'
        separated = false
        output += value
      }
      token += value
    }
    if (output) send(output)
  }
}

export function liveResponse(req, raw) {
  if (req.headers?.accept !== 'application/x-ndjson' || !raw.write)
    return { res: raw }
  let started = false
  function delta(text) {
    if (raw.destroyed || raw.writableEnded) return
    if (!started) {
      raw.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
      raw.setHeader('Cache-Control', 'private, no-store, no-transform')
      started = true
    }
    raw.write(JSON.stringify({ delta: text }) + '\n')
  }
  // Errors before the first chunk keep their HTTP status. Once headers
  // are sent the final envelope carries the same status and JSON payload.
  const res = {
    setHeader: (...args) => raw.setHeader(...args),
    status: (status) => ({
      json(payload) {
        if (raw.destroyed || raw.writableEnded) return
        if (!started) return raw.status(status).json(payload)
        raw.end(JSON.stringify({ status, payload }) + '\n')
      },
    }),
  }
  return { res, delta }
}

export async function completeChat(client, params, onText, options) {
  if (!onText) return client.chat.completions.create(params, options)
  const stream = await client.chat.completions.create(
    { ...params, stream: true, stream_options: { include_usage: true } },
    options,
  )
  let content = '',
    finish_reason,
    usage
  for await (const event of stream) {
    if (event.usage) usage = event.usage
    const part = event.choices?.[0]
    if (part?.finish_reason) finish_reason = part.finish_reason
    if (part?.delta?.content) {
      content += part.delta.content
      onText(part.delta.content)
    }
  }
  if (!finish_reason || finish_reason === 'content_filter')
    throw new Error('Incomplete generation')
  return {
    choices: [{ message: { role: 'assistant', content }, finish_reason }],
    usage,
  }
}
