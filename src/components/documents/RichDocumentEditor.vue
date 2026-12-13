<template>
  <div ref="editorHost" class="document-rich-editor">
    <div class="document-editor-toolbar" role="toolbar" aria-label="Document formatting">
      <button type="button" :class="{ active: editor?.isActive('paragraph') }" @click="editor?.chain().focus().setParagraph().run()">Text</button>
      <button type="button" :class="{ active: editor?.isActive('heading', { level: 2 }) }" @click="editor?.chain().focus().toggleHeading({ level: 2 }).run()">Heading</button>
      <span class="toolbar-divider"></span>
      <button type="button" aria-label="Bold" :class="{ active: editor?.isActive('bold') }" @click="editor?.chain().focus().toggleBold().run()"><strong>B</strong></button>
      <button type="button" aria-label="Italic" :class="{ active: editor?.isActive('italic') }" @click="editor?.chain().focus().toggleItalic().run()"><em>I</em></button>
      <span class="toolbar-divider"></span>
      <button type="button" aria-label="Bulleted list" :class="{ active: editor?.isActive('bulletList') }" @click="editor?.chain().focus().toggleBulletList().run()">• List</button>
      <button type="button" aria-label="Numbered list" :class="{ active: editor?.isActive('orderedList') }" @click="editor?.chain().focus().toggleOrderedList().run()">1. List</button>
      <button type="button" aria-label="Block quote" :class="{ active: editor?.isActive('blockquote') }" @click="editor?.chain().focus().toggleBlockquote().run()">Quote</button>
      <span class="toolbar-divider"></span>
      <button type="button" aria-label="Insert page break" title="Start the following content on a new PDF page" @click="insertPageBreak">Page break</button>
      <span class="toolbar-divider"></span>
      <select v-if="templateMode" aria-label="Insert automatic field" class="rounded-control bg-surface p-1 text-body-sm max-w-full" @change="insertField">
        <option value="">Insert field</option>
        <option v-for="field in fields" :key="field" :value="field">{{ field }}</option>
      </select>
      <WhisperMicButton :recording="dictation.recording.value" :transcribing="dictation.transcribing.value" label="Dictate into document" @toggle="toggleDictation" />
      <span class="toolbar-spacer"></span>
      <span v-if="pageCount > 1" class="document-page-count">{{ pageCount }} pages</span>
      <button type="button" aria-label="Undo" :disabled="!editor?.can().undo()" @click="editor?.chain().focus().undo().run()">↶</button>
      <button type="button" aria-label="Redo" :disabled="!editor?.can().redo()" @click="editor?.chain().focus().redo().run()">↷</button>
    </div>
    <p v-if="dictation.error.value" class="document-dictation-error" role="alert">{{ dictation.error.value }}</p>

    <div class="document-pagination-surface">
      <EditorContent v-if="editor" :editor="editor" class="document-editor-content" />
      <div
        v-for="gap in pageGaps"
        :key="gap.page"
        class="document-auto-page-gap"
        :style="{ top: gap.top + 'px', height: pageGapPx + 'px' }"
        aria-hidden="true"
      >
        <span class="document-page-number">{{ gap.page }} / {{ pageCount }}</span>
        <span class="document-next-page-number">{{ gap.page + 1 }} / {{ pageCount }}</span>
      </div>
      <span v-if="pageCount > 1" class="document-final-page-number" :style="{ top: finalPageNumberTop + 'px' }" aria-hidden="true">
        {{ pageCount }} / {{ pageCount }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { h, render, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Editor, EditorContent } from '@tiptap/vue-3'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { Plugin } from '@tiptap/pm/state'
import SignatureInk from './SignatureInk.vue'
import { validInk } from '../../lib/signature.js'
import { Extension, Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { useWhisperDictation } from '../../composables/useWhisperDictation.js'
import WhisperMicButton from '../ui/WhisperMicButton.vue'

import {fieldValues} from '../../lib/templateFields.js'
const fields=Object.keys(fieldValues())
function insertField(event){
  const field=event.target.value
  if(field)editor.chain().focus().insertContent('['+field+']').run()
  event.target.value=''
}
const props = defineProps({
  signature: Array,
  signaturePosition: Number,
  templateMode:Boolean,
  modelValue: { type: String, default: '' },
  richContent: { type: Object, default: null },
  placeholder: { type: String, default: '' },
  firstPageContentMm: { type: Number, default: 190 },
  followingPageContentMm: { type: Number, default: 245 }
})

const emit = defineEmits(['update:modelValue', 'update:richContent'])

const editorHost = ref(null)
const pageGaps = ref([])
const pageCount = ref(1)
const finalPageNumberTop = ref(0)
const MM_TO_PX = 96 / 25.4
const PAGE_HEIGHT_PX = 297 * MM_TO_PX
const PAGE_GAP_PX = 8 * MM_TO_PX
const PAGE_TOP_PADDING_PX = 18 * MM_TO_PX
const PAGE_BOTTOM_PADDING_PX = 18 * MM_TO_PX
const pageGapPx = PAGE_GAP_PX
let resizeObserver = null
let paginationFrame = 0

const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }]
  },
  renderHTML() {
    return ['div', { 'data-page-break': '', class: 'document-page-break' }, ['span', {}, 'Page break']]
  }
})

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function plainTextToHtml(value) {
  const source = String(value || '')
  if (!source.trim()) return '<p></p>'
  return source
    .split(/\n{2,}/)
    .map(paragraph => `<p>${escapeHtml(paragraph).replaceAll('\n', '<br>')}</p>`)
    .join('')
}

function editorPlainText(instance) {
  return instance.getText({ blockSeparator: '\n\n' }).replace(/\n{3,}/g, '\n\n').trimEnd()
}

function schedulePagination() {
  cancelAnimationFrame(paginationFrame)
  paginationFrame = requestAnimationFrame(() => {
    nextTick().then(recalculatePagination)
  })
}

// ProseMirror restores attributes written directly to its editable children.
// Decorations keep spacing in the view and out of the stored document.
let spacing = DecorationSet.empty
const pagination = Extension.create({
  name: 'documentPagination',
  addProseMirrorPlugins() {
    return [new Plugin({
      props: { decorations: state => state.doc === measuredDoc ? spacing : null }
    })]
  }
})
let measuredDoc = null

function recalculatePagination() {
  const root = editorHost.value?.querySelector('.document-prosemirror')
  if (!root) return

  if (editor.isDestroyed || !root.clientWidth) return
  const doc = editor.state.doc
  const positions = []
  doc.forEach((node, from) => positions.push([from, from + node.nodeSize]))
  const decorations = []
  editorHost.value.classList.add('measuring-pages')

  const children = positions.map(([from]) => editor.view.nodeDOM(from))
  const gaps = []
  const paper = root.closest('.document-paper, .clinical-paper')
  const paperRect = paper?.getBoundingClientRect()
  const rootRect = root.getBoundingClientRect()
  const rootOffset = paperRect ? Math.max(PAGE_TOP_PADDING_PX, rootRect.top - paperRect.top) : (297 - props.firstPageContentMm - 18) * MM_TO_PX

  let page = 1
  let pageStart = 0
  let capacity = Math.max(80 * MM_TO_PX, PAGE_HEIGHT_PX - PAGE_BOTTOM_PADDING_PX - rootOffset)
  const fullCapacity = PAGE_HEIGHT_PX - PAGE_TOP_PADDING_PX - PAGE_BOTTOM_PADDING_PX
  // Adjacent margins collapse. Measure rendered bounds instead of summing margins.
  const bounds = children.map(child => child.getBoundingClientRect())
  editorHost.value.classList.remove('measuring-pages')
  let shift = 0
  let hasContent = false
  let previousBottom = 0

  for (const [index, child] of children.entries()) {
    const rect = bounds[index]
    const manual = child.matches('[data-page-break]')
    const next = bounds[index + 1]
    const keepWithNext = child.matches('h1,h2,h3') && next &&
      !children[index + 1].matches('[data-page-break]') && next.bottom - rect.top <= fullCapacity
    const end = keepWithNext ? next.bottom : rect.bottom

    if (hasContent && (manual || end - rootRect.top + shift > pageStart + capacity)) {
      // A single oversized block may extend beyond the nominal page boundary.
      const gapTop = Math.max(pageStart + capacity, previousBottom) + PAGE_BOTTOM_PADDING_PX
      gaps.push({ page, top: gapTop })
      page++
      pageStart = gapTop + PAGE_GAP_PX + PAGE_TOP_PADDING_PX
      capacity = fullCapacity
      decorations.push(Decoration.node(...positions[index], {
        class: 'auto-page-break-before',
        style: `--auto-page-spacer:${pageStart - previousBottom}px`
      }))
      shift = pageStart - (rect.top - rootRect.top)
      hasContent = false
    }
    if (!manual) {
      previousBottom = rect.bottom - rootRect.top + shift
      hasContent = true
    }
  }

  measuredDoc = doc
  spacing = DecorationSet.create(doc, decorations)
  editor.view.updateState(editor.state)
  pageGaps.value = gaps
  pageCount.value = Math.max(1, page)
  const minHeight = Math.max(pageStart + capacity, previousBottom) + PAGE_BOTTOM_PADDING_PX
  root.style.minHeight = `${Math.ceil(minHeight)}px`
  finalPageNumberTop.value = Math.max(0, minHeight - 18)
}

// Render the signature outside the editable document model at the last caret.
const signatureWidget = Extension.create({
  name: 'signatureWidget',
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        decorations(state) {
          const pos = props.signaturePosition
          if (!Number.isSafeInteger(pos) || pos < 1 || pos > state.doc.content.size ||
              !state.doc.resolve(pos).parent.inlineContent || !validInk(props.signature)) return null
          return DecorationSet.create(state.doc, [Decoration.widget(pos, () => {
            const holder = document.createElement('span')
            holder.style.cssText = 'display:block;break-inside:avoid;max-width:100%'
            render(h(SignatureInk, {lines:props.signature}), holder)
            return holder
          }, {side:-1, destroy: element => render(null, element)})])
        }
      }
    })]
  }
})

let placedCursor = false
function signatureSnapshot() {
  const { doc, selection } = editor.state
  let position = placedCursor ? selection.head : doc.content.size
  if (!doc.resolve(position).parent.inlineContent) {
    position = null
    doc.descendants((node, start) => {
      if (node.inlineContent) position = start + 1 + node.content.size
    })
  }
  return { position, content:editor.getJSON() }
}
defineExpose({ signatureSnapshot })

const editor = new Editor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [2, 3] }
    }),
    pagination,
    signatureWidget,
    PageBreak
  ],
  content: props.richContent || plainTextToHtml(props.modelValue),
  editorProps: {
    attributes: {
      class: 'document-prosemirror',
      'aria-label': 'Document content',
      spellcheck: 'true',
      ...(props.placeholder ? { 'data-placeholder': props.placeholder } : {})
    }
  },
  onFocus: () => { placedCursor = true },
  onCreate: schedulePagination,
  onUpdate: ({ editor: instance }) => {
    emit('update:modelValue', editorPlainText(instance))
    emit('update:richContent', instance.getJSON())
    schedulePagination()
  }
})

watch(() => [props.signature, props.signaturePosition], () => {
  editor.view.dispatch(editor.state.tr.setMeta('addToHistory', false))
  schedulePagination()
}, {flush:'post'})

const dictation = useWhisperDictation({
  onText: (text, position) => {
    const fallback = editor.state.selection.from
    const requested = Number(position)
    const safePosition = Math.max(1, Math.min(Number.isFinite(requested) ? requested : fallback, editor.state.doc.content.size))
    editor.chain().focus().setTextSelection(safePosition).insertContent(text).run()
  }
})

function toggleDictation() {
  dictation.toggle(editor.state.selection.from)
}

function insertPageBreak() {
  editor.chain().focus().insertContent({ type: 'pageBreak' }).run()
  schedulePagination()
}

watch(() => props.modelValue, value => {
  const current = editorPlainText(editor)
  if (String(value || '').trimEnd() === current) return
  editor.commands.setContent(props.richContent || plainTextToHtml(value), { emitUpdate: false })
  schedulePagination()
})

watch(() => props.richContent, value => {
  if (!value) return
  const current = JSON.stringify(editor.getJSON())
  if (JSON.stringify(value) === current) return
  editor.commands.setContent(value, { emitUpdate: false })
  schedulePagination()
}, { deep: true })

onMounted(() => {
  resizeObserver = new ResizeObserver(schedulePagination)
  if (editorHost.value) resizeObserver.observe(editorHost.value)
  document.fonts?.ready?.then(schedulePagination)
  schedulePagination()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(paginationFrame)
  resizeObserver?.disconnect()
  editor.destroy()
})
</script>

<style>
.document-rich-editor{width:100%}
.document-editor-toolbar{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap;margin:0 0 1rem;padding:.55rem .65rem;border:1px solid var(--border-muted);border-radius:.7rem;background:var(--surface-subtle);position:sticky;top:0;z-index:6}
.document-editor-toolbar button{min-height:34px;padding:.35rem .6rem;border:1px solid transparent;border-radius:.5rem;color:var(--ink-secondary);font-size:12px;font-weight:600;transition:background-color var(--motion-standard) var(--motion-ease),border-color var(--motion-standard) var(--motion-ease),color var(--motion-standard) var(--motion-ease)}
.document-editor-toolbar .whisper-mic{min-height:32px;width:32px;padding:0;border-radius:9999px}
.document-editor-toolbar button:hover:not(:disabled){background:var(--surface-muted);color:var(--ink)}
.document-editor-toolbar button.active{background:var(--state-selected);border-color:var(--border-muted);color:var(--action-link)}
.document-editor-toolbar button:disabled{opacity:.4;cursor:not-allowed}
.toolbar-divider{width:1px;height:24px;background:var(--border-muted);margin:0 .15rem}
.toolbar-spacer{flex:1}
.document-page-count{font-size:11px;font-weight:600;color:var(--ink-muted);padding:0 .25rem}
.document-dictation-error{margin:-.5rem 0 .75rem;font-size:11px;color:var(--state-danger)}
.document-pagination-surface{position:relative}
.document-editor-content{width:100%;position:relative;z-index:2;overflow:visible}
.document-prosemirror{display:flow-root;outline:0;font:400 10.5pt/1.4 'Noto Sans',Arial,sans-serif;color:#26343b;transition:min-height .12s ease}
.document-prosemirror p{margin:0 0 .9em}
.document-prosemirror h2{font-size:15pt;line-height:1.3;font-weight:700;color:#17242b;margin:1.4em 0 .55em}
.document-prosemirror h3{font-size:12.5pt;line-height:1.35;font-weight:700;color:#17242b;margin:1.2em 0 .45em}
.document-prosemirror ul,.document-prosemirror ol{padding-left:1.4rem;margin:.7em 0 1em}
.document-prosemirror li{margin:.25em 0}
.document-prosemirror blockquote{margin:1em 0;padding:.1em 0 .1em 1rem;border-left:3px solid #cfd8dc;color:#52616b}
.document-prosemirror hr{border:0;border-top:1px solid #dbe2e5;margin:1.5em 0}
@media screen { .document-rich-editor:not(.measuring-pages) .document-prosemirror > .auto-page-break-before{margin-top:var(--auto-page-spacer)!important} }
.document-prosemirror .document-page-break{position:relative;height:0;margin:0;border:0;background:transparent;break-after:page;page-break-after:always}
.document-prosemirror .document-page-break span{display:none}
.document-prosemirror:empty:before{content:attr(data-placeholder);color:#9aa5aa;pointer-events:none}
.document-auto-page-gap{position:absolute;left:-19mm;right:-19mm;z-index:1;background:#e7ecee;border-top:1px solid #cfd8dc;border-bottom:1px solid #cfd8dc;box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 -1px 0 rgba(255,255,255,.75);pointer-events:none}
.document-page-number,.document-next-page-number,.document-final-page-number{position:absolute;right:4px;font-size:9px;font-weight:600;letter-spacing:.02em;color:#8a979c}
.document-page-number{top:-18px}
.document-next-page-number{bottom:-18px}
.document-final-page-number{z-index:4}
@media print{
  .document-editor-toolbar,.document-auto-page-gap,.document-final-page-number{display:none!important}
  .document-prosemirror{min-height:0!important}
  .document-prosemirror :is(h1,h2,h3){break-after:avoid}
  .document-prosemirror > .auto-page-break-before{margin-top:0!important}
  .document-prosemirror .document-page-break{height:0;margin:0;border:0;background:none}
}
</style>
