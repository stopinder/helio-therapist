export const areas = [
  {
    title: 'What happened in me?',
    prompt: 'What did I feel in my body, or find myself wanting to do?',
    options: [
      'Body sensation',
      'Emotion',
      'Urge to intervene',
      'Disconnection',
      'Hard to name',
    ],
  },
  {
    title: 'What happened between us?',
    prompt:
      'How did my response shape what came next? How did their reply affect me?',
    options: [
      'Pressure to perform',
      'Taking the lead',
      'Going along',
      'Pulling back',
      'Making room',
      'Repair',
    ],
  },
  {
    title: 'What did I do with that experience?',
    prompt: 'What did I say or leave unsaid? When did I become aware of it?',
    options: [
      'I acted on it',
      'I noticed without acting',
      'I noticed afterwards',
      'I’m uncertain',
    ],
  },
  {
    title: 'What am I beginning to recognise?',
    prompt: 'What feels familiar? Where was there an exception or a change?',
  },
  {
    title: 'What remains unresolved?',
    prompt:
      'What question or possible blind spot would I like to bring to supervision?',
  },
]
export function blankGuide() {
  return areas.map(() => ({ text: '', tags: [] }))
}
export function guideBody(guide, note) {
  return [
    ...guide.map(({ text, tags }, i) => {
      const detail = [tags.join(' · '), text.trim()].filter(Boolean)
      return detail.length ? [areas[i].title, ...detail].join('\n') : ''
    }),
    note.trim(),
  ]
    .filter(Boolean)
    .join('\n\n')
}
export function patterns(rows) {
  const groups = new Map()
  for (const row of rows) {
    const guide = row.workspace_content?.guidedPractice
    if (!guide) continue
    for (const tag of new Set(guide.tags || [])) {
      if (!areas.some((a) => a.options?.includes(tag))) continue
      if (!groups.has(tag)) groups.set(tag, [])
      groups.get(tag).push(row)
    }
  }
  return [...groups]
    .filter(([, entries]) => entries.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
}
