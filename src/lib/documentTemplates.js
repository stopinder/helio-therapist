export const DOCUMENT_TEMPLATES = [
  { id:'agreement', label:'Therapy agreement', scope:'practice', eyebrow:'THERAPY AGREEMENT', title:'Therapy Agreement', purpose:'Working agreement', intro:'This agreement sets out the practical and professional basis for our work together.', sections:[['Our work together','Use this section to describe the therapeutic approach, boundaries and what the client can expect.'],['Appointments and cancellations','Set out appointment length, cancellation notice and any relevant fees.'],['Confidentiality','Explain confidentiality and the circumstances in which information may need to be shared.'],['Contact between sessions','Explain how and when the practice can be contacted between appointments.']] },
  { id:'consent_form', label:'Consent form', scope:'practice', eyebrow:'CONSENT', title:'Consent to Therapy', purpose:'Informed consent', intro:'Please read this document carefully. It records the information needed to make an informed decision about therapy.', sections:[['About therapy','Describe the nature and purpose of the service.'],['Confidentiality and records','Explain how information and records are handled.'],['Consent','Record the points the client is being asked to understand and agree to.']] },
  { id:'information_sheet', label:'Information sheet', scope:'practice', eyebrow:'CLIENT INFORMATION', title:'Information for Clients', purpose:'Client information', intro:'Practical information about the service and what to expect.', sections:[['About the service','Introduce the practice and therapeutic service.'],['Appointments','Add practical appointment information.'],['Getting in touch','Add appropriate contact information and response expectations.']] },
  { id:'marketing_letter', label:'Welcome letter', scope:'prospect', eyebrow:'INTRODUCTION', title:'Welcome', purpose:'Initial enquiry communication', intro:'Thank you for getting in touch. This document introduces the service and explains the next steps.', sections:[['How I can help','Describe the service in clear, accessible language.'],['What happens next','Explain consultation, availability or booking steps.']] },
  { id:'other', label:'Blank professional document', scope:'practice', eyebrow:'DOCUMENT', title:'Untitled Document', purpose:'', intro:'', sections:[['','']] }
]
export function getDocumentTemplate(id){return DOCUMENT_TEMPLATES.find(template=>template.id===id)||DOCUMENT_TEMPLATES[DOCUMENT_TEMPLATES.length-1]}
export function templateBody(template){return [template.intro,...template.sections.flatMap(([heading,body])=>[heading,body])].filter(Boolean).join('\n\n')}
export function bodyBlocks(body=''){return String(body).split(/\n{2,}/).map(value=>value.trim()).filter(Boolean)}

const correspondence = [
  ['gp', 'GP letter', 'Dear Dr [surname],\n\nRe: [client reference]\n\nI am writing to you about [reason for writing].\n\n[Relevant information and request]\n\nYours sincerely,\n[therapist name]'],
  ['referral', 'Referral letter', 'Dear [service or clinician],\n\nI would like to refer [client name] for [support requested].\n\nReason for referral\n\n[Current concerns and relevant history]\n\n[Agreed next steps and contact arrangements]\n\nYours sincerely,\n[therapist name]'],
  ['progress', 'Progress report', 'Agreed aims\n\n[What we set out to work on]\n\nProgress\n\n[Changes and remaining concerns]\n\nNext steps\n\n[Agreed plan and review date]'],
  ['attendance', 'Attendance confirmation', 'To whom it may concern,\n\nI confirm that [client name] attended [number] appointment(s) on [dates].\n\nYours faithfully,\n[therapist name]'],
  ['correspondence', 'Client correspondence', 'Dear [client name],\n\n[Message]\n\nWarm regards,\n[therapist name]'],
].map(([key,label,body]) => ({key,label,body,title:label,id:'other',clientOnly:true}))

export function documentChoices(documents = []) {
  return [
    ...correspondence,
    {key:'session_summary',id:'session_summary',label:'Prepare for client',clientOnly:true},
    {key:'across_session_review',id:'across_session_review',label:'Longitudinal clinical record',clientOnly:true},
    ...DOCUMENT_TEMPLATES.map(t => ({...t,key:t.id,body:templateBody(t)})),
    ...documents.filter(isCustomTemplate).map(d => ({
      clientOnly:/\[(client (name|email|address|reference)|name)\]/.test([d.content.body,d.content.page?.header,d.content.page?.heading,d.content.page?.details,d.content.page?.footer].join('\n')),
      key:d.id,id:'other',label:d.title,title:d.title,body:d.content.body,
      page:d.content.page,richContent:d.content.richContent,purpose:d.purpose,custom:true
    }))
  ]
}
export function isCustomTemplate(d) {
  return d.scope === 'practice' && !d.clientId && d.content?.isTemplate === true
}
