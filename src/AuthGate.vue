<template>
  <main v-if="recovering" class="min-h-screen bg-surface-muted flex items-center justify-center px-4 py-8 sm:p-6">
    <section class="w-full max-w-md rounded-panel bg-surface-elevated border border-border-muted p-6 sm:p-8">
      <router-link to="/" class="inline-flex items-center" aria-label="Helios home">
        <img src="/brand/helios-logo.png" alt="Helios" class="h-10 w-auto" />
      </router-link>
      <h1 class="mt-6 text-h1 font-semibold text-ink">Choose a new password</h1>
      <p class="mt-2 text-body text-ink-muted">Use at least 8 characters.</p>
      <form class="mt-6 space-y-4" @submit.prevent="updatePassword">
        <div class="relative">
          <input id="recovery-password" v-model="newPassword" :type="showNewPassword ? 'text' : 'password'" name="new-password" required minlength="8" autocomplete="new-password" autocapitalize="none" spellcheck="false" aria-label="New password" class="min-h-12 w-full rounded-panel border border-border px-3 pr-16 text-ink caret-action-link outline-none focus:border-action-link focus:ring-2 focus:ring-state-selected" />
          <button type="button" class="absolute inset-y-0 right-0 min-w-14 px-3 text-body font-medium text-action-link" @click="showNewPassword = !showNewPassword">{{ showNewPassword ? 'Hide' : 'Show' }}</button>
        </div>
        <button type="submit" :disabled="submitting" class="button-primary action-large w-full disabled:opacity-50">{{ submitting ? 'Saving…' : 'Save new password' }}</button>
      </form>
      <p v-if="errorMessage" class="mt-4 rounded-panel bg-state-danger-surface p-3 text-body text-state-danger">{{ errorMessage }}</p>
    </section>
  </main>

  <router-view v-else-if="route.meta.public && !returning" />

  <main v-else-if="!supabase" class="min-h-screen bg-state-danger-surface flex items-center justify-center p-4">
    <div class="max-w-md w-full rounded-panel bg-surface p-6 border border-state-danger/20 text-center">
      <h1 class="text-h2 font-semibold text-state-danger mb-2">Configuration Error</h1>
      <p class="text-ink-secondary">Supabase URL or Anon Key is missing. Check your .env file.</p>
    </div>
  </main>

  <main v-else-if="authLoading" class="min-h-screen bg-surface-muted flex items-center justify-center p-4">
    <p class="text-body text-ink-muted">Opening Helios…</p>
  </main>

  <main v-else-if="session && billingLoading" class="min-h-screen bg-surface-muted flex items-center justify-center p-4">
    <p class="text-body text-ink-muted" role="status">Checking your access…</p>
  </main>

  <main v-else-if="session && billingError" class="min-h-screen bg-surface-muted flex items-center justify-center px-4 py-8">
    <section class="w-full max-w-md rounded-panel bg-surface-elevated border border-border-muted p-6 sm:p-8 text-center">
      <h1 class="text-h2 font-semibold text-ink">We couldn’t check your access</h1>
      <p class="mt-3 text-body text-ink-muted" role="alert">{{ billingError }}</p>
      <button type="button" :disabled="billingBusy" class="mt-5 min-h-11 w-full rounded-panel border border-border px-4 text-body font-medium text-action-link disabled:opacity-50" @click="checkBilling">Try again</button>
      <button type="button" class="mt-2 min-h-11 w-full text-body text-ink-muted" @click="supabase.auth.signOut()">Sign out</button>
    </section>
  </main>

  <main v-else-if="session && !billingAllowed" class="min-h-screen bg-surface-muted flex items-center justify-center px-4 py-8">
    <section class="w-full max-w-md rounded-panel bg-surface-elevated border border-border-muted p-6 sm:p-8">
      <h1 class="text-h1 font-semibold text-ink">Workspace access unavailable</h1>
      <p class="mt-3 text-body text-ink-muted">We couldn't confirm your account access. Free accounts do not require a payment card. Please try again.</p>
      <button type="button" :disabled="billingBusy" class="mt-3 min-h-11 w-full text-body font-medium text-action-link disabled:opacity-50" @click="checkBilling">Check access again</button>
      <button type="button" class="mt-2 min-h-11 w-full text-body text-ink-muted" @click="supabase.auth.signOut()">Sign out</button>
    </section>
  </main>

  <template v-else-if="session">
    <FirstVisit v-if="showWelcome && route.path === '/overview'" @done="showWelcome = false" />
    <AppShell v-else data-testid="workspace-shell"><router-view :key="route.name === 'SessionWorkspace' ? [route.params.clientId,route.params.sessionId,route.query.transcriptId || ''].join(':') : route.name === 'ClientWorkspace' ? String(route.params.clientId) : undefined" /></AppShell>
    <GlobalWhisperFallback />
  </template>

  <main v-else data-testid="login-page" class="min-h-screen bg-surface-muted flex items-center justify-center px-4 py-8 sm:p-6">
    <section class="w-full max-w-md rounded-panel bg-surface-elevated border border-border-muted p-6 sm:p-8">
      <router-link to="/" class="inline-flex items-center" aria-label="Helios home">
        <img src="/brand/helios-logo.png" alt="Helios" class="h-11 w-auto" />
      </router-link>
      <h1 class="sr-only">Helios</h1>
      <p v-if="trialEntry" class="mt-6 text-body text-ink-muted">Your 14-day Professional trial starts only when you choose Start my 14-day trial in Settings → Subscription. No card required.</p>
      <p v-else class="mt-6 text-body text-ink-muted">{{ mode === 'signup' ? 'Start Free: up to five active clients. No payment card required.' : 'Sign in to your therapist workspace.' }}</p>

      <div class="mt-6 grid grid-cols-2 rounded-panel bg-surface-muted p-1" role="tablist" aria-label="Account access">
        <router-link :to="trialSignIn" class="min-h-11 rounded-control px-3 text-[14px] font-semibold flex items-center justify-center transition-colors duration-standard ease-out" :class="mode === 'signin' ? 'bg-surface-elevated text-ink' : 'text-ink-muted'">Sign in</router-link>
        <router-link :to="trialEntry ? '/get-started?redirect=%2Fsettings%23subscription' : '/get-started'" class="min-h-11 rounded-control px-3 text-[14px] font-semibold flex items-center justify-center transition-colors duration-standard ease-out" :class="mode === 'signup' ? 'bg-surface-elevated text-ink' : 'text-ink-muted'">Create account</router-link>
      </div>

      <button v-if="googleEnabled" type="button" class="button-secondary action-large mt-6 w-full justify-center" :disabled="submitting" @click="continueGoogle">Continue with Google</button>
      <p v-if="googleEnabled" class="mt-4 text-center text-caption text-ink-muted">or use email</p>
      <form class="mt-6 space-y-4" @submit.prevent="submit">
        <label v-if="mode === 'signup'" class="block">
          <span class="text-body font-medium text-ink-secondary">Full name</span>
          <input v-model.trim="fullName" type="text" required autocomplete="name" class="mt-2 min-h-12 w-full rounded-panel border border-border bg-surface-elevated px-3 text-ink caret-action-link outline-none focus:border-action-link focus:ring-2 focus:ring-state-selected" />
        </label>

        <label class="block">
          <span class="text-body font-medium text-ink-secondary">Email address</span>
          <input
            :id="mode === 'signin' ? 'account-email' : 'signup-email'"
            v-model.trim="email"
            type="email"
            :name="mode === 'signin' ? 'username' : 'email'"
            required
            :autocomplete="mode === 'signin' ? 'username' : 'email'"
            autocapitalize="none"
            spellcheck="false"
            inputmode="email"
            class="mt-2 min-h-12 w-full rounded-panel border border-border bg-surface-elevated px-3 text-ink caret-action-link outline-none focus:border-action-link focus:ring-2 focus:ring-state-selected"
          />
        </label>

        <label class="block">
          <span class="text-body font-medium text-ink-secondary">Password</span>
          <div class="relative mt-2">
            <input
              :id="mode === 'signin' ? 'account-password' : 'signup-password'"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              :name="mode === 'signin' ? 'password' : 'new-password'"
              required
              minlength="8"
              :autocomplete="mode === 'signup' ? 'new-password' : 'current-password'"
              autocapitalize="none"
              spellcheck="false"
              class="min-h-12 w-full rounded-panel border border-border px-3 pr-16 text-ink caret-action-link outline-none focus:border-action-link focus:ring-2 focus:ring-state-selected"
            />
            <button type="button" class="absolute inset-y-0 right-0 min-w-14 px-3 text-body font-medium text-action-link" @click="showPassword = !showPassword">{{ showPassword ? 'Hide' : 'Show' }}</button>
          </div>
          <span v-if="mode === 'signup'" class="mt-1 block text-caption text-ink-subtle">At least 8 characters</span>
        </label>



        <p v-if="mode === 'signup'" class="text-caption leading-5 text-ink-muted">
          Before creating an account, please review the
          <router-link to="/terms" class="font-medium text-action-link underline underline-offset-2">Terms of Service</router-link>
          and
          <router-link to="/privacy" class="font-medium text-action-link underline underline-offset-2">Privacy Notice</router-link>.
        </p>

        <button type="submit" :disabled="submitting" class="button-primary action-large w-full hover:bg-action-link-hover disabled:opacity-50">{{ submitting ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in' }}</button>
      </form>

      <button v-if="mode === 'signin'" type="button" :disabled="submitting || !email" class="mt-4 min-h-11 w-full text-body font-medium text-action-link disabled:text-ink-subtle" @click="resetPassword">Forgot your password?</button>

      <p v-if="message" class="mt-4 rounded-panel bg-state-success-surface p-3 text-body text-state-success">{{ message }}</p>
      <p v-if="errorMessage" class="mt-4 rounded-panel bg-state-danger-surface p-3 text-body text-state-danger">{{ errorMessage }}</p>
    </section>
  </main>
</template>

<script setup>
import { clearInboxReturnContexts } from './lib/transcriptInboxNavigation.js'
import { defineAsyncComponent, computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
const AppShell = defineAsyncComponent(() => import('./layouts/AppShell.vue'))
const GlobalWhisperFallback = defineAsyncComponent(() => import('./components/ui/GlobalWhisperFallback.vue'))
import { initialCallback, callbackKind, rememberGoogle, takeGoogle } from './lib/authReturn.js'
import { supabase } from './lib/supabase.js'

import FirstVisit from './components/FirstVisit.vue'
import { onboarding, googleAvailable } from './lib/onboarding.js'
const showWelcome = ref(false)
const googleEnabled = ref(false)
const route = useRoute()
const router = useRouter()
const callback = initialCallback || callbackKind({ pathname: route.path, hash: route.hash || '', search: window.location.search })
const pendingTarget = takeGoogle()
const returning = ref((route.path === '/' || route.path === '/sign-in') &&
  callback !== 'recovery' && Boolean(callback || pendingTarget))
const session = ref(null)
const authLoading = ref(true)
const recovering = ref(false)
const newPassword = ref('')
const showNewPassword = ref(false)
const trialEntry = computed(() => route.query.redirect === '/settings#subscription')
const trialSignIn = computed(() => trialEntry.value ? '/sign-in?redirect=%2Fsettings%23subscription' : '/sign-in')
const mode = ref(route.meta.authEntry === 'signup' ? 'signup' : 'signin')
const fullName = ref('')
const email = ref('')
const password = ref('')
watch(() => route.meta.authEntry, async entry => {
  if (entry && supabase) googleEnabled.value = await googleAvailable()
}, { immediate: true })

async function continueGoogle() {
  if (submitting.value) return
  submitting.value = true
  clearFeedback()
  try {
    const callback = new URL('/sign-in', window.location.origin)
    const target = authRedirectTarget()
    if (target !== '/overview') callback.searchParams.set('redirect', target)
    rememberGoogle(target)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google', options: { redirectTo: callback.toString() }
    })
    if (error) throw error
  } catch {
    takeGoogle()
    errorMessage.value = 'Google sign-in is unavailable. Try again or use your email.'
    submitting.value = false
  }
}
const showPassword = ref(false)
const submitting = ref(false)
const message = ref('')
const errorMessage = ref('')
const billingLoading = ref(true)
const billingAllowed = ref(false)
const billingSubscription = ref(null)
const billingBusy = ref(false)
const billingError = ref('')
let authSubscription
const handleExpiryRef = ref(null)

const isRecoveryLink = () => {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const queryParams = new URLSearchParams(window.location.search)
  return hashParams.get('type') === 'recovery' || queryParams.get('type') === 'recovery'
}

const clearFeedback = () => {
  message.value = ''
  errorMessage.value = ''
}

// Return to the same deployed site (Preview or Production) after email confirmation.
// Supabase Auth must allowlist preview callback URLs before live preview signup tests.
const authEmailRedirectUrl = () => mode.value === 'signup' && trialEntry.value
  ? new URL(trialSignIn.value, window.location.origin).toString()
  : new URL('/sign-in', window.location.origin).toString()

const authRedirectTarget = () => {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  return redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/overview'
}

const syncAuthEntry = async () => {
  if (!route.meta.authEntry) return
  mode.value = route.meta.authEntry
  password.value = ''
  showPassword.value = false
  if (!errorMessage.value.includes('expired')) clearFeedback()
  if (!returning.value && !recovering.value && !authLoading.value && session.value) await router.replace(authRedirectTarget())
}

watch(() => route.fullPath, syncAuthEntry)
watch([session, authLoading], async () => {
  if (!returning.value && !recovering.value && !authLoading.value && session.value && route.meta.authEntry) await router.replace(authRedirectTarget())
})

const checkBilling = async () => {
  const token = session.value?.access_token
  if (!token) return
  billingLoading.value = true
  billingError.value = ''
  try {
    const introduction = onboarding()
    const response = await fetch('/api/billing/status', { headers: { Authorization: `Bearer ${token}` } })
    const data = await response.json()
    const welcome = await introduction
    if (token !== session.value?.access_token) return
    if (!response.ok) throw new Error(data.error || 'Unable to check subscription')
    showWelcome.value = welcome?.welcome === true
    billingSubscription.value = data.subscription
    billingAllowed.value = data.hasWorkspaceAccess === true
  } catch (error) {
    if (token !== session.value?.access_token) return
    billingAllowed.value = false
    billingError.value = error.message || 'Unable to check subscription'
  } finally {
    if (token === session.value?.access_token) billingLoading.value = false
  }
}

watch(session, (nextSession) => {
  showWelcome.value = false
  billingAllowed.value = false
  if (nextSession) checkBilling()
  else { billingLoading.value = true; billingSubscription.value = null }
})

const openBilling = async () => {
  if (billingBusy.value || billingError.value) return
  billingBusy.value = true
  try {
    const response = await fetch(billingSubscription.value ? '/api/billing/portal' : '/api/billing/checkout', { method: 'POST', headers: { Authorization: `Bearer ${session.value.access_token}` } })
    const data = await response.json()
    if (!response.ok || !data.url) throw new Error(data.error || 'Unable to open Stripe checkout')
    window.location.assign(data.url)
  } catch (error) {
    billingError.value = error.message || 'Unable to open Stripe checkout'
    billingBusy.value = false
  }
}

const openAnnualBilling = async () => {
  if (billingBusy.value || billingError.value) return
  billingBusy.value = true
  try {
    const response = await fetch('/api/billing/annual', { method: 'POST', headers: { Authorization: `Bearer ${session.value.access_token}` } })
    const data = await response.json()
    if (!response.ok || !data.url) throw new Error(data.error || 'Unable to open annual billing')
    window.location.assign(data.url)
  } catch (error) {
    billingError.value = error.message || 'Unable to open annual billing'
    billingBusy.value = false
  }
}

const notifySignup = async (accessToken) => {
  if (!accessToken) return
  try {
    await fetch('/api/signup/welcome', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` }
    })
  } catch (error) {
    console.warn('[Signup welcome] notification unavailable', error)
  }
}

onMounted(async () => {
  recovering.value = callback === 'recovery' || isRecoveryLink()
  if (!supabase) {
    errorMessage.value = 'Helios authentication is not configured.'
    authLoading.value = false
    return
  }

  const listener = supabase.auth.onAuthStateChange((event, nextSession) => {
    if (event === 'PASSWORD_RECOVERY') {
      recovering.value = true
      clearFeedback()
    }
    if (event === 'SIGNED_IN' && nextSession?.access_token) {
      notifySignup(nextSession.access_token)
    }
    if (event === 'SIGNED_OUT' || session.value?.user?.id !== nextSession?.user?.id) clearInboxReturnContexts()
    if (event === 'SIGNED_OUT') {
      const currentError = errorMessage.value
      clearFeedback()
      if (currentError && currentError.includes('expired')) errorMessage.value = currentError
      if (!isRecoveryLink()) recovering.value = false
    }
    session.value = nextSession
    if (!returning.value) authLoading.value = false
  })
  authSubscription = listener.data.subscription

  const { data, error } = await supabase.auth.getSession()
  if (error) errorMessage.value = error.message
  session.value = data.session
  if (returning.value && !recovering.value) {
    if (session.value && !error && callback !== 'error') {
      await router.replace(pendingTarget || (route.path === '/' ? '/overview' : authRedirectTarget()))
    } else {
      session.value = null
      await router.replace('/sign-in')
      errorMessage.value = 'Sign-in did not finish. Please try again or sign in with email.'
    }
  }
  returning.value = false
  authLoading.value = false

  handleExpiryRef.value = async (event) => {
    errorMessage.value = event.detail.message
    session.value = null
    await router.replace('/sign-in')
  }
  window.addEventListener('helios-session-expired', handleExpiryRef.value)
})

onUnmounted(() => {
  authSubscription?.unsubscribe()
  if (handleExpiryRef.value) window.removeEventListener('helios-session-expired', handleExpiryRef.value)
})

const submit = async () => {
  submitting.value = true
  clearFeedback()
  try {
    if (mode.value === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: email.value,
        password: password.value,
        options: {
          emailRedirectTo: authEmailRedirectUrl(),
          data: { full_name: fullName.value, marketing_email_consent: false }
        }
      })
      if (error) throw error
      if (!data.session) {
        password.value = ''
        if (trialEntry.value) await router.replace(trialSignIn.value)
        else await router.replace('/sign-in')
        message.value = 'If this email can be used to create an account, you’ll receive a confirmation link. Check your inbox before signing in. If you already have a Helios account, use your existing password or reset it below.'
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.value, password: password.value })
      if (error) {
        throw new Error('Email or password is incorrect. If you just created an account, confirm your email before signing in. You can also reset your password below.')
      }
    }
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    submitting.value = false
  }
}

const updatePassword = async () => {
  submitting.value = true
  clearFeedback()
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword.value })
    if (error) throw error
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) throw signOutError
    session.value = null
    recovering.value = false
    newPassword.value = ''
    email.value = ''
    password.value = ''
    window.history.replaceState({}, document.title, '/sign-in')
    await router.replace('/sign-in')
    message.value = 'Password updated. Sign in with your new password.'
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    submitting.value = false
  }
}

const resetPassword = async () => {
  submitting.value = true
  clearFeedback()
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.value, { redirectTo: authEmailRedirectUrl() })
    if (error) throw error
    message.value = 'Check your email for the password reset link.'
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    submitting.value = false
  }
}
</script>
