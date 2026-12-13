import { test, expect } from '@playwright/test'

test('headings and paragraphs stay clear of automatic and manual page gaps', async ({page}) => {
  await page.goto('/e2e/fixtures/document-pagination.html')
  await expect(page.locator('.document-auto-page-gap').first()).toBeVisible()
  for (const width of [650, 460, 800]) {
    await page.setViewportSize({width, height:800})
    await page.locator('.ProseMirror p').first().press('End')
    await page.keyboard.type(' more')
    await expect.poll(() => page.evaluate(() => {
      const blocks = [...document.querySelectorAll('.ProseMirror > :is(h2,p)')]
      const gaps = [...document.querySelectorAll('.document-auto-page-gap')]
      if (gaps.length < 2 || blocks.length !== 48) return false
      return gaps.every(gap => {
        const {top, bottom} = gap.getBoundingClientRect()
        return blocks.every((block, i) => {
          const start = block.getBoundingClientRect().top
          const end = (block.matches('h2') ? blocks[i+1] : block).getBoundingClientRect().bottom
          return end <= top || start >= bottom
        })
      })
    })).toBe(true)
  }
})
