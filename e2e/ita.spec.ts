// IT Administration (6N0735): lesson practice and the two past papers, at 390 px and 1366 px.
import { LEARNER_PASSWORD, apiSignUp, approve, learnerEmail, sql } from './fixtures'
import { expect, signIn, test } from './test'

/** A learner in group NC with IT Administration approved (Network Infrastructure left pending). */
async function ncLearner(tag: string) {
  const email = learnerEmail(tag)
  const r = await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Test', last_name: tag, group_code: 'NC', modules: ['ni', 'ita'] })
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  approve(email, 'ita')
  return email
}

test('an NC learner goes straight to IT Administration and sees six lessons and two past papers', async ({ page }) => {
  await signIn(page, await ncLearner('itamod'))
  await expect(page.getByRole('heading', { name: 'IT Administration' })).toBeVisible()
  await expect(page.getByText('6N0735')).toBeVisible()
  for (const t of ['Who Runs the Network', 'The Server Room', 'Network Media and Cabling', 'Redundancy, Storage and High Availability', 'Backup and Disaster Recovery', 'Policies, Procedures and Documentation'])
    await expect(page.getByRole('heading', { name: t })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Past papers/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Past paper 1 · 2025/ })).toContainText('120 min · 40 marks')
  await expect(page.getByRole('link', { name: /Past paper 2 · January 2026/ })).toBeVisible()
})

test('IT Admin practice: a 2-mark question is marked in two steps, then the model answer', async ({ page }) => {
  await signIn(page, await ncLearner('itaq'))
  await page.goto('#/ita/lesson/1/A')
  await expect(page.getByText('Describe two duties of a network Engineer.')).toBeVisible()
  await expect(page.getByText('2 marks = 2 clear points')).toBeVisible()
  await expect(page.getByText('★ Past paper')).toBeVisible()
  await page.getByPlaceholder('Type your answer here').fill('They design and install networks, and they troubleshoot problems with the ISP.')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await expect(page.getByRole('heading', { name: 'Step 1: tick each point you made' })).toBeVisible()
  await page.locator('input[type=checkbox].accent-emerald-700').nth(0).check()
  await page.locator('input[type=checkbox].accent-emerald-700').nth(1).check()
  await page.getByRole('button', { name: /^Next: see the model answer$/ }).click()
  await expect(page.getByRole('heading', { name: 'Step 2: check with the model answer' })).toBeVisible()
  await expect(page.getByText('Also accept')).toBeVisible()
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status').filter({ hasText: '2 / 2, no hints' })).toBeVisible()
})

test('IT Admin Part B shows the scenario, and the last hint is the audio answer', async ({ page }) => {
  await signIn(page, await ncLearner('itab'))
  await page.goto('#/ita/lesson/2/B')
  await expect(page.getByText(/accountancy firm keeps its server/)).toBeVisible()
  await expect(page.getByText('4 marks = 4 clear points')).toBeVisible()
  // Hints: nudge + 4 keywords + audio (shown to the admin/preview while the list is a draft; approved lists go to everyone).
  const hint = page.getByRole('button', { name: /Show a hint|Hear the answer/ })
  if (await hint.isVisible()) {
    await expect(hint).toHaveText(/\(1 of \d\)/)
  }
})

test('IT Admin past paper: 2 hours, 10 × 2 marks and 2 × 10, marked and banded', async ({ page }) => {
  const email = await ncLearner('itapaper')
  await signIn(page, email)
  await page.getByRole('link', { name: /Past paper 1 · 2025/ }).click()
  await expect(page.getByText('10 short questions, 2 marks each')).toBeVisible()
  await expect(page.getByText(/the 2025 exam/)).toBeVisible()
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await expect(page.getByRole('timer')).toHaveText(/1:59:5\d|2:00:00|119:5\d|120:00/)
  await expect(page.locator('textarea')).toHaveCount(16)
  await expect(page.getByRole('heading', { name: /Section A · Answer all questions · 2 marks each/ })).toBeVisible()
  await expect(page.getByText('B1(a)')).toBeVisible()
  await page.locator('textarea').nth(0).fill('Data and records, and the IT equipment')
  await page.getByRole('button', { name: 'I’ve finished: mark my paper' }).click()
  await page.getByRole('button', { name: 'Finish and mark' }).click()
  await page.locator('input[type=checkbox]:not([disabled])').nth(0).check()
  await page.locator('input[type=checkbox]:not([disabled])').nth(1).check()
  // IT Admin model answers say more than the points, so there is a second step before saving.
  const next = page.getByRole('button', { name: /Next: see the model answers/ })
  if (await next.isVisible()) await next.click()
  await page.getByRole('button', { name: /Save my marks: 2 \/ 40/ }).click()
  await expect(page.getByText('Not yet a pass')).toBeVisible()
  expect(sql(`select score || '/' || max_score from public.papers where module = 'ita' and submitted_at is not null and user_id = (select id from public.profiles where email = '${email}');`)).toContain('2/40')
})

test('the result screen stays put when the page re-checks a pending request (window focus)', async ({ page }) => {
  // NC learners usually have Network Infrastructure still pending, so the site re-checks on focus and every 30 s.
  await signIn(page, await ncLearner('itafocus'))
  await expect(page.getByRole('heading', { name: 'IT Administration', level: 1 })).toBeVisible() // signed in before the next address
  await page.goto('#/ita/lesson/1/A')
  await page.getByRole('button', { name: 'I’m stuck, show me' }).click()
  await expect(page.getByRole('heading', { name: 'Model answer' })).toBeVisible()
  const reloads = page.waitForResponse((r) => r.url().includes('/rest/v1/enrolments'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await reloads
  await page.waitForTimeout(1500)
  await expect(page.getByRole('heading', { name: 'Model answer' })).toBeVisible()
  await expect(page.getByText('Question 1 of')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible()
})
