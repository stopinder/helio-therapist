// Run from the repository root with Vite running. Only public, fictional examples.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const scenes=JSON.parse(readFileSync('src/lib/tour.json','utf8'))
const browser=await chromium.launch({executablePath:process.env.CHROME || undefined,args:['--no-sandbox']})
const dir=mkdtempSync(join(tmpdir(),'helios-'))
try {
const p=await browser.newPage({deviceScaleFactor:1.6,viewport:{width:1600,height:960}})
await p.goto(process.env.TOUR_ORIGIN||'http://localhost:5181/',{waitUntil:'networkidle'})
const cards=await browser.newPage({viewport:{width:1600,height:900}})
for(const [i,[category,title,body,selector]] of scenes.entries()){
 let img
 if(selector==='docs'){
   const {readFileSync}=await import('node:fs')
   img='data:image/webp;base64,'+[1,2,3,4,5].map(n=>readFileSync('src/assets/documents-landing-'+n+'.b64','utf8').trim()).join('')
 }else if(selector==='end')img=await p.locator('header img').first().evaluate(e=>e.src)
 else {
  const box=p.locator(selector).first()
  await box.waitFor({timeout:4000})
  img='data:image/png;base64,'+(await box.screenshot({animations:'disabled'})).toString('base64')
 }
 await cards.setContent(`<style>
 *{box-sizing:border-box}body{margin:0;color:#102f3a;background:#faf9f4;font:30px/1.48 'Open Sans',sans-serif}
 main{display:grid;grid-template-columns:610px 1fr;height:900px}
 section,aside{display:flex;flex-direction:column;justify-content:center;padding:65px}
 aside{background:radial-gradient(ellipse at 70% 20%,#256264,#0b3040);align-items:center;padding:42px}
 img{max-width:100%;max-height:730px;border-radius:20px;box-shadow:0 20px 60px #031d2b55;background:white}
 b{font: bold 22px 'Open Sans';letter-spacing:3px;text-transform:uppercase;color:#16766e}
 h1{font:normal 68px/1.06 'Liberation Serif';letter-spacing:-2px;margin:26px 0}
 footer,header{position:absolute;left:65px}header{top:46px;font: bold 43px 'Liberation Serif'}footer{bottom:42px;font-size:21px}
 .bar{position:absolute;bottom:0;background:#f8ad5a;width:${(i+1)*100/12}%;height:9px}
 </style><main><header>Helios</header><section><b>${category}</b><h1>${title}</h1>${body}</section><aside><img style="${selector==='end'?'padding:48px;width:74%':'width:auto;object-fit:contain;background:transparent'}" src="${img}"></aside><footer>${String(i+1).padStart(2,'0')} / 12 &nbsp; · &nbsp; helio.works &nbsp; · &nbsp; Fictional examples</footer></main><div class="bar"></div>`)
 await cards.locator('img').evaluate(el=>el.decode())
 await cards.screenshot({path:join(dir,i+'.png')})
 console.log(i,selector)
}
const run=args=>execFileSync('ffmpeg',['-loglevel','error','-y',...args],{stdio:'inherit'})
for(let i=0;i<12;i++) run(['-loop','1','-framerate','20','-i',dir+'/'+i+'.png','-t','10','-vf','fade=t=in:d=0.25:color=0x10333d,fade=t=out:st=9.75:d=0.25:color=0x10333d,format=yuv420p','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16',dir+'/'+i+'.mp4'])
writeFileSync(dir+'/list',scenes.map((_,i)=>'file '+i+'.mp4').join('\n'))
run(['-f','concat','-safe','0','-i',dir+'/list','-c','copy','-movflags','+faststart','public/helios-tour.mp4'])
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}
