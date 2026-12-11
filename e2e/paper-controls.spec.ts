// Practice papers: stop (start again / leave without marking) and extra time after the time runs out.
import { LEARNER_PASSWORD, apiSignUp, approve, learnerEmail, sql } from './fixtures'
import { expect, signIn, test } from './test'

async function itaLearner(tag: string) {
  const email = learnerEmail(tag)
  const r = await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Test', last_name: tag, group_code: 'NC', modules: ['ita'] })
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  approve(email, 'ita')
  return email
}
const rows = (email: string) =>
  sql(`select coalesce(answers->>'stopped','open') || ':' || (submitted_at is not null) from public.papers where user_id = (select id from public.profiles where email = '${email}') order by id;`)

test('"Stop or start again" explains what happens, then Start again gives a fresh paper', async ({ page }) => {
  const email = await itaLearner('pstart')
  await signIn(page, email)
  await page.goto('#/ita/paper/past2025')
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await page.locator('textarea').first().fill('Data and records')
  await page.getByRole('button', { name: 'Stop or start again' }).click()
  const popup = page.getByRole('dialog', { name: 'Stop this paper?' })
  await expect(popup).toContainText('not marked and not kept')
  await expect(popup).toContainText('the full 120 minutes')
  await popup.getByRole('button', { name: 'No, keep going' }).click()
  await expect(popup).toBeHidden()
  await expect(page.locator('textarea').first()).toHaveValue('Data and records')
  await page.getByRole('button', { name: 'Stop or start again' }).click()
  await popup.getByRole('button', { name: 'Start again' }).click()
  await expect(popup).toBeHidden()
  await expect(page.locator('textarea').first()).toHaveValue('')
  await expect(page.getByRole('timer')).toHaveText(/1(19|20):\d\d/)
  await expect.poll(() => rows(email)).toBe('restarted:false\nopen:false')
})

test('Leave without marking goes back to the module, and the paper is not in the results', async ({ page }) => {
  const email = await itaLearner('pleave')
  await signIn(page, email)
  await page.goto('#/ita/paper/past2025')
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await page.locator('textarea').first().fill('Data and records')
  await page.getByRole('button', { name: 'Stop or start again' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Leave without marking' }).click()
  await expect(page.getByRole('heading', { name: 'IT Administration' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Past paper 1 · 2025/ })).toContainText('Not started')
  expect(rows(email)).toBe('left:false')
})

test('when the time runs out, the learner can take extra time, and the result says so', async ({ page }) => {
  const email = await itaLearner('pextra')
  await signIn(page, email)
  await page.goto('#/ita/paper/past2025')
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await page.locator('textarea').first().fill('Data and records')
  await expect(page.getByText('✓ Saved')).toBeVisible()
  sql(`update public.papers set started_at = now() - interval '121 minutes' where user_id = (select id from public.profiles where email = '${email}');`)
  await page.reload()
  const popup = page.getByRole('dialog', { name: '⏱ Time’s up' })
  await expect(popup).toBeVisible()
  await page.keyboard.press('Escape') // can't be dismissed: the learner has to choose
  await expect(popup).toBeVisible()
  await popup.getByRole('button', { name: '10 more minutes' }).click()
  await expect(popup).toBeHidden()
  await expect(page.getByRole('timer')).toHaveText(/(9:\d\d|10:00)\s*\(\+10 min\)/)
  await page.locator('textarea').nth(1).fill('R.A.I.D. uses several disks')
  await page.getByRole('button', { name: 'I’ve finished: mark my paper' }).click()
  await page.getByRole('button', { name: 'Finish and mark' }).click()
  await expect(page.getByRole('heading', { name: /Step 1: tick each point you made/ })).toBeVisible()
  const next = page.getByRole('button', { name: /Next: see the model answers/ })
  if (await next.isVisible()) await next.click()
  await page.getByRole('button', { name: /Save my marks/ }).click()
  await expect(page.getByText('You took 10 extra minutes.')).toBeVisible()
})

test('when the time runs out, "Mark my paper now" goes straight to marking', async ({ page }) => {
  const email = await itaLearner('pmark')
  await signIn(page, email)
  await page.goto('#/ita/paper/past2025')
  await page.getByRole('button', { name: 'Start the paper' }).click()
  sql(`update public.papers set started_at = now() - interval '121 minutes' where user_id = (select id from public.profiles where email = '${email}');`)
  await page.reload()
  await page.getByRole('dialog').getByRole('button', { name: 'Mark my paper now' }).click()
  await expect(page.getByText('Time’s up. Your answers were saved. Now mark your paper.')).toBeVisible()
})
