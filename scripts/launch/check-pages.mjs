import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({executablePath:process.env.CHROME || undefined,args:['--no-sandbox']})
try {
 const origin=process.env.TOUR_ORIGIN||'http://localhost:5181'
 for (const width of [375,1440]) {
  const page=await browser.newPage({viewport:{width,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  for(const path of ['/tour','/pilot','/security','/help/stripe','/help/zoom','/privacy','/terms','/']) {
   await page.goto(origin+path,{waitUntil:'domcontentloaded'})
   await page.locator('h1').first().waitFor({timeout:15000})
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)
   assert.ok(overflow<=1,path+' overflows by '+overflow)
   if (path==='/tour'){
    assert.equal(await page.locator('details li').count(),12)
    await page.getByRole('button',{name:'Ask Helios'}).click()
    await page.waitForFunction(()=>document.querySelector('video').currentTime>=50,null,{timeout:5000})
   }
   if(path==='/pilot')assert.match(await page.locator('a[href^="mailto:"]').first().getAttribute('href'),/subject=.*&body=/)
   console.log(width,path,'ok')
  }
  assert.deepEqual(errors,[])
  await page.close()
 }
} finally { await browser.close() }
