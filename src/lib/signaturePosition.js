// Store a ProseMirror position separately from editable content. Ink must never
// travel with copied text, undo history, or reusable templates.
export function setDocumentSignature(form, editor, ink) {
  const snapshot = ink && editor?.signatureSnapshot()
  if (snapshot) form.richContent = snapshot.content
  form.signaturePosition = snapshot?.position ?? null
  form.signature = ink
}

// ProseMirror counts a token at each end of a container, one per leaf,
// and UTF-16 offsets within text. Split only the export copy at the caret.
function size(node) {
  if (node.type === 'text') return node.text.length
  if (['horizontalRule', 'pageBreak', 'hardBreak'].includes(node.type)) return 1
  return 2 + (node.content || []).reduce((n, child) => n + size(child), 0)
}

function split(nodes, offset) {
  const before = []
  for (const [i, node] of nodes.entries()) {
    if (!offset) return [before, nodes.slice(i)]
    const length = size(node)
    if (offset >= length) {
      before.push(node)
      offset -= length
      continue
    }
    const after = nodes.slice(i + 1)
    if (node.type === 'text') {
      before.push({...node, text:node.text.slice(0, offset)})
      after.unshift({...node, text:node.text.slice(offset)})
    } else {
      const [left, right] = split(node.content || [], offset - 1)
      if (left.length) before.push({...node, content:left})
      if (right.length) {
        const remainder = {...node, content:right}
        if (node.type === 'orderedList') {
          remainder.attrs = {...node.attrs, start:(node.attrs?.start || 1) + node.content.length - right.length}
        }
        after.unshift(remainder)
      }
    }
    return [before, after]
  }
  return [before, []]
}

export function signatureSections(nodes, position) {
  return Number.isSafeInteger(position) && position > 0 ? split(nodes, position) : [nodes, []]
}
