import {test, expect} from '@playwright/test'

// Run with the existing localhost Playwright configuration. No account or records required.
for (const width of [390, 1366]) {
  test('Helios visual scale at '+width, async ({page})=>{
    await page.setViewportSize({width,height:900})
    await page.goto('/')
    const hero = page.locator('.hero-actions .button')
    await expect(hero).toHaveCount(2)
    async function check(control, height, size, weight){
      await expect(control).toHaveCSS('min-height',height+'px')
      await expect(control).toHaveCSS('font-size',size+'px')
      await expect(control).toHaveCSS('font-weight',String(weight))
      expect(await control.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
    }
    for (const button of await hero.all()) await check(button,48,15,600)
    await expect(page.locator('.landing-shell')).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)
    // Mount a scoped style fixture using the same production stylesheet.
    await page.evaluate(()=>{
      const fixture=document.createElement('section')
      fixture.className='helio-workspace'
      fixture.id='scale-test'
      fixture.innerHTML='<h1 class="type-page-title">Client</h1><h2 class="text-h2">Section</h2><button class="button-primary">Start session</button><button class="button-secondary action-compact">Open session</button><nav class="ui-tabs"><button aria-pressed="true">Notes</button><button>Transcript</button></nav>'
      document.body.append(fixture)
    })
    const ui=page.locator('#scale-test')
    await check(ui.locator('.button-primary'),44,14,600)
    await check(ui.locator('.action-compact'),36,13,500)
    await check(ui.locator('nav button').first(),44,14,600)
    await check(ui.locator('nav button').last(),44,14,500)
    await expect(ui.locator('h1')).toHaveCSS('font-size','28px')
    await expect(ui.locator('h2')).toHaveCSS('font-size','22px')
    await expect(ui.locator('.button-primary')).toHaveCSS('border-radius','10px')
  })
}
