export const MAX_AUDIO_NOTE_BYTES = 3 * 1024 * 1024
export function audioNoteMime(file) {
  const type = (file?.type || '').split(';')[0].toLowerCase()
  if (['audio/webm','audio/ogg','audio/mp4'].includes(type)) return type
  if (/\.m4a$/i.test(file?.name || '') && ['', 'audio/x-m4a', 'video/mp4'].includes(type)) return 'audio/mp4'
  if (!type && /\.webm$/i.test(file?.name || '')) return 'audio/webm'
  if (!type && /\.(ogg|oga)$/i.test(file?.name || '')) return 'audio/ogg'
  return null
}
export async function transcribeAudioNote(file, { consent, send, readDataUrl = blob => new Promise((resolve,reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = reject
  reader.readAsDataURL(blob)
}) }) {
  if (!consent) throw Error('Confirm this is your own dictated note before sending audio.')
  const mime = audioNoteMime(file)
  if (!mime || !file.size || file.size > MAX_AUDIO_NOTE_BYTES) throw Error('Choose a WebM, Ogg or M4A audio note up to 3 MB.')
  const audio = await readDataUrl(new Blob([file], {type:mime}))
  const response = await send('/api/ai/transcribe', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({audio})})
  const payload = await response.json()
  if (!response.ok || !payload.success) throw Error(payload?.error?.message || 'Unable to transcribe this note.')
  if (!payload.text?.trim()) throw Error('No speech was transcribed. Your draft is unchanged.')
  return payload.text
}
