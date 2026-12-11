export const RESOURCE_FILE_LIMIT = 2 * 1024 * 1024
export const RESOURCE_TEXT_LIMIT = 20000
export const RESOURCE_FILE_BUCKET = 'practice-resource-files'

export function resourceContentText(definition) {
  return typeof definition?.contentText === 'string' ? definition.contentText : ''
}
