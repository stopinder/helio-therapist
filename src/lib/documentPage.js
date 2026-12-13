import {therapistFooter} from './therapistFooter.js'
// The filing title and client linkage stay outside the printable page.
export function pageFor({saved,profile={},kind,title='',client='',recipient='',purpose='',period=''}) {
  const branding={showLogo:Boolean(profile.logo || profile.logoError),logoSize:'medium'}
  if(saved?.version===1)return {...branding,...saved,...(saved.linkedFooter?{footer:therapistFooter(profile)}:{})}
  const letter=['gp','correspondence','attendance','referral','marketing_letter','care_letter','other'].includes(kind)
  const report=['progress','progress_report','clinical_summary','session_summary','across_session_review'].includes(kind)
  return {
    version:1,...branding,
    header:[profile.practiceName || profile.fullName,profile.professionalTitle,
      [profile.email,profile.phone,profile.website].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
    heading:letter?'':title,
    details:[recipient, report && client,report && period,report && purpose].filter(Boolean).join('\n'),
    linkedFooter:true,
    footer:therapistFooter(profile)
  }
}
