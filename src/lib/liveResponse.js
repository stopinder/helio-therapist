export async function liveRequest(request, url, options, onText) {
  if (!onText) return request(url, options)
  onText('')
  const response = await request(url, {
    ...options,
    headers: { ...options.headers, Accept: 'application/x-ndjson' },
  })
  if (
    !response.headers?.get?.('content-type')?.includes('application/x-ndjson')
  )
    return response
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = '',
    text = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error('Generation was interrupted. Please try again.')
      pending += decoder.decode(value, { stream: true })
      const lines = pending.split('\n')
      pending = lines.pop()
      for (const line of lines) {
        if (!line) continue
        const event = JSON.parse(line)
        if (typeof event.delta === 'string') {
          text += event.delta
          onText(text)
        } else if (event.payload && Number.isInteger(event.status)) {
          return new Response(JSON.stringify(event.payload), {
            status: event.status,
            headers: { 'Content-Type': 'application/json' },
          })
        }
      }
    }
  } finally {
    reader.releaseLock()
    onText('')
  }
}
