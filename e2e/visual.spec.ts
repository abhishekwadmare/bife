// Screenshots of every page for design review (not part of the normal run).
// Run: npx playwright test --grep @visual   -> test-results/screens/<viewport>/*.png
import { ADMIN, LEARNER_PASSWORD, apiSignUp, approve, learnerEmail } from './fixtures'
import { expect, signIn, test, typeAnswer } from './test'

test('@visual every page', async ({ page, browser }, info) => {
  test.setTimeout(120_000)
  const dir = `test-results/screens/${info.project.name}`
  const shot = (name: string) => page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })

  await page.goto('#/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await shot('01-home')
  await page.goto('#/signup')
  await page.getByText('NB: Level 5 Computer Science').click()
  await shot('02-signup')
  await page.goto('#/login')
  await shot('03-login')
  await page.goto('#/privacy')
  await shot('04-privacy')

  // Pending learner
  const pendingEmail = learnerEmail('vispending')
  await apiSignUp(pendingEmail, LEARNER_PASSWORD, { first_name: 'Aoife', last_name: 'Pending', group_code: 'NB', modules: ['csh'] })
  await signIn(page, pendingEmail)
  await expect(page.getByText('Waiting for approval')).toBeVisible()
  await shot('05-my-modules-pending')
  await page.getByRole('button', { name: /Sign out/ }).click()

  // Approved learner
  const email = learnerEmail('vis')
  await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Sean', last_name: 'Approved', group_code: 'NB', modules: ['csh'] })
  approve(email)
  await signIn(page, email)
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware', level: 1 })).toBeVisible()
  await shot('06-module')
  await page.goto('#/csh/lesson/3/A')
  await expect(page.getByPlaceholder('Type your answer here')).toBeVisible()
  await shot('07-question')
  await page.getByRole('button', { name: /Show a hint/ }).click()
  await page.waitForTimeout(1500)
  await shot('08-hint-pause')
  await expect(page.getByText('Nudge:')).toBeVisible({ timeout: 6000 })
  await typeAnswer(page, 'A copper line that carries signals between the parts')
  await shot('09-hint-shown')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await page.locator('input[type=checkbox].accent-emerald-700').first().check()
  await shot('10-mark-step1')
  await page.getByRole('button', { name: 'Next: see the model answer' }).click()
  await shot('11-mark-step2')
  await page.getByRole('button', { name: 'Save my result' }).click()
  await shot('12-result')
  await page.goto('#/csh/lesson/1/B')
  await page.waitForTimeout(500)
  await shot('13-part-b-question')
  await page.goto('#/csh')
  await page.waitForTimeout(500)
  await shot('14-module-after')

  // Admin
  const ctx = await browser.newContext({ viewport: page.viewportSize()! })
  const admin = await ctx.newPage()
  await signIn(admin, ADMIN.email, ADMIN.password)
  await admin.goto('#/admin')
  await expect(admin.getByRole('heading', { name: 'Admin' })).toBeVisible()
  await admin.screenshot({ path: `${dir}/15-admin.png`, fullPage: true })
  await ctx.close()
})
