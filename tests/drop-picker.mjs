import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.TEST_BASE_URL || 'http://localhost:5173/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '跳过教学' }).click()
  await page.getByRole('button', { name: '查看示范案例' }).click()
  await page.locator('.chapter-row').nth(1).locator('button').first().click()

  const source = page.locator('.mini-characters button[draggable="true"]').first()
  const target = page.locator('.writing-surface')
  const firstParagraph = target.locator('p').first()
  const before = await target.locator('.character-token').count()
  const beforeFirstParagraph = await firstParagraph.locator('.character-token').count()
  const beforeName = await target.locator('.character-token[data-form="name"]').count()
  const drop = () => source.dragTo(target, { targetPosition: { x: 260, y: 90 } })

  await drop()
  await page.getByText('选择引用形式').waitFor()
  assert.equal(await target.locator('.character-token').count(), before)
  await page.getByRole('button', { name: '取消插入' }).click()
  assert.equal(await target.locator('.character-token').count(), before)

  await drop()
  await page.locator('.drop-form-list button').filter({ hasText: '称呼2' }).click()
  assert.equal(await target.locator('.character-token').count(), before + 1)
  assert.equal(await firstParagraph.locator('.character-token').count(), beforeFirstParagraph + 1)
  const addressToken = target.locator('.character-token').filter({ hasText: '阿澈哥' })
  assert.equal(await addressToken.count(), 1)
  assert.match(await addressToken.getAttribute('data-form'), /^address:/)

  await addressToken.click()
  await page.locator('.address-extra input').first().fill('小澈')
  await page.getByRole('button', { name: '保存角色' }).click()
  assert.equal(await target.locator('.character-token').filter({ hasText: '小澈' }).count(), 1)

  await drop()
  await page.locator('.drop-form-list button').filter({ hasText: '本名' }).click()
  assert.equal(await target.locator('.character-token[data-form="name"]').count(), beforeName + 1)
  console.log('✓ 拖放后选择称呼、本名和取消插入，落点与改名同步正常')
} finally {
  await browser.close()
}
