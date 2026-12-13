// Fixed 480 × 144 drawing space. Never accept arbitrary SVG or image URLs.
export function validInk(lines) {
  let total=0
  return Array.isArray(lines) && lines.length>0 && lines.length<=64 &&
    lines.every(line=>Array.isArray(line) && line.length>=2 && (total+=line.length)<=1600 &&
      line.every(point=>Array.isArray(point) && point.length===2 &&
        point.every((v,i)=>Number.isInteger(v) && v>=0 && v<=(i?144:480))))
}
export function signaturePng(lines){
  if(!validInk(lines))throw Error('Invalid signature')
  const canvas=document.createElement('canvas')
  canvas.width=960
  canvas.height=288
  const ctx=canvas.getContext('2d')
  ctx.scale(2,2)
  ctx.strokeStyle='#18333c'
  ctx.lineWidth=2.5
  ctx.lineJoin=ctx.lineCap='round'
  for(const [first,...rest] of lines){
    ctx.beginPath()
    ctx.moveTo(...first)
    for(const point of rest)ctx.lineTo(...point)
    ctx.stroke()
  }
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0))
}
