import {authenticatedFetch} from './api.js'
async function withLogo(row){
  const profile=presentDocumentProfile(row)
  if(!row?.practice_logo_path)return profile
  try{
    const response=await authenticatedFetch('/api/documents?logo=1')
    if(!response.ok)throw Error()
    profile.logo=(await response.json()).logo
  }catch{profile.logoError=true}
  return profile
}
import {therapistFooter} from './therapistFooter.js'
import { supabase } from './supabase.js'

const FIELDS='id,full_name,role,practice_name,professional_title,document_email,document_phone,practice_website,practice_address,document_footer,practice_logo_path'
const EMPTY={fullName:'',practiceName:'',professionalTitle:'',email:'',phone:'',website:'',address:'',footer:''}
function db(){if(!supabase)throw new Error('Supabase is not configured');return supabase}
export function presentDocumentProfile(row){return row?{fullName:row.full_name||'',practiceName:row.practice_name||'',professionalTitle:row.professional_title||'',email:row.document_email||'',phone:row.document_phone||'',website:row.practice_website||'',address:row.practice_address||'',footer:row.document_footer||''}:{...EMPTY}}
export function profileDisplay(profile={}){return{heading:(profile.practiceName||profile.fullName||'Therapist').trim(),subheading:[profile.fullName&&profile.practiceName?profile.fullName:'',profile.professionalTitle].filter(Boolean).join(' · '),contact:[profile.email,profile.phone,profile.website].filter(Boolean).join(' · '),address:profile.address||'',footer:therapistFooter(profile)||profile.practiceName||profile.fullName||'Therapist'}}
export async function getDocumentProfile(){const client=db();const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw userError||new Error('Please sign in again');const {data,error}=await client.from('profiles').select(FIELDS).eq('id',user.id).maybeSingle();if(error)throw error;return withLogo(data)}
export const loadDocumentProfile=getDocumentProfile
export async function saveDocumentProfile(profile){const client=db();const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw userError||new Error('Please sign in again');const payload={full_name:(profile.fullName||'').trim(),practice_name:(profile.practiceName||'').trim(),professional_title:(profile.professionalTitle||'').trim(),document_email:(profile.email||'').trim(),document_phone:(profile.phone||'').trim(),practice_website:(profile.website||'').trim(),practice_address:(profile.address||'').trim(),document_footer:(profile.footer||'').trim(),updated_at:new Date().toISOString()};const {data,error}=await client.from('profiles').update(payload).eq('id',user.id).select(FIELDS).maybeSingle();if(error)throw error;if(!data)throw new Error('Your therapist profile could not be found. Please sign in again.');return withLogo(data)}
