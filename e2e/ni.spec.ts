// Network Infrastructure (6N0733): lesson practice, the January 2026 past paper and two mocks, at 390 px and 1366 px.
import { LEARNER_PASSWORD, apiSignUp, approve, learnerEmail, sql } from './fixtures'
import { expect, signIn, test } from './test'

/** A learner in group NC with Network Infrastructure approved (IT Administration left pending). */
async function niLearner(tag: string) {
  const email = learnerEmail(tag)
  const r = await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Test', last_name: tag, group_code: 'NC', modules: ['ni', 'ita'] })
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  approve(email, 'ni')
  return email
}

test('an NC learner goes straight to Network Infrastructure: six lessons, the past paper and two mocks', async ({ page }) => {
  await signIn(page, await niLearner('nimod'))
  await expect(page.getByRole('heading', { name: 'Network Infrastructure' })).toBeVisible()
  await expect(page.getByText('6N0733')).toBeVisible()
  for (const t of ['Networks and Topologies', 'Network Media: Wired and Wireless', 'LANs, WANs and Routing', 'Network Addressing', 'The O.S.I. and T.C.P./I.P. Models', 'Data Centres, Availability and Virtualisation'])
    await expect(page.getByRole('heading', { name: t })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Past paper and mocks/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Past paper · January 2026/ })).toContainText('120 min · 40 marks')
  await expect(page.getByRole('link', { name: /Mock paper 2 · new questions/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Mock paper 3 · new questions/ })).toBeVisible()
})

test('NI practice: a past-paper question, hints in order, then two-step marking', async ({ page }) => {
  await signIn(page, await niLearner('niq'))
  await page.goto('#/ni/lesson/1/A')
  await expect(page.getByText('Give two examples of networking hardware.')).toBeVisible()
  await expect(page.getByText('★ Past paper')).toBeVisible()
  await page.getByPlaceholder('Type your answer here').fill('A router joins networks and a switch connects the P.C.s in the L.A.N.')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await page.locator('input[type=checkbox].accent-emerald-700').nth(0).check()
  await page.locator('input[type=checkbox].accent-emerald-700').nth(1).check()
  const next = page.getByRole('button', { name: /^Next: see the model answer$/ })
  if (await next.isVisible()) await next.click()
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status').filter({ hasText: '2 / 2, no hints' })).toBeVisible()
})

test('NI Part B shows the scenario first; the subnetting question is there', async ({ page }) => {
  await signIn(page, await niLearner('nib'))
  await page.goto('#/ni/lesson/4/B')
  await expect(page.getByText('Scenario', { exact: true })).toBeVisible()
  await expect(page.getByText(/new subnet mask in dotted decimal and slash format/)).toBeVisible()
})

test('NI past paper: 12 × 2 marks, answer any 2 of 3 in Section B, and only the best two count', async ({ page }) => {
  const email = await niLearner('nipaper')
  await signIn(page, email)
  await page.getByRole('link', { name: /Past paper · January 2026/ }).click()
  await expect(page.getByText('12 short questions, 2 marks each')).toBeVisible()
  await expect(page.getByText(/Answer any 2/)).toBeVisible()
  await expect(page.getByText(/Question 3 is out of 5/)).toBeVisible() // its LO8 part isn't in the bank
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await expect(page.locator('textarea')).toHaveCount(20)
  await expect(page.getByRole('heading', { name: /Section B · Answer any 2 of 3 · 8 marks each/ })).toBeVisible()
  await expect(page.getByText('B2(b)(i)')).toBeVisible()
  await expect(page.getByText('B3(a)(i)–(iii)')).toBeVisible()
  // Questions 1 and 2 in full and a start on Question 3: with any 2 of 3, Question 3's empty parts aren't blanks.
  for (const i of [12, 13, 14, 15, 16, 17]) await page.locator('textarea').nth(i).fill('Application, Presentation, Session, Transport, Network, Data Link, Physical')
  await page.getByRole('button', { name: 'I’ve finished: mark my paper' }).click()
  await expect(page.getByText('12 questions are still blank.')).toBeVisible() // Section A only: B3's empty parts aren't counted
  await page.getByRole('button', { name: 'Finish and mark' }).click()
  const box = page.locator('input[type=checkbox]:not([disabled])')
  await box.nth(0).check() // B1(a), point 1
  await box.nth(8).check() // B2(a), point 1
  await box.nth(16).check() // B3(a), point 1 (a tie on marks: B3 has the least written, so it's the one dropped)
  await expect(page.getByText('not counted')).toHaveCount(1)
  await expect(page.getByText('Your best 2 questions count.')).toBeVisible()
  const next = page.getByRole('button', { name: /Next: see the model answers/ })
  if (await next.isVisible()) await next.click()
  await page.getByRole('button', { name: /Save my marks: 2 \/ 40/ }).click()
  await expect(page.getByText('Section A: 0 / 24 · Section B: 2 / 16')).toBeVisible()
  expect(sql(`select score || '/' || max_score from public.papers where module = 'ni' and submitted_at is not null and user_id = (select id from public.profiles where email = '${email}');`)).toContain('2/40')
})
