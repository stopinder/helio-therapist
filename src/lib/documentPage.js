// The filing title and client linkage stay outside the printable page.
export function pageFor({saved,profile={},kind,title='',client='',recipient='',purpose='',period=''}) {
  if(saved?.version===1)return {...saved}
  const letter=['gp','correspondence','attendance','referral','marketing_letter','care_letter','other'].includes(kind)
  const report=['progress','progress_report','clinical_summary','session_summary','across_session_review'].includes(kind)
  return {
    version:1,
    header:[profile.practiceName || profile.fullName,profile.professionalTitle,
      [profile.email,profile.phone,profile.website].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
    heading:letter?'':title,
    details:[recipient, report && client,report && period,report && purpose].filter(Boolean).join('\n'),
    footer:[profile.address,profile.footer].filter(Boolean).join(' · ').replace(/\s+/g,' ').slice(0,100)
  }
}
