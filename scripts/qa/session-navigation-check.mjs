// Explicit preview-only gate; synthetic component tests, no account writes.
if(process.env.VERCEL_ENV!=='preview'||!['codex/session-reflection-navigation','codex/competitive-readiness','codex/calendar-navigation-fix','codex/competitive-capture-hardening'].includes(process.env.VERCEL_GIT_COMMIT_REF))process.exit(0)
const {spawnSync}=await import('node:child_process')
for(const args of [
  ['--test','test/session-navigation-separation.test.js','test/session-entry.test.js','test/client-workspace-simplified.test.js','test/client-workspace-live-overview.test.js','test/session-history-review.test.js','test/video-provider-labels.test.js','test/manual-transcript-import.test.js','test/help-catalogue.test.js','test/competitive-readiness.test.js','test/landing-analytics.test.js','test/calendar-route-recovery.test.js','test/competitive-capture-hardening.test.js'],
  ['node_modules/vitest/vitest.mjs','run','src/components/workspace/__tests__/ClientWorkspaceHeader.spec.js','src/components/workspace/__tests__/SessionReflectionNavigation.spec.js','src/views/Transcripts.navigation.spec.js','src/views/Payments.spec.js','src/views/Calendar.sidebar.spec.js','src/components/SessionAudioCapture.spec.js']
]){
  const result=spawnSync(process.execPath,args,{stdio:'inherit'})
  if(result.status!==0)throw Error('Session navigation QA failed')
}
console.info('Session navigation QA passed')
