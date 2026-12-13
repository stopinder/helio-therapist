// Keep the existing profile text field compatible with free-text footers.
const prefix = 'helios-footer-v1:'
export function readFooter(value='') {
  const empty = { credentials:'', body:'', number:'', extra:'' }
  if (value?.startsWith(prefix)) {
    try {
      const data = JSON.parse(value.slice(prefix.length))
      if (Object.keys(empty).every(key=>typeof data?.[key]==='string')) return data
    } catch { /* Treat unrecognised values as the original footer text. */ }
  }
  return {...empty,extra:value || ''}
}
export function writeFooter(fields) {
  return prefix + JSON.stringify(fields)
}
export function therapistFooter(profile={}) {
  const {credentials,body,number,extra}=readFooter(profile.footer)
  const line = parts => parts.map(value=>value?.trim().replace(/\s+/g,' ')).filter(Boolean).join(' · ')
  return [
    line([profile.fullName,credentials,profile.professionalTitle]),
    line([body,number.trim() ? 'Registration no. '+number : '']),
    line([profile.address]),
    extra.trim()
  ].filter(Boolean).join('\n')
}

// Share the same visible text and grouping between the editor and PDF.
export function footerParts(value='',linked=false) {
  const clean=String(value || '').trim()
  if(!linked || !clean)return {name:'',role:'',details:clean}
  const [first,...rest]=clean.split('\n')
  const [name,...role]=first.split(' · ')
  return {name,role:role.join(' · '),details:rest.join('\n')}
}
