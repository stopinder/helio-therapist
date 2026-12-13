<template>
  <div class="workspace-page space-y-6">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p class="type-overline text-ink-muted">Practice library</p>
        <h1 class="type-page-title text-ink">Documents</h1>

      </div>
      <div class="flex flex-wrap items-center gap-2">
        <label class="button-secondary cursor-pointer" :class="uploading ? 'opacity-60 pointer-events-none' : ''">
          <input class="sr-only" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" :disabled="uploading" @change="uploadDocument" />
          {{ uploading ? 'Uploading…' : 'Upload Document' }}
        </label>
        <button type="button" class="button-primary" @click="openPicker()">+ New document</button>
      </div>
    </header>

    <NewDocument v-if="picking" :initial="preset" :documents="docs" @close="picking=false" @practice="startCreate" @custom="startCreate(null,true)" @saved="refresh" />
    <div v-if="loading" class="py-12 text-center text-ink-muted">Loading documents…</div>
    <DocumentLibrary
      v-else
      :documents="docs" :profile="profile" @refresh="refreshTemplates"
      :resources="resources"
      :resources-loading="resourcesLoading"
      @edit="edit"
      @start="openPicker"
      @custom="startCreate(null,true)"
      @download="download"
      @resource-ready="updateResource"
      @edit-resource="openResourceEditor"
      @create-resource="createResource"
    />
    <PracticeIdentityEditor @updated="profile = $event" />
    <div v-if="error" class="rounded-control bg-state-danger/10 text-state-danger p-4">{{ error }}</div>
  </div>

  <ResourceEditor
    v-if="resourceEditorOpen"
    :resource="editingResource" :starter="formStarter"
    @close="closeResourceEditor"
    @saved="resourceSaved"
  />

  <teleport to="body">
    <div v-if="composerOpen" class="fixed inset-0 z-[70] bg-black/45 flex" data-testid="professional-document-composer">
      <section class="w-full h-full bg-surface-subtle flex flex-col" role="dialog" aria-modal="true" aria-labelledby="document-composer-title">
        <header class="max-h-[40dvh] overflow-auto px-5 py-3 border-b border-border bg-surface-elevated flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <p class="type-overline text-ink-muted">Practice document</p>
            <h2 id="document-composer-title" class="text-h3 font-semibold">{{ form.isTemplate ? 'Custom template' : current ? 'Edit document' : 'Create document' }}</h2>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-caption" :class="dirty ? 'text-state-warning' : 'text-ink-muted'">{{ dirty ? 'Unsaved changes' : saveMessage }}</span>
            <DocumentTools :form="form" :profile="profile" :disabled="busy" @signature="setDocumentSignature(form, signingEditor, $event)" />
            <button class="text-action-link text-body-sm" :disabled="!form.body.trim() || busy" @click="makeForm">Create client form</button>
            <span v-if="formSaved" role="status" class="text-caption">Form saved in Resources → My resources. Nothing sent.</span>
            <SaveTemplate :profile="profile" v-if="!form.isTemplate" :form="form" @saved="refresh" />
            <button class="button-secondary" :disabled="busy || !form.title.trim()" @click="save">{{ form.isTemplate?'Save template':'Save Draft' }}</button>
            <button class="button-primary" :disabled="busy || !form.title.trim() || !form.body.trim() || (form.page?.showLogo && profile.logoError)" data-testid="document-export" @click="exportPdf">Export / Print PDF</button>
            <button class="button-secondary" @click="requestClose">Close</button>
          </div>
        </header>

        <div class="flex-1 min-h-0 overflow-auto">
          <div class="max-w-5xl mx-auto px-4 sm:px-8 py-5 space-y-5">
            <section class="rounded-control bg-surface-elevated p-3" aria-label="Document details">
              <p v-if="form.isTemplate" class="mb-2 text-body-sm">Reusable template · Leave out client details. Save to use it from Templates.</p>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label class="block"><span class="text-caption font-semibold">Filing name (not printed)</span><input v-model="form.title" class="mt-1 w-full p-2.5 border border-border rounded-control bg-surface" /></label>
                <label class="block"><span class="text-caption font-semibold">Recipient</span><input v-model="form.recipient" class="mt-1 w-full p-2.5 border border-border rounded-control bg-surface" placeholder="Optional" /></label>
                <label class="block"><span class="text-caption font-semibold">Purpose (internal)</span><input v-model="form.purpose" class="mt-1 w-full p-2.5 border border-border rounded-control bg-surface" placeholder="Optional" /></label>
              </div>
              <div v-if="modalError" class="mt-4 p-3 rounded-control bg-state-danger/10 text-state-danger text-body-sm">{{ modalError }}</div>
            </section>

            <article class="document-paper mx-auto text-ink" data-testid="document-canvas">
              <TemplateFields v-if="form.isTemplate" />
              <PageFields v-model:page="form.page" :profile="profile" />
              <RichDocumentEditor ref="signingEditor" :signature="form.signature" :signature-position="form.signaturePosition" :template-mode="form.isTemplate" v-model="form.body" v-model:rich-content="form.richContent" />
              <SignatureInk v-if="!form.signaturePosition" :lines="form.signature" /><PageFields v-model:page="form.page" footer :profile="profile" />
            </article>
          </div>
        </div>
      </section>
    </div>
  </teleport>
</template>

<script setup>
import { setDocumentSignature } from '../lib/signaturePosition.js'
const signingEditor = ref(null)
import DocumentTools from '../components/documents/DocumentTools.vue'
import SignatureInk from '../components/documents/SignatureInk.vue'
import {populate} from '../lib/templateFields.js'
import TemplateFields from '../components/documents/TemplateFields.vue'
import PageFields from '../components/documents/PageFields.vue'
import SaveTemplate from '../components/documents/SaveTemplate.vue'
import {pageFor} from '../lib/documentPage.js'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createUnscopedDocumentDraft, downloadDocument, listDocuments, saveDocumentDraft, uploadPracticeDocument } from '../lib/documents.js'
import NewDocument from '../components/documents/NewDocument.vue'

import PracticeIdentityEditor from '../components/documents/PracticeIdentityEditor.vue'
import DocumentLibrary from '../components/documents/DocumentLibrary.vue'
import ResourceEditor from '../components/resources/ResourceEditor.vue'
import RichDocumentEditor from '../components/documents/RichDocumentEditor.vue'
import { authenticatedFetch } from '../lib/api.js'

const route = useRoute()
const router = useRouter()
const linkedDocument = ref(null)
const docs = ref([]), resources = ref([]), loading = ref(true), resourcesLoading = ref(false), resourceEditorOpen = ref(false), editingResource = ref(null), error = ref(''), composerOpen = ref(false), current = ref(null), busy = ref(false), uploading = ref(false), modalError = ref(''), saveMessage = ref('Not saved yet'), baseline = ref('')
const profile = ref({ fullName: '', practiceName: '', professionalTitle: '', email: '', phone: '', website: '', address: '', footer: '' })
const picking = ref(false), preset = ref(null)
function openPicker(item=null) { preset.value=item; picking.value=true }
const form = reactive({ scope: 'practice', documentType: 'agreement', title: '', recipient: '', purpose: '', body: '', richContent: null })
watch(()=>form.recipient,(value,old)=>{
  if(form.page && form.page.details===old)form.page.details=value
})
const snapshot = () => JSON.stringify(form)
const dirty = computed(() => baseline.value !== snapshot())

onMounted(refresh)
async function refreshTemplates() {
  try { docs.value=await listDocuments() }
  catch { error.value="Template saved. Reload Documents to see your new template." }
}

async function refresh() {
  loading.value = true
  resourcesLoading.value = true
  error.value = ''
  try {
    const [documentData, resourceResponse] = await Promise.all([
      listDocuments(),
      authenticatedFetch('/api/resources')
    ])
    const resourceData = await resourceResponse.json().catch(() => ({}))
    if (!resourceResponse.ok) throw new Error(resourceData.error || 'Could not load practice resources.')
    docs.value = documentData
    resources.value = resourceData.resources || []
    openLinkedDocument()
  } catch (e) {
    error.value = e.message || 'Could not load practice library.'
  } finally {
    loading.value = false
    resourcesLoading.value = false
  }
}

// Deep links from Ask Helios open the *actual* owned document. We use the
// existing authenticated document list (RLS-filtered); no record identifier
// alone authorises access.
function openLinkedDocument() {
  const id = typeof route.query.open === 'string' ? route.query.open : null
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return
  const document = docs.value.find(item => item.id === id)
  if (!document) {
    error.value = 'This document could not be found in your library.'
    return
  }
  linkedDocument.value = document
  // Editable practice/prospect drafts open directly in the existing composer.
  // For client-linked documents we navigate to the owning Client Workspace.
  if (document.clientId) {
    router.push({ path: '/clients/' + encodeURIComponent(document.clientId),
      query: { document: document.id } })
    return
  } else if (document.storagePath) {
    download(document)
  } else {
    edit(document)
  }
  // The identifier is no longer needed after the target is resolved.
  router.replace({ path: '/documents', query: {} })
}
watch(() => route.query.open, id => { if (id && !loading.value) openLinkedDocument() })

const formStarter=ref(null),formSaved=ref(false)
function makeForm(){
  formSaved.value=false
  if(form.body.length>20000){modalError.value='Shorten this form to 20,000 characters or attach a PDF in Resources.';return}
  formStarter.value={title:form.page?.heading || form.title,body:form.body}
  createResource()
}
function openResourceEditor(resource) {
  editingResource.value = resource
  resourceEditorOpen.value = true
}

function createResource() {
  editingResource.value = null
  resourceEditorOpen.value = true
}

function closeResourceEditor() {
  formStarter.value=null
  resourceEditorOpen.value = false
  editingResource.value = null
}

function updateResource(resource) {
  resources.value = [resource, ...resources.value.filter(item => item.id !== resource.id)]
}

function resourceSaved(resource) {
  if(formStarter.value)formSaved.value=true
  updateResource(resource)
  closeResourceEditor()
}

async function uploadDocument(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || uploading.value) return
  uploading.value = true
  error.value = ''
  try { await uploadPracticeDocument(file); await refresh() } catch (e) { error.value = e.message || 'Could not upload this practice document.' } finally { uploading.value = false }
}

function startCreate(item, isTemplate=false) {
  picking.value=false
  current.value = null
  Object.assign(form, {signature:null,signaturePosition:null,isTemplate, scope:item?.scope || 'practice',documentType:item?.id || 'other',
    title:item?.title || '', recipient:'', purpose:item?.purpose || '', body:item?.body || '',
    richContent:item?.richContent ? JSON.parse(JSON.stringify(item.richContent)) : null})
  form.page=pageFor({saved:item?.page,kind:form.documentType,profile:profile.value,title:form.title})
  if(!isTemplate && item?.custom)Object.assign(form,populate(form,{},profile.value))
  baseline.value = snapshot()
  saveMessage.value = 'Not saved yet'
  modalError.value = ''
  formSaved.value=false
  composerOpen.value = true
}

function edit(document) {
  if(document.clientId) return router.push({name:'ClientWorkspace',params:{clientId:document.clientId},query:{document:document.id}})
  form.isTemplate=!!document.content?.isTemplate
  current.value = document
  Object.assign(form, { signaturePosition:document.content?.signaturePosition ?? null, signature:document.content?.signature || null, scope: document.scope, documentType: document.documentType, title: document.title, recipient: document.recipient, purpose: document.purpose, body: document.content?.body || '', richContent: document.content?.richContent || null })
  form.page=pageFor({saved:document.content?.page,kind:form.documentType,profile:profile.value,title:form.title,recipient:form.recipient})
  baseline.value = snapshot()
  saveMessage.value = 'Saved'
  modalError.value = ''
  formSaved.value=false
  composerOpen.value = true
}

function changes() { return { title: form.title, documentType: form.documentType, recipient: form.recipient, purpose: form.purpose, content: { page:form.page, ...(form.signature?{signature:form.signature,signaturePosition:form.signaturePosition}:{}), isTemplate:form.isTemplate, body: form.body, richContent: form.richContent } } }
async function persist() { current.value = current.value ? await saveDocumentDraft(current.value, changes()) : await createUnscopedDocumentDraft({ scope: form.scope, ...changes() }); baseline.value = snapshot(); saveMessage.value = `Saved ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} to Documents`; await refresh(); return current.value }
async function save() { if (busy.value || !form.title.trim()) return; busy.value = true; modalError.value = ''; try { await persist() } catch (e) { modalError.value = e.message || 'Could not save this document draft.' } finally { busy.value = false } }
async function exportPdf() { if (busy.value) return; busy.value = true; modalError.value = ''; try { await persist(); window.print() } catch (e) { modalError.value = e.message || 'Could not prepare this document for export.' } finally { busy.value = false } }
async function download(document) { try { await downloadDocument(document) } catch (e) { error.value = e.message || 'Could not download this document.' } }
function requestClose() { if (busy.value) return; if (dirty.value && !window.confirm('You have unsaved changes. Close without saving?')) return; composerOpen.value = false; current.value = null; modalError.value = '' }
</script>

<style scoped>
.document-paper{width:min(210mm,100%);min-height:297mm;padding:18mm 19mm;display:flex;flex-direction:column;font-family:'Noto Sans',Arial,sans-serif;background:#fff;border-left:1px solid #d9e0e3;border-right:1px solid #d9e0e3;box-shadow:0 8px 28px rgba(30,48,55,.12)}.document-letterhead{display:flex;justify-content:space-between;gap:24px;font-size:10px;color:#52616b}.document-letterhead strong{display:block;font-size:15px;color:#17242b}.document-letterhead span{display:block;margin-top:2px}.document-contact{text-align:right}.document-rule{height:1px;background:#cfd8dc;margin:16px 0 38px}.document-eyebrow{font-size:10px;font-weight:700;letter-spacing:.16em;color:#657780;margin:0 0 12px}.document-title{font-size:30px;line-height:1.2;font-weight:600;letter-spacing:-.02em;margin:0 0 24px;color:#17242b}.document-meta{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:14px 0;border-top:1px solid #e2e8ea;border-bottom:1px solid #e2e8ea;margin-bottom:28px}.document-meta dt{font-size:9px;text-transform:uppercase;letter-spacing:.12em;color:#718087}.document-meta dd{font-size:12px;margin:4px 0 0}.document-footer{margin-top:36px;padding-top:12px;border-top:1px solid #e2e8ea;display:flex;justify-content:space-between;gap:20px;font-size:9px;color:#718087;white-space:pre-line}@media print{:global(body *){visibility:hidden!important}.document-paper,.document-paper *{visibility:visible!important}.document-paper{position:absolute;left:0;top:0;width:210mm;min-height:297mm;box-shadow:none;padding:18mm 19mm}.document-body-editor{overflow:visible;resize:none}@page{size:A4;margin:0}}
@media screen and (max-width:640px){.document-paper{padding:24px 16px;min-height:75vh}}
</style>
