<template>
  <div class="workspace-page workspace-settings overflow-x-hidden">
    <header class="mb-6"><h1 class="type-page-title text-ink">Settings</h1></header>

    <section class="mb-12" data-testid="settings-connections">
      <h2 class="text-caption sm:text-body-sm font-semibold uppercase tracking-wider text-ink-muted mb-4 px-1">Connected services</h2>
      <div class="bg-surface-elevated border border-border-muted rounded-panel overflow-hidden">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between p-4 border-b border-border-muted gap-4">
          <div class="flex items-start sm:items-center gap-4"><span class="icon-surface icon-surface-accent !w-10 !h-10"><CalendarDays class="workspace-icon-lg" /></span><div><div class="text-body font-medium text-ink">Google Calendar</div><div class="text-body-sm" :class="googleStatus === 'Connected' ? 'text-state-success' : 'text-ink-subtle'"><span v-if="isLoadingStatus">Checking status...</span><template v-else><span>{{ googleStatus }}</span><span v-if="googleEmail" class="block text-ink">{{ googleEmail }}</span><span v-if="googleStatus === 'Connected'" class="block text-ink-subtle text-overline">{{ lastSyncedGoogle }}</span></template></div></div></div>
          <button v-if="googleStatus !== 'Connected'" @click="connectGoogle" :disabled="isConnectingGoogle" class="min-h-touch px-4 py-2 text-body-sm font-medium text-action-link">{{ isConnectingGoogle ? 'Connecting...' : googleStatus === 'Reconnect Required' ? 'Reconnect' : 'Connect' }}</button>
          <button v-else @click="disconnectGoogle" class="min-h-touch px-3 py-2 text-body-sm text-state-danger">Disconnect</button>
        </div>
        <div class="flex flex-col sm:flex-row sm:items-center justify-between p-4 gap-4">
          <div class="flex items-start sm:items-center gap-4"><span class="icon-surface icon-surface-reflection !w-10 !h-10"><Video class="workspace-icon-lg" /></span><div><div class="text-body font-medium text-ink">Zoom</div><div class="text-body-sm" :class="zoomStatus === 'Connected' ? 'text-state-success' : 'text-ink-subtle'"><span v-if="isLoadingZoomStatus">Checking status...</span><span v-else>{{ zoomStatus }}</span></div></div></div>
          <button v-if="zoomStatus !== 'Connected'" @click="connectZoom" :disabled="isConnectingZoom" class="min-h-touch px-4 py-2 text-body-sm font-medium text-action-link">{{ isConnectingZoom ? 'Connecting...' : 'Connect' }}</button>
          <button v-else @click="disconnectZoom" class="min-h-touch px-3 py-2 text-body-sm text-state-danger">Disconnect</button>
        </div>
        <PracticeStripe />
      </div>
<details class="my-3"><summary class="cursor-pointer text-action-link">How connections work</summary>
      <p class="mt-3 px-1 text-caption text-ink-subtle">Connect services once so Helios can use supported calendar, appointment and transcript workflows. Video links are chosen when scheduling or working with an appointment rather than stored as a separate default setting.</p>
</details>
    </section>

    <section class="mb-12" data-testid="settings-practice-profile">
      <h2 class="text-caption sm:text-body-sm font-semibold uppercase tracking-wider text-ink-muted mb-4 px-1">Practice & professional details</h2>
      <form class="bg-surface-elevated border border-border-muted rounded-panel p-4 sm:p-5 space-y-6" @submit.prevent="saveProfile">
        <div>
          <p class="text-body-sm font-medium text-ink-secondary">Practice logo</p>
          <p class="mt-1 text-caption text-ink-subtle">Optional. PNG, JPEG or WebP up to 2 MB.</p>
          <div class="mt-3 flex flex-wrap items-center gap-4">
            <div class="h-16 w-28 rounded-control border border-border-muted bg-surface-subtle flex items-center justify-center overflow-hidden">
              <img v-if="logoPreviewUrl" :src="logoPreviewUrl" alt="Practice logo preview" class="max-h-full max-w-full object-contain" />
              <ImageIcon v-else class="workspace-icon-lg text-ink-muted" aria-hidden="true" />
            </div>
            <div class="flex flex-wrap gap-2">
              <label class="min-h-touch inline-flex items-center px-3 py-2 rounded-control border border-border-muted text-body-sm font-medium text-action-link cursor-pointer hover:bg-surface-subtle"><input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" @change="uploadLogo" />{{ profile.practice_logo_path ? 'Replace logo' : 'Upload logo' }}</label>
              <button v-if="profile.practice_logo_path" type="button" :disabled="isUpdatingLogo" @click="removeLogo" class="min-h-touch px-3 py-2 rounded-control text-body-sm font-medium text-state-danger hover:bg-state-danger-surface">Remove logo</button>
            </div>
          </div>
          <p v-if="logoError" role="alert" class="mt-2 text-body-sm text-state-danger">{{ logoError }}</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label class="block"><span class="text-body-sm font-medium text-ink-secondary">Full name</span><input v-model.trim="profile.full_name" type="text" autocomplete="name" class="mt-2 min-h-touch w-full rounded-control border border-border bg-surface px-3" /></label>
          <label class="block"><span class="text-body-sm font-medium text-ink-secondary">Professional title</span><input v-model.trim="profile.professional_title" type="text" placeholder="Psychotherapist" class="mt-2 min-h-touch w-full rounded-control border border-border bg-surface px-3" /></label>
          <label class="block sm:col-span-2"><span class="text-body-sm font-medium text-ink-secondary">Practice name</span><input v-model.trim="profile.practice_name" type="text" autocomplete="organization" class="mt-2 min-h-touch w-full rounded-control border border-border bg-surface px-3" /></label>
          <label class="block"><span class="text-body-sm font-medium text-ink-secondary">Practice email</span><input v-model.trim="profile.document_email" type="email" autocomplete="email" class="mt-2 min-h-touch w-full rounded-control border border-border bg-surface px-3" /></label>
          <label class="block"><span class="text-body-sm font-medium text-ink-secondary">Practice phone</span><input v-model.trim="profile.document_phone" type="tel" autocomplete="tel" class="mt-2 min-h-touch w-full rounded-control border border-border bg-surface px-3" /></label>
          <label class="block sm:col-span-2"><span class="text-body-sm font-medium text-ink-secondary">Practice website</span><input v-model.trim="profile.practice_website" type="url" autocomplete="url" placeholder="https://" class="mt-2 min-h-touch w-full rounded-control border border-border bg-surface px-3" /></label>
          <label class="block sm:col-span-2"><span class="text-body-sm font-medium text-ink-secondary">Practice address</span><textarea v-model.trim="profile.practice_address" rows="3" autocomplete="street-address" class="mt-2 w-full rounded-control border border-border bg-surface px-3 py-2.5"></textarea></label>
          <FooterSettings v-model="profile.document_footer" :profile="profile" />
        </div>
        <div class="flex flex-wrap items-center gap-3"><button type="submit" :disabled="isSavingProfile || isLoadingProfile" class="min-h-touch px-4 py-2 rounded-control bg-action-link text-on-action text-body-sm font-medium disabled:opacity-50">{{ isSavingProfile ? 'Saving…' : 'Save details' }}</button><span v-if="profileSuccess" role="status" class="text-body-sm text-state-success">{{ profileSuccess }}</span><span v-if="profileError" role="alert" class="text-body-sm text-state-danger">{{ profileError }}</span></div>
      </form>
    </section>

    <section class="mb-12" ref="subscriptionPanel" id="subscription" style="scroll-margin-top:100px" data-testid="settings-subscription">
      <h2 class="text-caption sm:text-body-sm font-semibold uppercase tracking-wider text-ink-muted mb-4 px-1">Subscription</h2>
      <p v-if="!isLoadingSubscription && !billingError && !pass && !subscription && !legacyAccess" class="mb-3">The 14-day Professional trial is unavailable in this workspace. Your Free plan is unchanged.</p>
      <div v-if="pass?.available" class="mb-4 rounded-panel bg-brand-sage-soft p-5">
        <h3 class="font-semibold">Try Professional for 14 days</h3>
        <p class="my-3 text-body-sm">Explore unlimited active clients, unlimited standard summaries subject to fair use, 60 advanced AI actions and Professional dictation limits. No card or automatic charge. Your records stay available when Free limits resume.</p>
        <button type="button" class="button-primary" :disabled="isBillingBusy" @click="startPass">Start my 14-day trial</button>
      </div>
      <p v-else-if="pass?.active" role="status" class="mb-4 p-4 bg-brand-sage-soft rounded-panel">Professional trial ends {{ new Date(pass.endsAt).toLocaleString('en-GB') }}. {{ pass.remaining }} advanced trial AI actions remaining. Free limits resume automatically unless you subscribe.</p>
      <p v-else-if="pass?.endsAt" class="mb-3">Your trial has ended. Your records remain available.</p>
      <div class="bg-surface-elevated border border-border-muted rounded-panel p-4 sm:p-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="text-body font-medium text-ink">Helios Therapist</div>
            <div class="mt-1 text-body-sm text-ink-subtle">{{ subscriptionSummary }}</div>
            <div v-if="subscriptionDetail" class="mt-1 text-caption text-ink-subtle">{{ subscriptionDetail }}</div>
            <p v-if="subscription && ['active','trialing'].includes(subscription.status)" class="mt-2 text-caption text-ink-subtle">Professional includes up to 1,000 minutes of AI dictation per calendar month (UTC), subject to fair use.</p>
            <p v-if="!pass?.active && !legacyAccess && (!subscription || ['canceled','incomplete','incomplete_expired'].includes(subscription.status))" class="mt-2 text-caption text-ink-subtle">Free includes unlimited standard single-session summaries subject to fair use, plus 20 advanced AI actions and up to 60 minutes of dictation per calendar month (UTC). Across-session reviews and AI refinements use advanced actions. Sample practice is included.</p>
          </div>
          <div class="flex flex-wrap gap-2 sm:justify-end">
            <button v-if="subscription?.status === 'trialing' && !subscription.cancel_at_period_end" type="button" :disabled="isBillingBusy" @click="cancelTrial" class="min-h-touch px-4 py-2 rounded-control border border-border-muted text-body-sm font-medium text-state-danger disabled:opacity-50">{{ isBillingBusy ? 'Cancelling trial...' : 'Cancel trial' }}</button>
            <template v-else-if="subscription && ['active','trialing','past_due','unpaid','paused'].includes(subscription.status)">
              <button v-if="canSwitchToAnnual" type="button" :disabled="isBillingBusy" @click="switchToAnnual" class="min-h-touch px-4 py-2 rounded-control bg-action-link text-on-action text-body-sm font-medium disabled:opacity-50">{{ isBillingBusy ? 'Switching…' : 'Switch to annual — £290/year' }}</button>
              <button type="button" :disabled="isBillingBusy" @click="manageSubscription" class="min-h-touch px-4 py-2 rounded-control border border-border-muted text-body-sm font-medium text-action-link disabled:opacity-50">Manage subscription</button>
            </template>
            <template v-else-if="!subscription && legacyAccess">
              <button type="button" :disabled="isBillingBusy || isLoadingSubscription" @click="startSubscription" class="min-h-touch px-4 py-2 rounded-control bg-action-link text-on-action text-body-sm font-medium disabled:opacity-50">{{ isBillingBusy ? 'Opening checkout...' : 'Subscribe monthly — £29/month' }}</button>
              <button type="button" :disabled="isBillingBusy || isLoadingSubscription" @click="startAnnualSubscription" class="min-h-touch px-4 py-2 rounded-control border border-border-muted text-body-sm font-medium text-action-link disabled:opacity-50">Pay annually — £290/year</button>
            </template>
            <template v-else>
              <button type="button" :disabled="isBillingBusy || isLoadingSubscription" @click="startSubscription" class="min-h-touch px-4 py-2 rounded-control bg-action-link text-on-action text-body-sm font-medium disabled:opacity-50">{{ isBillingBusy ? 'Opening checkout...' : 'Upgrade — £29/month' }}</button>
              <button type="button" :disabled="isBillingBusy || isLoadingSubscription" @click="startAnnualSubscription" class="min-h-touch px-4 py-2 rounded-control border border-border-muted text-body-sm font-medium text-action-link disabled:opacity-50">Pay annually — £290/year</button>
            </template>
          </div>
        </div>
        <p v-if="billingError" role="alert" class="mt-3 text-body-sm text-state-danger">{{ billingError }}</p>
        <p v-if="billingSuccess" role="status" class="mt-3 text-body-sm text-state-success">{{ billingSuccess }}</p>
      </div>
    </section>

    <section class="mb-8 rounded-panel border border-border-muted p-4">
      <label class="flex items-start gap-3 text-body text-ink">
        <input type="checkbox" class="mt-1" :checked="!!consentAt" :disabled="savingConsent || !consentLoaded" @change="changeConsent">
        Send me occasional Helios product updates and practical tips.
      </label>
      <p class="mt-2 text-caption text-ink-muted" role="status">{{ consentStatus || 'You can change this preference here at any time.' }}</p>
    </section>
    <section class="mb-12"><h2 class="text-caption sm:text-body-sm font-semibold uppercase tracking-wider text-ink-muted mb-4 px-1">Account</h2><div class="bg-surface-elevated border border-border-muted rounded-panel p-4 flex items-center justify-between gap-4"><div><div class="text-body font-medium text-ink">Therapist account</div><div class="text-body-sm text-ink-subtle">Secure Supabase session</div></div><button @click="signOut" class="px-4 py-2 text-body-sm font-medium text-state-danger">Sign out</button></div></section>
  </div>
</template>

<script setup>
import FooterSettings from './documents/FooterSettings.vue'
import PracticeStripe from './PracticeStripe.vue'
import { computed, onMounted, ref } from 'vue'
import { CalendarDays, Image as ImageIcon, Video } from '@lucide/vue'
import { authenticatedFetch } from '../lib/api.js'
import { supabase } from '../lib/supabase.js'

const PROFILE_FIELDS='full_name,professional_title,practice_name,document_email,document_phone,practice_website,practice_address,document_footer,practice_logo_path'
const emptyProfile=()=>({full_name:'',professional_title:'',practice_name:'',document_email:'',document_phone:'',practice_website:'',practice_address:'',document_footer:'',practice_logo_path:null})
const profile=ref(emptyProfile()),isLoadingProfile=ref(true),isSavingProfile=ref(false),profileError=ref(''),profileSuccess=ref('')
const logoPreviewUrl=ref(''),logoError=ref(''),isUpdatingLogo=ref(false)
const googleStatus=ref('Not connected'),googleEmail=ref(''),lastSyncedGoogle=ref('Not synced yet'),isConnectingGoogle=ref(false),isLoadingStatus=ref(true)
const zoomStatus=ref('Not connected'),isConnectingZoom=ref(false),isLoadingZoomStatus=ref(true)
const subscriptionPanel = ref(null)
const pass = ref(null)
async function startPass() {
  if (isBillingBusy.value) return
  isBillingBusy.value = true
  billingError.value = ''
  try {
    const response = await authenticatedFetch('/api/billing/status', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start-trial' })
    })
    const data = await response.json()
    if (!response.ok || !data.pass?.active) throw new Error(data.error || 'Trial unavailable. Please refresh Settings.')
    pass.value = data.pass
    window.dispatchEvent(new Event("stripe-change"))
  } catch (error) {
    billingError.value = error.message
  } finally {
    isBillingBusy.value = false
  }
}
const subscription=ref(null),legacyAccess=ref(false),isLoadingSubscription=ref(true),isBillingBusy=ref(false),billingError=ref(''),billingSuccess=ref('')
const ANNUAL_PRICE_ID='price_1ULJ1uBCxePdT6Vno9ULJ9v0'
const isAnnualSubscription=computed(()=>subscription.value?.stripe_price_id===ANNUAL_PRICE_ID)
const canSwitchToAnnual=computed(()=>subscription.value?.status==='active'&&!subscription.value?.cancel_at_period_end&&!isAnnualSubscription.value)
const formatBillingDate=(value)=>value?new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):''
const subscriptionSummary=computed(()=>{if(isLoadingSubscription.value)return'Checking subscription...';if(pass.value?.active)return'Professional trial · no payment scheduled.';if(!subscription.value&&legacyAccess.value)return'Existing Helios account. Choose £29/month or £290/year (two months free).';if(!subscription.value||['canceled','incomplete_expired','incomplete'].includes(subscription.value.status))return'Free plan: up to five active clients, no payment card required. Upgrade to Professional for unlimited clients.';if(subscription.value.status==='trialing')return'Free trial';if(subscription.value.status==='active')return isAnnualSubscription.value?'£290/year':'£29/month';return subscription.value.status.replaceAll('_',' ')})
const subscriptionDetail=computed(()=>{if(!subscription.value)return'';if(subscription.value.cancel_at_period_end)return`Cancels ${formatBillingDate(subscription.value.trial_ends_at||subscription.value.current_period_ends_at)}`;if(subscription.value.status==='trialing'&&subscription.value.trial_ends_at)return`Trial ends ${formatBillingDate(subscription.value.trial_ends_at)}`;if(subscription.value.current_period_ends_at)return`Next billing date ${formatBillingDate(subscription.value.current_period_ends_at)}`;return''})

function notifyProfileChanged(){window.dispatchEvent(new CustomEvent('helios-profile-changed'))}
function formatSyncTime(value){if(!value)return'Not synced yet';const date=new Date(value),elapsed=Date.now()-date.getTime();if(elapsed>=0&&elapsed<60000)return'Synced just now';if(elapsed>=0&&elapsed<3600000)return`Last synced ${Math.floor(elapsed/60000)}m ago`;return`Last synced ${date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}`}
async function currentUser(){const {data:{user},error}=await supabase.auth.getUser();if(error)throw error;if(!user)throw new Error('Please sign in again.');return user}
async function refreshLogoPreview(){logoPreviewUrl.value='';if(!profile.value.practice_logo_path)return;const {data,error}=await supabase.storage.from('practice-branding').createSignedUrl(profile.value.practice_logo_path,3600);if(!error)logoPreviewUrl.value=data?.signedUrl||''}
const consentLoaded = ref(false)
async function emailPreference(subscribed) {
  const res = await authenticatedFetch('/api/signup/welcome', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'preference', subscribed })
  })
  const payload = await res.json()
  if (!res.ok || typeof payload.subscribed !== 'boolean') throw new Error('Preference unavailable')
  consentAt.value = payload.subscribed
  consentLoaded.value = true
  consentStatus.value = payload.syncPending ? 'Saved in Helios. Mailing list sync could not be confirmed.' : ''
}
const consentAt = ref(null), savingConsent = ref(false), consentStatus = ref('')
async function changeConsent(event) {
  const box = event.target
  const next = box.checked ? new Date().toISOString() : null
  savingConsent.value = true
  try {
    await emailPreference(!!next)
    if (!consentStatus.value) consentStatus.value = 'Email preference saved.'
  } catch {
    box.checked = !!consentAt.value
    consentStatus.value = 'Could not save your preference. Try again.'
  } finally { savingConsent.value = false }
}
async function loadProfile(){isLoadingProfile.value=true;profileError.value='';try{const user=await currentUser();const {data,error}=await supabase.from('profiles').select(PROFILE_FIELDS).eq('id',user.id).maybeSingle();if(error)throw error;profile.value={...emptyProfile(),...(data||{})};await refreshLogoPreview()}catch(error){profileError.value=error.message||'Unable to load your therapist profile.'}finally{isLoadingProfile.value=false}}
async function saveProfile(){isSavingProfile.value=true;profileError.value='';profileSuccess.value='';try{const user=await currentUser();const {error}=await supabase.from('profiles').update(profile.value).eq('id',user.id);if(error)throw error;profileSuccess.value='Details saved.';notifyProfileChanged()}catch(error){profileError.value=error.message||'Unable to save your therapist profile.'}finally{isSavingProfile.value=false}}
async function uploadLogo(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;logoError.value='';if(!['image/png','image/jpeg','image/webp'].includes(file.type)){logoError.value='Choose a PNG, JPEG or WebP image.';return}if(file.size>2*1024*1024){logoError.value='Logo must be 2 MB or smaller.';return}isUpdatingLogo.value=true;try{const user=await currentUser();const path=`${user.id}/logo`;const {error:uploadError}=await supabase.storage.from('practice-branding').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'3600'});if(uploadError)throw uploadError;const {error:updateError}=await supabase.from('profiles').update({practice_logo_path:path}).eq('id',user.id);if(updateError)throw updateError;profile.value.practice_logo_path=path;await refreshLogoPreview();notifyProfileChanged()}catch(error){logoError.value=error.message||'Unable to upload the practice logo.'}finally{isUpdatingLogo.value=false}}
async function removeLogo(){if(!confirm('Remove the practice logo?'))return;logoError.value='';isUpdatingLogo.value=true;try{const user=await currentUser();const path=profile.value.practice_logo_path;if(path){const {error:removeError}=await supabase.storage.from('practice-branding').remove([path]);if(removeError)throw removeError}const {error:updateError}=await supabase.from('profiles').update({practice_logo_path:null}).eq('id',user.id);if(updateError)throw updateError;profile.value.practice_logo_path=null;logoPreviewUrl.value='';notifyProfileChanged()}catch(error){logoError.value=error.message||'Unable to remove the practice logo.'}finally{isUpdatingLogo.value=false}}
async function fetchGoogleStatus(){isLoadingStatus.value=true;try{const response=await authenticatedFetch('/api/google/status');if(!response.ok)return;const data=await response.json();if(data.connected){googleEmail.value=data.email||'';googleStatus.value=['GOOGLE_TOKEN_EXPIRED','GOOGLE_REVOKED','GOOGLE_TOKEN_MISSING'].includes(data.error)?'Reconnect Required':'Connected';lastSyncedGoogle.value=formatSyncTime(data.last_synced_at)}else googleStatus.value='Not connected'}finally{isLoadingStatus.value=false}}
async function fetchZoomStatus(){isLoadingZoomStatus.value=true;try{const response=await authenticatedFetch('/api/zoom/status');const data=await response.json();zoomStatus.value=response.ok&&data.connected?'Connected':'Not connected'}finally{isLoadingZoomStatus.value=false}}
async function connectGoogle(){isConnectingGoogle.value=true;const response=await authenticatedFetch('/api/google/authorize',{method:'POST'});const data=await response.json();if(response.ok&&data.url)window.location.href=data.url;else isConnectingGoogle.value=false}
async function disconnectGoogle(){if(!confirm('Disconnect Google Calendar?'))return;const response=await authenticatedFetch('/api/google/disconnect',{method:'POST'});if(response.ok){googleStatus.value='Not connected';googleEmail.value='';lastSyncedGoogle.value='Not synced yet'}}
async function connectZoom(){isConnectingZoom.value=true;const response=await authenticatedFetch('/api/zoom/authorize',{method:'POST'});const data=await response.json();if(response.ok&&data.url)window.location.href=data.url;else isConnectingZoom.value=false}
async function disconnectZoom(){if(!confirm('Disconnect Zoom? Helios will no longer retrieve future Zoom transcripts.'))return;const response=await authenticatedFetch('/api/zoom/disconnect',{method:'POST'});if(response.ok)zoomStatus.value='Not connected'}
async function fetchSubscription(){isLoadingSubscription.value=true;billingError.value='';try{const response=await authenticatedFetch('/api/billing/status');const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to load subscription');pass.value=data.pass;subscription.value=data.subscription;legacyAccess.value=data.legacyAccess===true}catch(error){billingError.value=error.message||'Unable to load subscription.'}finally{isLoadingSubscription.value=false}}
async function openBillingUrl(path){isBillingBusy.value=true;billingError.value='';try{const response=await authenticatedFetch(path,{method:'POST'});const data=await response.json();if(!response.ok||!data.url)throw new Error(data.error||'Unable to open billing');window.location.href=data.url}catch(error){billingError.value=error.message||'Unable to open billing.';isBillingBusy.value=false}}
const startSubscription=()=>openBillingUrl('/api/billing/checkout')
const startAnnualSubscription=()=>openBillingUrl('/api/billing/annual')
const manageSubscription=()=>openBillingUrl('/api/billing/portal')
async function switchToAnnual(){
  if(!confirm('Switch to £290/year now? Stripe will credit any unused time from your current monthly period and charge the annual amount due today.'))return
  await openBillingUrl('/api/billing/annual')
}
async function cancelTrial(){
  if(!confirm(`Cancel your trial? You can keep using Helios until ${formatBillingDate(subscription.value.trial_ends_at)}, and you won't be charged when it ends.`))return
  isBillingBusy.value=true;billingError.value='';billingSuccess.value=''
  try{
    const response=await authenticatedFetch('/api/billing/cancel-trial',{method:'POST'})
    const data=await response.json()
    if(!response.ok||!data.cancel_at_period_end)throw new Error(data.error||'Unable to cancel trial')
    subscription.value={...subscription.value,cancel_at_period_end:true,trial_ends_at:data.trial_ends_at}
    billingSuccess.value='Your trial will end without a charge.'
  }catch(error){billingError.value=error.message||'Unable to cancel trial.'}
  finally{isBillingBusy.value=false}
}
const signOut=async()=>{await supabase.auth.signOut()}
onMounted(async () => {
  void emailPreference().catch(() => { consentStatus.value = 'Email preferences unavailable.' })
  await Promise.all([loadProfile(), fetchGoogleStatus(), fetchZoomStatus(), fetchSubscription()])
  if (window.location.hash === '#subscription') {
    subscriptionPanel.value?.scrollIntoView?.({ block: 'start' })
  }
})
</script>
