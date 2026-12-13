import {signatureSections} from './signaturePosition.js'
import {logoDimensions} from './letterhead.js'
import {Table,TableRow,TableCell,WidthType,TableLayoutType,Document,Paragraph,TextRun,Footer,ImageRun,Packer,PageBreak,PageNumber,BorderStyle} from 'docx'
import {signaturePng,validInk} from './signature.js'

function runs(text,style={}){
  return String(text??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').split(/\r?\n/).map((text,i)=>new TextRun({...style,text,break:i?1:0}))
}
function inline(node,style){
  if(node.type==='hardBreak')return [new TextRun({break:1})]
  if(node.type==='text'){
    const marks=new Set(node.marks?.map(m=>m.type))
    return runs(node.text,{...style,bold:style.bold || marks.has('bold'),italics:style.italics || marks.has('italic')})
  }
  return (node.content||[]).flatMap(n=>inline(n,style))
}
function blocks(nodes,depth=0,quote=false){
  return nodes.flatMap(node=>{
    const children=node.content||[]
    if(node.type==='pageBreak')return [new Paragraph({children:[new PageBreak()]})]
    if(node.type==='horizontalRule')return [new Paragraph({border:{bottom:rule}})]
    if(node.type==='blockquote')return blocks(children,depth+1,true)
    if(node.type==='orderedList'||node.type==='bulletList'){
      return children.flatMap((item,i)=>blocks(item.content.map((child,j)=>j?child:{...child,
        prefix:node.type==='bulletList'?'•  ':String((node.attrs?.start||1)+i)+'.  '}),depth+1,quote))
    }
    const heading=node.type==='heading'
    return [new Paragraph({indent:{left:depth*320},keepNext:heading,
      children:[...runs(node.prefix),...inline(node,{bold:heading,italics:quote,size:heading?28:22})]})]
  })
}
const rule={style:BorderStyle.SINGLE,size:5,color:'C1CFCD',space:6}
function letterhead(page,logo){
  const size=logoDimensions(logo,page.logoSize)
  const data=Uint8Array.from(atob(logo.png),c=>c.charCodeAt(0))
  const image=new ImageRun({type:'png',data,transformation:size})
  if(!page.header?.trim())return new Paragraph({children:[image],keepNext:true})
  const width=11906-2320
  const first=(size.width+16)*15
  const none={style:BorderStyle.NONE,size:0,color:'FFFFFF'}
  function cell(w,children){
    return new TableCell({width:{size:w,type:WidthType.DXA},children:[new Paragraph({children,keepNext:true})]})
  }
  return new Table({
    width:{size:width,type:WidthType.DXA},columnWidths:[first,width-first],layout:TableLayoutType.FIXED,
    margins:{top:0,bottom:0,left:0,right:0},
    borders:{top:none,bottom:none,left:none,right:none,insideHorizontal:none,insideVertical:none},
    rows:[new TableRow({cantSplit:true,children:[
      cell(first,[image]),cell(width-first,runs(page.header,{size:23,bold:true,color:'18333C'}))
    ]})]
  })
}
export function wordDocument({page={},body,richContent,signature,signaturePosition},logo=null){
  const children=[]
  for(const [key,size] of [['header',23],['heading',34],['details',21]]){
    if(key==='header' && page.showLogo && logo)children.push(letterhead(page,logo))
    else if(page[key]?.trim())children.push(new Paragraph({children:runs(page[key],{size,bold:key!=='details',color:'18333C'}),keepNext:true}))
  }
  const signed = validInk(signature)
  const [before, after] = signatureSections(richContent?.content || [], signed ? signaturePosition : null)
  if(richContent?.type==='doc' && richContent.content?.length)children.push(...blocks(before))
  else for(const p of body.split(/\n{2,}/))children.push(new Paragraph({children:runs(p)}))
  if(signed)children.push(new Paragraph({children:[new ImageRun({type:'png',data:signaturePng(signature),transformation:{width:200,height:60}})]}))
  if(after.length)children.push(...blocks(after))
  const footer=new Footer({children:[new Paragraph({border:{top:rule},children:runs(page.footer,{size:17,color:'435D61'}),spacing:{after:0}}),
    new Paragraph({alignment:'right',children:[new TextRun({size:16,children:[PageNumber.CURRENT,' / ',PageNumber.TOTAL_PAGES]})]})]})
  return new Document({creator:'Helios',styles:{default:{document:{run:{font:'Calibri',size:22},paragraph:{spacing:{after:160,line:285}}}}},
    sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1080,left:1160,right:1160,bottom:1750,footer:500}}},footers:{default:footer},children}]})
}
export async function downloadWord(form,logo){
  const blob=await Packer.toBlob(wordDocument(form,logo))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download='Document.docx'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
