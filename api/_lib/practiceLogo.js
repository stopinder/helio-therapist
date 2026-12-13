export async function practiceLogo(db,userId){
  // Never take a storage path from the document or request.
  const {data:profile,error}=await db.from('profiles').select('practice_logo_path').eq('id',userId).single()
  if(error)throw error
  const path=profile?.practice_logo_path
  if(!path)return null
  try{
    if(path!==userId+'/logo')throw Error()
    const {data:file,error:failed}=await db.storage.from('practice-branding').download(path)
    if(failed || !file || file.size>2*1024*1024)throw Error()
    const {default:sharp}=await import('sharp')
    const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000})
    const meta=await image.metadata()
    if(!['jpeg','png','webp'].includes(meta.format))throw Error()
    const {data,info}=await image.rotate().resize(608,304,{fit:'inside',withoutEnlargement:true})
      .png().toBuffer({resolveWithObject:true})
    return {width:info.width,height:info.height,png:data.toString('base64')}
  }catch{
    throw Object.assign(Error('Practice logo unavailable. Check Settings or turn off the logo for this document.'),{status:422})
  }
}
