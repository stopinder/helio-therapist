const maxText=50000
const tooLarge='Choose a shorter template (up to 50,000 characters).'
async function word(bytes){
  const {unzipSync,strFromU8}=await import('fflate')
  const path='word/document.xml'
  const xml=unzipSync(bytes,{filter:entry=>{
    if(entry.name!==path)return false
    if(entry.originalSize>8*1024*1024)throw Error()
    return true
  }})[path]
  if(!xml)throw Error()
  const source=strFromU8(xml)
  if(/<!DOCTYPE/i.test(source))throw Error()
  const doc=new DOMParser().parseFromString(source,'application/xml')
  if(doc.querySelector('parsererror'))throw Error()
  const tag=node=>node.localName.split(':').pop()
  const paragraphs=Array.from(doc.querySelectorAll('*')).filter(n=>tag(n)==='p')
  return paragraphs.map(p=>Array.from(p.querySelectorAll('*'))
    .map(n=>tag(n)==='t'?n.textContent:tag(n)==='tab'?' ':tag(n)==='br'?'\n':'')
    .join('').trim()).filter(Boolean).join('\n\n')
}
async function pdf(bytes){
  const pdfjs=await import('pdfjs-dist/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task=pdfjs.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true})
  try{
    const doc=await task.promise
    if(doc.numPages>50)throw new RangeError('Choose a PDF with 50 pages or fewer.')
    const pages=[]
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i)
      const {items}=await page.getTextContent()
      let text='',last
      for(const item of items){
        if(!item.str && !item.hasEOL)continue
        const y=item.transform[5]
        if(last!==undefined && Math.abs(y-last)>item.height*1.6)text=text.trimEnd()+'\n\n'
        else if(last!==undefined && Math.abs(y-last)>item.height*.6 && !text.endsWith('\n'))text+='\n'
        text+=item.str+(item.hasEOL?'\n':'')
        last=y
      }
      pages.push(text.trim())
      page.cleanup()
      if(pages.join('\n\n').length>maxText)throw new RangeError(tooLarge)
    }
    if(pages.some(p=>!p))throw new RangeError('A page has no selectable text. Remove blank pages or run OCR on scanned pages first.')
    return pages.join('\n\n')
  }finally{await task.destroy()}
}
export async function importTemplate(file){
  if(!/\.(docx|pdf)$/i.test(file.name))throw Error('Choose a PDF or save your Word file as .docx first.')
  if(file.size>10*1024*1024)throw Error('Choose a file up to 10 MB.')
  let body
  try{
    const bytes=new Uint8Array(await file.arrayBuffer())
    body=await (/\.pdf$/i.test(file.name)?pdf:word)(bytes)
  }catch(e){
    if(e instanceof RangeError)throw e
    throw Error('Could not read this file. Try an unlocked PDF or a Word .docx document.')
  }
  if(!body.trim())throw Error('No editable text found. Try a document with selectable text.')
  if(body.length>maxText)throw Error(tooLarge)
  return body
}
