// Every admin feature, with what the learner sees as a result (full review, 12 Dec).
import { readFileSync } from 'node:fs'
import type { Browser } from '@playwright/test'
import { ADMIN, LEARNER_PASSWORD, apiSignUp, approve, learnerEmail, sql } from './fixtures'
import { answerQuestion, expect, signIn, test } from './test'

const uniq = (t: string) => `${t}${Math.floor(Math.random() * 1e7)}`

async function learner(last: string, group: string, modules: string[], approved: string[] = []) {
  const email = learnerEmail(last)
  const r = await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Test', last_name: last, group_code: group, modules })
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  for (const m of approved) approve(email, m)
  return email
}

async function adminPage(browser: Browser, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true })
  const page = await ctx.newPage()
  page.on('dialog', (d) => void d.accept())
  await signIn(page, ADMIN.email, ADMIN.password)
  await expect(page.getByRole('heading', { name: 'My modules' })).toBeVisible()
  await page.goto('#/admin')
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
  return page
}
const status = (email: string, m: string) =>
  sql(`select status from public.enrolments where module = '${m}' and user_id = (select id from public.profiles where email = '${email}');`)

test('requests: an unusual group is flagged, reject shows to the learner, and can be turned into an approval', async ({ page, browser }) => {
  const last = uniq('rej')
  const email = await learner(last, 'NB', ['ita'])
  const admin = await adminPage(browser, page.viewportSize()!)
  const row = admin.getByRole('row').filter({ hasText: email })
  await expect(row).toContainText('doesn’t usually take this module')
  await row.getByRole('button', { name: '✗ Reject' }).click()
  await expect(row).toHaveCount(0)
  expect(status(email, 'ita')).toBe('rejected')

  await signIn(page, email)
  await expect(page.getByText('Not approved. Ask your lecturer.')).toBeVisible()
  await page.goto('#/ita/lesson/1/A') // a deep link doesn't get round it
  await expect(page.getByText('This module request was not approved')).toBeVisible()

  const card = admin.getByRole('listitem').filter({ hasText: email })
  await card.getByRole('button', { name: 'approve', exact: true }).click()
  await expect(card.getByText('IT Admin: approved').or(card.getByText(/: approved/))).toBeVisible()
  expect(status(email, 'ita')).toBe('approved')
  await page.goto('#/modules')
  await page.reload()
  await expect(page.getByText('Open →')).toBeVisible()
})

test('password: the learner asks, the admin sets a new one, and only the new one works', async ({ page, browser }) => {
  const email = await learner(uniq('pwd'), 'NB', ['csh'], ['csh'])
  await page.goto('#/forgot')
  await page.getByLabel('College email').fill(email)
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByText('Request sent.')).toBeVisible()

  const admin = await adminPage(browser, page.viewportSize()!)
  const item = admin.getByRole('region', { name: /Password requests/ }).getByRole('listitem').filter({ hasText: email })
  await item.getByLabel(/New password/).fill('e2e-changed-Local-2')
  await item.getByRole('button', { name: 'Set password' }).click()
  await expect(item).toHaveCount(0)
  // The admin can still read the password they must pass on, after the request has gone from the list.
  await expect(admin.getByText('e2e-changed-Local-2')).toBeVisible()

  await signIn(page, email)
  await expect(page.getByText('don’t match')).toBeVisible()
  await signIn(page, email, 'e2e-changed-Local-2')
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware' })).toBeVisible()
})

test('most-missed questions and the CSV export', async ({ page, browser }) => {
  const last = uniq('miss')
  const email = await learner(last, 'NA', ['csh'], ['csh'])
  await signIn(page, email)
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware' })).toBeVisible()
  await page.goto('#/csh/lesson/6/A')
  const question = await page.getByRole('heading', { level: 1 }).innerText()
  await answerQuestion(page, 'a wrong answer', false)

  const admin = await adminPage(browser, page.viewportSize()!)
  const progress = admin.getByRole('region', { name: 'Progress' })
  await progress.getByLabel('Group').selectOption('NA')
  const missed = admin.getByRole('region', { name: 'Most-missed questions' })
  await missed.getByLabel('Lesson').selectOption('6')
  const item = missed.getByRole('listitem').filter({ hasText: question })
  await expect(item).toContainText('0% average')
  await item.locator('summary').click()
  await expect(item.getByText('Model answer')).toBeVisible()

  const [file] = await Promise.all([admin.waitForEvent('download'), progress.getByRole('button', { name: /Export CSV/ }).click()])
  expect(file.suggestedFilename()).toMatch(/^bife-csh-progress-\d{4}-\d\d-\d\d\.csv$/)
  const csv = readFileSync(await file.path(), 'utf8')
  expect(csv).toContain('"Last name","First name","Group","Email"')
  expect(csv.split('\r\n').find((l) => l.includes(email))).toMatch(new RegExp(`^"${last}","Test","NA","${email}","1",`))
})

test('practice paper: the admin reads it and comments; the learner sees the comment and can reopen the result', async ({ page, browser }) => {
  const last = uniq('com')
  const email = await learner(last, 'NC', ['ni'], ['ni'])
  await signIn(page, email)
  await expect(page.getByRole('heading', { name: 'Network Infrastructure' })).toBeVisible()
  await page.goto('#/ni')
  await page.getByRole('link', { name: /Mock paper 2/ }).click()
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await page.locator('textarea').first().fill('an answer for my lecturer')
  await expect(page.getByText('✓ Saved')).toBeVisible()
  await page.getByRole('button', { name: 'I’ve finished: mark my paper' }).click()
  await page.getByRole('button', { name: 'Finish and mark' }).click()
  await page.locator('input[type=checkbox]:not([disabled])').first().check()
  await page.getByRole('button', { name: 'Next: see the model answers' }).click()
  await page.getByRole('button', { name: /^Save my marks/ }).click()
  await expect(page).toHaveURL(/result=\d+/)
  const resultUrl = page.url()

  const admin = await adminPage(browser, page.viewportSize()!)
  await admin.getByRole('listitem').filter({ hasText: email }).getByRole('link', { name: /See progress in detail/ }).click()
  await admin.locator('summary').filter({ hasText: 'Mock paper 2' }).click()
  await expect(admin.getByText('an answer for my lecturer')).toBeVisible()
  await expect(admin.getByText(/^B1\(a\)/).first()).toBeVisible()
  await admin.getByLabel(/Comment for the learner/).fill('Good start: learn the OSI layers next.')
  await admin.getByRole('button', { name: 'Save comment' }).click()
  await expect(admin.getByText('✓ Saved')).toBeVisible()

  await page.goto('#/ni/paper/' + /paper\/([^?]+)/.exec(resultUrl)![1])
  await page.reload()
  await expect(page.getByText('Your lecturer: Good start')).toBeVisible()
  await page.getByRole('link', { name: /Open →/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '/ 40' })).toBeVisible()
  await expect(page.getByText('Your lecturer: Good start')).toBeVisible()
})

test('removing a learner deletes everything; their open page says so instead of spinning', async ({ page, browser }) => {
  const last = uniq('gone')
  const email = await learner(last, 'NB', ['csh'], ['csh'])
  await signIn(page, email)
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware' })).toBeVisible()

  const ctx = await browser.newContext({ viewport: page.viewportSize()! })
  const admin = await ctx.newPage()
  let typed = 'wrong name'
  admin.on('dialog', (d) => void d.accept(typed))
  await signIn(admin, ADMIN.email, ADMIN.password)
  await expect(admin.getByRole('heading', { name: 'My modules' })).toBeVisible()
  await admin.goto('#/admin')
  const card = admin.getByRole('listitem').filter({ hasText: email })
  await card.getByRole('button', { name: 'Remove learner' }).click()
  await expect(card.getByText('nothing was deleted')).toBeVisible()
  typed = last
  await card.getByRole('button', { name: 'Remove learner' }).click()
  await expect(card).toHaveCount(0)
  expect(sql(`select count(*) from auth.users where email = '${email}';`)).toBe('0')

  await page.reload()
  await expect(page.getByRole('heading', { name: /This account was removed|Practise for your theory exam/ })).toBeVisible()
})

test('a dropped connection never throws the learner out of a paper, and the answer is saved later', async ({ page, context }) => {
  test.setTimeout(60_000)
  const email = await learner(uniq('off'), 'NC', ['ita'], ['ita'])
  await signIn(page, email)
  await expect(page.getByRole('heading', { name: 'IT Administration' })).toBeVisible()
  await page.goto('#/ita/paper/past2025')
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await expect(page.locator('textarea').first()).toBeVisible()
  await context.setOffline(true)
  await page.locator('textarea').first().fill('typed with no connection')
  await page.waitForTimeout(2500)
  await expect(page.locator('textarea').first()).toHaveValue('typed with no connection')
  await context.setOffline(false)
  await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 20_000 }) // by itself, with no more typing
  expect(sql(`select answers->'text' from public.papers where user_id = (select id from public.profiles where email = '${email}');`)).toContain('typed with no connection')
})
