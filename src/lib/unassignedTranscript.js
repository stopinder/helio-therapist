// Shared by the inbox filter and the authenticated Today count.
export function isUnassignedTranscript(item) {
  return !item.clientId && !item.sessionRef && !item.inboxArchivedAt &&
    !item.attentionClearedAt && !item.completedAt && item.sourceReview?.state !== 'separated'
}
