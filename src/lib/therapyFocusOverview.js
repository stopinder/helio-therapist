export function focusEvidenceLabel(evidence) {
  if(!evidence)return 'Evidence coverage not recorded for this entry.'
  const labels={observation:'Observation',clinical_inference:'Tentative formulation',possible_next_step:'Possible next step'}
  const dates=(evidence.sources||[]).map(s=>s.occurredAt ? new Date(s.occurredAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : 'Date unavailable')
  return [labels[evidence.epistemic],dates.length?`Evidence: ${dates.join(' · ')}`:'Source dates unavailable',(evidence.sources||[]).some(s=>s.reviewStatus==='draft')?'Includes draft summary material':null].filter(Boolean).join(' · ')
}

export function focusBriefingItems(currentItems) {
  const priorities = currentItems.filter(item => item.evidence?.priority)
  const latestByKind = ['current_focus', 'trying', 'change_noticed']
    .map(kind => currentItems.find(item => !item.evidence?.priority && item.kind === kind))
    .filter(Boolean)
  const remaining = currentItems.filter(item => !item.evidence?.priority && !latestByKind.includes(item))
  return [...priorities, ...latestByKind, ...remaining].slice(0, 3)
}
