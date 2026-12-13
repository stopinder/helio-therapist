import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({executablePath:process.env.CHROME || undefined,args:['--no-sandbox']})
try {
 const origin=process.env.TOUR_ORIGIN||'http://localhost:5181'
 for (const width of [375,1024,1440]) {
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
   if(path==='/'){
    const practice=page.getByRole('region',{name:'Built by psychotherapists, for psychotherapists.'})
    assert.ok(await practice.isVisible())
    assert.match(await practice.innerText(), /Helios is part of Chrysalis Therapy Services/)
    const menu=page.locator('.menu-button')
    const compact=await menu.isVisible()
    assert.ok(await page.locator('header a[href="#tour"]').isVisible())
    assert.ok(await page.locator('.landing-header').evaluate(el=>el.offsetHeight<=82))
    if(compact) await menu.click()
    for(const target of ['/security','/help/stripe','#tour','#pricing-cta']){
      assert.ok(await page.locator('header a[href="'+target+'"]').isVisible(),target)
    }
    if(compact) await menu.click()
    await page.locator('header a[href="#tour"]').click()
    const video=page.locator('#tour video')

    await page.waitForFunction(()=>document.querySelector('#tour video').currentTime>0)
    assert.ok(await video.evaluate(el=>el.getBoundingClientRect().top>=0 && el.getBoundingClientRect().bottom<=innerHeight))
    await video.evaluate(el=>el.pause())
    await page.locator('.hero-section a[href="#tour"]').click()
    await page.waitForFunction(()=>!document.querySelector('#tour video').paused)
    await video.evaluate(el=>el.pause())
    if(compact) await menu.click()
    await page.locator('header a[href="#pricing-cta"]').click()
    await page.locator('.trial-plan a').click()
    await page.waitForURL('**/get-started?**')
    assert.equal(new URL(page.url()).searchParams.get('redirect'),'/settings#subscription')
   }
   console.log(width,path,'ok')
  }
  assert.deepEqual(errors,[])
  await page.close()
 }
} finally { await browser.close() }
