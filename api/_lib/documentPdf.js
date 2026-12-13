import {signatureSections} from '../../src/lib/signaturePosition.js'
import {logoDimensions} from '../../src/lib/letterhead.js'
import {validInk} from '../../src/lib/signature.js'
import {footerParts} from '../../src/lib/therapistFooter.js';
import { SUMMARY_HEADINGS, summaryBodyToRichContent, safeResourceUrl } from '../../src/lib/summaryAuthoring.js';
import fs from 'node:fs';
import PDFDocument from 'pdfkit';

const FONT_REGULAR=new URL('../../node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff',import.meta.url);
const FONT_BOLD=new URL('../../node_modules/@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff',import.meta.url);

function text(value){return String(value??'').replace(/\r\n?/g,'\n');}
function formatDate(value){if(!value)return'';const date=new Date(`${value}T00:00:00Z`);return Number.isNaN(date.getTime())?text(value):new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date);}
function metadataLines(draft){const period=draft.period_start?`${formatDate(draft.period_start)}${draft.period_end?` – ${formatDate(draft.period_end)}`:''}`:'';return[[draft.client_name,'Client'],[draft.recipient,'Recipient'],[draft.purpose,'Purpose'],[period,'Period']].filter(([value])=>text(value).trim());}
function isClientDocument(draft){return !draft.scope||draft.scope==='client';}
function isSessionSummary(draft){return draft.document_type==='session_summary';}
function pageBottom(pdf){return pdf.page.height-pdf.page.margins.bottom;}
function pageCapacity(pdf){return pageBottom(pdf)-pdf.page.margins.top;}
function ensureSpace(pdf,height){
  const needed=Math.max(0,Number(height)||0);
  if(pdf.y>pdf.page.margins.top+1&&pdf.y+needed>pageBottom(pdf))pdf.addPage();
}
function textHeight(pdf,value,options){return pdf.heightOfString(text(value),options);}
function renderPlainHeading(pdf,value,pageWidth){
  const options={width:pageWidth,lineGap:2};
  pdf.font('NotoSansBold').fontSize(12).fillColor('#111827');
  ensureSpace(pdf,textHeight(pdf,value,options)+24);
  pdf.text(text(value),options);
  pdf.moveDown(0.55);
}
function renderPlainParagraph(pdf,value,pageWidth){
  const options={width:pageWidth,align:'left',lineGap:3};
  pdf.font('NotoSans').fontSize(10.5).fillColor('#111827');
  const height=textHeight(pdf,value,options);
  if(height<=pageCapacity(pdf)-4)ensureSpace(pdf,height+10);
  pdf.text(text(value),options);
  pdf.moveDown(0.8);
}

function footerLayout(pdf,draft) {
  const page=draft.content?.page
  const label=page?.version===1 ? text(page.footer).trim()
    : isSessionSummary(draft)?'Helio Therapist · Session summary':isClientDocument(draft)?'Helio Therapist · Confidential clinical document':'Helio Therapist · Document'
  const width=pdf.page.width-pdf.page.margins.left-pdf.page.margins.right
  const {name,role,details}=footerParts(label,page?.linkedFooter)
  const leftWidth=name && details ? Math.floor(width*0.45) : width
  const gap=18
  const rightWidth=name ? width-leftWidth-gap : width
  const lines=[]
  function block(value,x,y,w,font,size,align='left'){
    if(!value)return 0
    const options={width:w,align,lineGap:1.5}
    pdf.font(font).fontSize(size)
    lines.push({value,x,y,font,size,options})
    return pdf.heightOfString(value,options)
  }
  const nameHeight=block(name,0,0,leftWidth,'NotoSansBold',10)
  const leftHeight=nameHeight+block(role,0,nameHeight,leftWidth,'NotoSans',8.5)
  const rightHeight=block(details,width-rightWidth,0,rightWidth,'NotoSans',8.5,name?'right':'left')
  const height=Math.max(leftHeight,rightHeight)
  if(rightHeight && leftHeight)for(const line of lines)line.y+=(height-(line.x?rightHeight:leftHeight))/2
  if(height>180)throw new Error('Shorten the document footer before exporting.')
  // PDFKit uses the document margins for subsequent pages.
  const bottom=Math.max(64,Math.ceil(height)+60)
  pdf.options.margins.bottom=bottom
  pdf.page.margins.bottom=bottom
  return {lines,width,height}
}

function addBufferedFooters(pdf,{lines,width,height}){
  const range=pdf.bufferedPageRange()
  for(let index=range.start;index<range.start+range.count;index+=1){
    pdf.switchToPage(index)
    const {margins}=pdf.page
    const originalBottom=margins.bottom
    margins.bottom=0
    const y=pdf.page.height-34-height
    pdf.save().font('NotoSans').fontSize(8).fillColor('#52666b')
    if(lines.length){
      pdf.moveTo(margins.left,y-8).lineTo(margins.left+width,y-8).lineWidth(0.6).strokeColor('#bdcecc').stroke()
      for(const line of lines){
        pdf.font(line.font).fontSize(line.size).fillColor(line.font==='NotoSansBold'?'#183d42':'#52666b')
          .text(line.value,margins.left+line.x,y+line.y,line.options)
      }
    }
    const pageNumber=index-range.start+1
    pdf.font('NotoSans').fontSize(8).text(`${pageNumber} / ${range.count}`,margins.left,pdf.page.height-24,{width,align:'right',lineBreak:false})
    pdf.restore()
    margins.bottom=originalBottom
  }
}

function inlineText(node){
  if(!node)return'';
  if(node.type==='text')return text(node.text);
  if(node.type==='hardBreak')return'\n';
  return (node.content||[]).map(inlineText).join('');
}

function listItemText(node){
  const parts=[];
  for(const child of node.content||[]){
    if(child.type==='paragraph'||child.type==='heading')parts.push(inlineText(child));
  }
  return parts.filter(Boolean).join(' ');
}

function richParagraphSegments(node){
  if(node?.type==='hardBreak')return [{text:'\n'}];
  if(node?.type==='text'){
    let href=null;const mark=node.marks?.find(item=>item.type==='link');
    if(mark?.attrs?.href)try{href=safeResourceUrl(mark.attrs.href)}catch{}
    return [{text:text(node.text),href}];
  }
  return (node?.content||[]).flatMap(richParagraphSegments);
}
function renderParagraphSegments(pdf,node,options){
  const parts=richParagraphSegments(node).filter(part=>part.text);
  parts.forEach((part,index)=>pdf.text(part.text,{...options,continued:index<parts.length-1,link:part.href||null,underline:Boolean(part.href)}));
}

function renderRichNodes(pdf,nodes,pageWidth,{indent=0}={}){
  for(let nodeIndex=0;nodeIndex<(nodes||[]).length;nodeIndex+=1){
    const node=nodes[nodeIndex];
    if(!node)continue;
    if(node.type==='pageBreak'){
      if(pdf.y>pdf.page.margins.top+2)pdf.addPage();
      continue;
    }
    if(node.type==='horizontalRule'){
      ensureSpace(pdf,20);
      pdf.moveTo(pdf.x,pdf.y).lineTo(pdf.x+pageWidth-indent,pdf.y).lineWidth(0.7).strokeColor('#d1d5db').stroke();
      pdf.moveDown(0.8);
      continue;
    }
    if(node.type==='heading'){
      const level=Number(node.attrs?.level||2);
      const size=level<=2?14:12;
      const value=inlineText(node).trim();
      if(value){
        const options={width:pageWidth-indent,lineGap:2};
        pdf.font('NotoSansBold').fontSize(size).fillColor('#111827');
        const headingHeight=textHeight(pdf,value,options);
        const nextNode=(nodes||[])[nodeIndex+1];
        let keepWithNext=18;
        if(nextNode?.type==='paragraph'){
          const nextValue=inlineText(nextNode).trim();
          if(nextValue){
            pdf.font('NotoSans').fontSize(10.5);
            keepWithNext=Math.min(textHeight(pdf,nextValue,{width:pageWidth-indent,lineGap:2.5}),36);
          }
        }
        pdf.font('NotoSansBold').fontSize(size).fillColor('#111827');
        ensureSpace(pdf,headingHeight+keepWithNext+8);
        pdf.text(value,options);
      }
      pdf.moveDown(0.45);
      continue;
    }
    if(node.type==='paragraph'){
      const value=inlineText(node);
      if(value.trim()){
        const options={width:pageWidth-indent,align:'left',lineGap:2.5};
        pdf.font('NotoSans').fontSize(10.5).fillColor('#111827');
        const height=textHeight(pdf,value,options);
        if(height<=pageCapacity(pdf)-4)ensureSpace(pdf,height+8);
        renderParagraphSegments(pdf,node,options);
      }else{
        pdf.moveDown(0.55);
      }
      pdf.moveDown(0.35);
      continue;
    }
    if(node.type==='blockquote'){
      const value=(node.content||[]).map(inlineText).join('\n').trim();
      if(value){
        const options={width:pageWidth-indent-12,lineGap:2.5};
        pdf.font('NotoSans').fontSize(10.5);
        const height=textHeight(pdf,value,options);
        if(height<=pageCapacity(pdf)-4)ensureSpace(pdf,height+10);
        const x=pdf.x;
        const y=pdf.y;
        pdf.save().strokeColor('#cfd8dc').lineWidth(2).moveTo(x,y).lineTo(x,y+height).stroke().restore();
        pdf.font('NotoSans').fontSize(10.5).fillColor('#52616b').text(value,x+12,y,options);
        pdf.moveDown(0.6);
      }
      continue;
    }
    if(node.type==='bulletList'||node.type==='orderedList'){
      let index=node.attrs?.start || 1;
      for(const item of node.content||[]){
        if(item.type!=='listItem')continue;
        const value=listItemText(item);
        const prefix=node.type==='orderedList'?`${index}. `:'• ';
        if(value){
          const options={indent:12,width:pageWidth-indent-12,lineGap:2.5};
          pdf.font('NotoSans').fontSize(10.5).fillColor('#111827');
          const height=textHeight(pdf,`${prefix}${value}`,options);
          if(height<=pageCapacity(pdf)-4)ensureSpace(pdf,height+6);
          pdf.text(`${prefix}${value}`,options);
        }
        pdf.moveDown(0.25);
        index+=1;
      }
      pdf.moveDown(0.35);
      continue;
    }
    if(node.content?.length)renderRichNodes(pdf,node.content,pageWidth,{indent});
  }
}

function renderPlainBody(pdf,body,pageWidth){
  if(!body){
    pdf.font('NotoSans').fontSize(10.5).fillColor('#6b7280').text('No document body supplied.');
    return;
  }
  for(const paragraph of body.split(/\n{2,}/)){
    const normalized=paragraph.trim();
    if(!normalized)continue;
    const lines=normalized.split('\n');
    const firstLine=lines[0].trim();
    if(SUMMARY_HEADINGS.has(firstLine)&&lines.length>1){
      renderPlainHeading(pdf,firstLine,pageWidth);
      const remainder=lines.slice(1).join('\n').trim();
      if(remainder)renderPlainParagraph(pdf,remainder,pageWidth);
      continue;
    }
    const isHeading=normalized.length<=90&&!normalized.includes('\n')&&(/^(what we discussed|key understanding|agreed actions|what to carry forward|session\s|summary|background|progress|recommendations?|plan|assessment|clinical|purpose|outcome)/i.test(normalized)||SUMMARY_HEADINGS.has(normalized));
    if(isHeading)renderPlainHeading(pdf,normalized,pageWidth);
    else renderPlainParagraph(pdf,normalized,pageWidth);
  }
}

export async function buildDocumentPdf(draft,logo=null){
  const chunks=[];
  const fallback=isSessionSummary(draft)?'Session summary':isClientDocument(draft)?'Client document':'Document';
  const page=draft.content?.page?.version===1 ? draft.content.page : null
  const pdf=new PDFDocument({size:'A4',bufferPages:true,margins:{top:54,bottom:64,left:58,right:58},info:{Title:page?text(page.heading||'Document'):text(draft.title||fallback),Author:'Helio',Subject:page?'':text(draft.purpose||draft.document_type||fallback),Creator:'Helio Therapist'}});
  pdf.on('data',chunk=>chunks.push(chunk));
  const done=new Promise((resolve,reject)=>{pdf.on('end',()=>resolve(Buffer.concat(chunks)));pdf.on('error',reject);});
  pdf.registerFont('NotoSans',fs.readFileSync(FONT_REGULAR));
  pdf.registerFont('NotoSansBold',fs.readFileSync(FONT_BOLD));

  const pageWidth=pdf.page.width-pdf.page.margins.left-pdf.page.margins.right;
  const footer=footerLayout(pdf,draft)
  if(page){
    for(const [key,limit,size,font] of [['header',500,11,'NotoSansBold'],['heading',160,16,'NotoSans'],['details',600,10.5,'NotoSans']]){
      const value=text(page[key]).slice(0,limit).trim()
      if(key==='header' && page.showLogo && logo){
        const dims=logoDimensions(logo,page.logoSize)
        const width=dims.width*.75,height=dims.height*.75,left=pdf.page.margins.left,top=pdf.y
        pdf.image(Buffer.from(logo.png,'base64'),left,top,{width,height})
        if(value)pdf.font(font).fontSize(size).fillColor('#18333c').text(value,left+width+12,top,{width:pageWidth-width-12,lineGap:2})
        pdf.x=left
        pdf.y=Math.max(pdf.y,top+height)+14
        continue
      }
      if(!value)continue
      pdf.font(font).fontSize(size).fillColor('#18333c').text(value,{width:pageWidth,lineGap:2})
      pdf.moveDown(0.9)
    }
  }else{
    pdf.font('NotoSansBold').fontSize(9).fillColor('#6b7280').text(isSessionSummary(draft)?'SESSION SUMMARY':'HELIO THERAPIST',{characterSpacing:1.2});
    pdf.moveDown(0.8);
    pdf.font('NotoSansBold').fontSize(22).fillColor('#111827').text(text(draft.title||fallback),{width:pageWidth});
    pdf.moveDown(0.8);

    const meta=metadataLines(draft);
    if(meta.length){
      for(const [value,label] of meta){
        pdf.font('NotoSansBold').fontSize(9).fillColor('#4b5563').text(`${label}:`,{continued:true});
        pdf.font('NotoSans').fillColor('#111827').text(` ${text(value)}`);
      }
      pdf.moveDown(0.8);
    }

    pdf.moveTo(pdf.x,pdf.y).lineTo(pdf.x+pageWidth,pdf.y).lineWidth(0.7).strokeColor('#d1d5db').stroke();
    pdf.moveDown(1.1);

  }
  const richContent=draft.content?.richContent;
  const signed = validInk(draft.content?.signature)
  const [before, after] = signatureSections(richContent?.content || [], signed ? draft.content.signaturePosition : null)
  if(richContent?.type==='doc'&&Array.isArray(richContent.content))renderRichNodes(pdf,before,pageWidth);
  else if(isSessionSummary(draft))renderRichNodes(pdf,summaryBodyToRichContent(draft.content?.body||'').content,pageWidth);
  else renderPlainBody(pdf,text(draft.content?.body||'').trim(),pageWidth);

  if(signed){
    ensureSpace(pdf,54)
    pdf.save().translate(pdf.page.margins.left,pdf.y+3).scale(0.3125).lineWidth(2.5).lineCap('round').lineJoin('round')
    for(const [first,...rest] of draft.content.signature){
      pdf.moveTo(...first)
      for(const point of rest)pdf.lineTo(...point)
      pdf.stroke('#18333c')
    }
    pdf.restore()
    pdf.y += 54
    if(after.length)renderRichNodes(pdf,after,pageWidth)
  }
  addBufferedFooters(pdf,footer);
  pdf.end();
  return done;
}
