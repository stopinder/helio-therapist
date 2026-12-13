<script setup>
import PublicPageShell from '../components/PublicPageShell.vue'
</script>
<template>
  <PublicPageShell title="Use Stripe with Helios" eyebrow="Practice payments" summary="Review payments from your existing Stripe account. Connecting your practice is separate from paying for Helios.">
    <section><h2 class="type-subsection">Connect your practice</h2>
      <ol class="mt-3 list-decimal pl-6 space-y-2">
        <li>Sign in to an eligible Helios workspace and open <RouterLink to="/settings" class="underline">Settings</RouterLink>.</li>
        <li>Under Connections, select Connect Stripe. Choose your practice account and review the read-only permissions on Stripe.</li>
        <li>Approve installation and return to Helios. Open Practice → Payments, then select All dates to check past transactions.</li>
      </ol>
    </section>
    <section><h2 class="type-subsection">Check a payment</h2>
      <p class="mt-2">Filter by client or date and search by name or status. Compare received amounts with refunds, outstanding invoices and processing fees. Payout dates can differ from payment dates. To take a payment or issue a refund, use Stripe directly.</p>
    </section>
    <section><h2 class="type-subsection">Disconnect or troubleshoot</h2>
      <p class="mt-2">If installation is unavailable, check your Helios subscription and Stripe account permissions. Public installation depends on Marketplace availability. Keep a working connection in place.</p>
      <p class="mt-2">To disconnect, open Connection settings and review the confirmation. Disconnecting removes saved payment links to clients and agreed fees in Helios. To revoke access at Stripe, uninstall Helios in Stripe or revoke a previously supplied restricted key.</p>
      <p class="mt-2">For help, email <a class="underline" href="mailto:hello@helio.works">hello@helio.works</a>. Never send an API key or client details.</p>
    </section>
  </PublicPageShell>
</template>
