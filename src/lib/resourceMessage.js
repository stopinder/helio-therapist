export const RESOURCE_MESSAGE_SUBJECT = 'Before our next session'
export const RESOURCE_MESSAGE_FOOTER = 'Please keep these links private. They expire automatically. If you weren’t expecting this message, please contact your therapist directly.'
export const RESOURCE_SUBJECT_LIMIT = 160
export const RESOURCE_MESSAGE_LIMIT = 4000

export function resourceLinkLabel(count, index) {
  return count === 1 ? 'Open secure resource' : `Open secure resource ${index + 1}`
}

export function resourceMessageText(message, links) {
  return [message.trim(), ...links.map(link => `${link.title}: ${link.url}`), RESOURCE_MESSAGE_FOOTER].join('\n\n')
}

export function resourceEmailAvailable(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') && !/\.invalid$/i.test(email)
}
