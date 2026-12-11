// Revision: every question with its answer, as flash cards or a list; one lesson or all; in order or shuffled.
import { LEARNER_PASSWORD, apiSignUp, approve, learnerEmail } from './fixtures'
import { expect, signIn, test } from './test'

async function niLearner(tag: string) {
  const email = learnerEmail(tag)
  const r = await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Test', last_name: tag, group_code: 'NC', modules: ['ni'] })
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  approve(email, 'ni')
  return email
}

test('Revision replaces Mixed on the module page; flash cards turn over and move on', async ({ page }) => {
  await signIn(page, await niLearner('revcards'))
  await expect(page.getByRole('link', { name: /Mixed: all lessons/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Revision' })).toBeVisible()
  await page.getByRole('link', { name: /Flash cards/ }).click()
  await expect(page.getByText('Card 1 of 91')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Give two examples of networking hardware.' })).toBeVisible()
  await expect(page.getByText('Model answer')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the answer' }).click()
  await expect(page.getByText('Model answer')).toBeVisible()
  await expect(page.getByText('The points that earn marks')).toBeVisible()
  await page.getByRole('button', { name: 'Next card →' }).click()
  await expect(page.getByText('Card 2 of 91')).toBeVisible()
  await expect(page.getByText('Model answer')).toHaveCount(0) // the next card starts face down
  await page.getByRole('button', { name: 'Shuffled' }).click()
  await expect(page.getByText('Card 1 of 91')).toBeVisible()
  await expect(page.getByRole('button', { name: '⇄ Shuffle again' })).toBeVisible()
})

test('Revision answer list: one lesson, answers hidden until tapped, and the choice is kept', async ({ page }) => {
  await signIn(page, await niLearner('revlist'))
  await page.getByRole('link', { name: /Answer list/ }).click()
  await expect(page.getByRole('button', { name: 'Answer list' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Lessons').selectOption({ label: 'Lesson 4 · Network Addressing' })
  await expect(page.getByText('15 questions')).toBeVisible()
  await expect(page.getByText('Model answer')).toHaveCount(15)
  await page.getByLabel(/Hide the answers/).check()
  await expect(page.getByText('Model answer').filter({ visible: true })).toHaveCount(0)
  await page.getByText('What is the number of bits used in an IPv4 address and in an IPv6 address?').click()
  await expect(page.getByText('Model answer').filter({ visible: true })).toHaveCount(1)
  await page.reload()
  await expect(page.getByText('15 questions')).toBeVisible()
  await expect(page.getByLabel(/Hide the answers/)).toBeChecked()
})
