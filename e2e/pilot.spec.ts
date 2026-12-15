// Brief section 10 ("Done means"), run at 390 px and 1366 px against the local Supabase.
import { ADMIN, LEARNER_PASSWORD, LOCAL_API, apiSignUp, approve, learnerEmail, localAnonKey, sql } from './fixtures'
import { answerQuestion, expect, signIn, test, typeAnswer } from './test'

/** A learner in group NB who asked for CSH, signed up through the API. */
async function newLearner(tag: string, approved: boolean) {
  const email = learnerEmail(tag)
  const r = await apiSignUp(email, LEARNER_PASSWORD, { first_name: 'Test', last_name: tag, group_code: 'NB', modules: ['csh'] })
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  if (approved) approve(email)
  return email
}

test.describe('sign-up', () => {
  test('the form rejects a non-college email', async ({ page }) => {
    await page.goto('#/signup')
    await page.getByLabel('First name').fill('Test')
    await page.getByLabel('Last name').fill('Gmail')
    await page.getByText('NB: Level 5 Computer Science').click()
    await page.getByLabel('College email').fill('someone@gmail.com')
    await page.getByLabel('Password').fill(LEARNER_PASSWORD)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('alert')).toContainText('@wicklowvec.ie')
  })

  test('the database rejects a non-college email even without the form', async () => {
    const r = await apiSignUp(`e2e.${Date.now()}@gmail.com`, LEARNER_PASSWORD, { first_name: 'X', last_name: 'Y', group_code: 'NB' })
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect(sql(`select count(*) from auth.users where email like '%@gmail.com';`)).toBe('0')
  })

  test('NB pre-ticks CSH; a new learner is pending and cannot open the module', async ({ page }) => {
    const email = learnerEmail('signup')
    await page.goto('#/signup')
    await page.getByLabel('First name').fill('Test')
    await page.getByLabel('Last name').fill('Signup')
    await page.getByText('NB: Level 5 Computer Science').click()
    await expect(page.getByRole('checkbox', { name: /Computer Systems Hardware/ })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: /IT Administration/ })).not.toBeChecked()
    await page.getByLabel('College email').fill(email)
    await page.getByLabel('Password').fill(LEARNER_PASSWORD)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('heading', { name: 'My modules' })).toBeVisible()
    await expect(page.getByText('Waiting for approval')).toBeVisible()
    // Typing the deep link does not open practice.
    await page.goto('#/csh/lesson/3/A')
    await expect(page.getByText(/Waiting for approval/)).toBeVisible()
    await expect(page.getByPlaceholder('Type your answer here')).toHaveCount(0)
  })
})

test('admin approval opens the module (and a learner cannot approve themselves)', async ({ page, browser }) => {
  const email = await newLearner('approve', false)
  // The learner tries to approve their own request through the API: refused by the database.
  await signIn(page, email)
  await expect(page.getByText('Waiting for approval')).toBeVisible()
  const status = await page.evaluate(
    async ({ api, apikey }) => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!
      const token = JSON.parse(localStorage.getItem(key)!).access_token
      const res = await fetch(`${api}/rest/v1/enrolments?module=eq.csh`, {
        method: 'PATCH',
        headers: { apikey, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'approved' }),
      })
      return res.status
    },
    { api: LOCAL_API, apikey: localAnonKey() },
  )
  expect([200, 204, 400, 401, 403]).toContain(status)
  expect(sql(`select status from public.enrolments where user_id = (select id from public.profiles where email = '${email}');`)).toBe('pending')

  // Abhi approves from the admin page, in his own browser session.
  const adminCtx = await browser.newContext()
  const admin = await adminCtx.newPage()
  await signIn(admin, ADMIN.email, ADMIN.password)
  await admin.getByRole('link', { name: 'Admin', exact: true }).click()
  const row = admin.getByRole('row').filter({ hasText: email })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: '✓ Approve' }).click()
  await expect(admin.getByRole('row').filter({ hasText: email })).toHaveCount(0)
  await adminCtx.close()

  // The learner's module opens; with one module, signing in goes straight to it.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware' })).toBeVisible()
})

test('a new learner reaches Lesson 3 question 1 within 2 taps of the module page', async ({ page }) => {
  const email = await newLearner('taps', true)
  await signIn(page, email)
  // Signing in with one module lands on the module page (0 taps).
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: /Part A · Short questions/ }).nth(2).click() // tap 1: Lesson 3 Part A
  await expect(page.getByText('Question 1 of')).toBeVisible()
  await expect(page.getByPlaceholder('Type your answer here')).toBeVisible()
  expect(page.url()).toContain('#/csh/lesson/3/A')
})

test('hints come one at a time, in order, after a 5-second pause, with no "show all"', async ({ page }) => {
  const email = await newLearner('hints', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/A')
  const hintBtn = page.getByRole('button', { name: /Show a hint/ })
  await expect(hintBtn).toHaveText(/\(1 of \d\)/)
  await expect(page.getByRole('button', { name: /show all/i })).toHaveCount(0)

  const t0 = Date.now()
  await hintBtn.click()
  await expect(page.getByText('Picture the slide or clip where you saw this.')).toBeVisible()
  // While waiting, the student is told a hint is coming and how long: the button counts down too.
  await expect(page.getByText(/Hint 1 of \d is coming/)).toBeVisible()
  const waitBtn = page.getByRole('button', { name: /Hint coming in \ds/ })
  await expect(waitBtn).toBeDisabled()
  await expect(page.getByText(/^Nudge:/)).toHaveCount(0)
  await page.waitForTimeout(3500)
  await expect(page.getByText('Nudge:')).toHaveCount(0) // still pausing at 3.5 s
  await expect(page.getByText('Nudge:')).toBeVisible({ timeout: 4000 })
  expect(Date.now() - t0).toBeGreaterThanOrEqual(4900)
  await expect(page.getByText(/^(First letters|Keyword)/)).toHaveCount(0) // only one hint so far
  // Hints sit above the answer box, next to the question.
  const hintBox = await page.getByText('Nudge:').boundingBox()
  const answerBox = await page.getByPlaceholder('Type your answer here').boundingBox()
  expect(hintBox!.y).toBeLessThan(answerBox!.y)

  await page.getByRole('button', { name: /Show a hint \(2 of/ }).click()
  await expect(page.getByText(/^(First letters|Keyword 1):/)).toBeVisible({ timeout: 7000 })
})

test('"I\'m stuck" saves in one tap and shows the answer, with no extra Save step', async ({ page }) => {
  const email = await newLearner('stuck', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/2/A')
  await page.getByRole('button', { name: 'I’m stuck, show me' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Here’s the answer' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Model answer' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save my result' })).toHaveCount(0)
  await expect(page.getByText('No answer typed')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible()
  expect(sql(`select shown_answer || ',' || score from public.attempts where user_id = (select id from public.profiles where email = '${email}');`)).toBe('true,0')
})

test('"I\'m done" locks the answer, and the result is saved', async ({ page }) => {
  const email = await newLearner('done', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/3/A')
  await typeAnswer(page, 'A copper line that carries signals')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await expect(page.getByPlaceholder('Type your answer here')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Show a hint/ })).toHaveCount(0)
  await expect(page.locator('mark.spot').first()).toBeVisible() // "we spotted" highlight
  await page.locator('input[type=checkbox].accent-emerald-700').first().check()
  // A 1-mark term whose model answer is the marking point is marked in one step.
  await expect(page.getByRole('heading', { name: /Mark it/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next: see the model answer' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status').filter({ hasText: '1 / 1, no hints' })).toBeVisible()
  // Closing the tab resumes at the next question.
  await page.reload()
  await expect(page.getByText('Question 2 of')).toBeVisible()
})

test('reset starts a new round and keeps the best', async ({ page }) => {
  const email = await newLearner('reset', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/B')
  const total = Number((await page.getByText(/Question 1 of \d+/).textContent())!.match(/of (\d+)/)![1])
  for (let i = 0; i < total; i++) await answerQuestion(page, `round one ${i}`, true)
  await expect(page.getByRole('heading', { name: 'Part finished' })).toBeVisible()
  const firstScore = sql(`select sum(score) from public.attempts where user_id = (select id from public.profiles where email = '${email}') and round = 1;`)

  await page.getByRole('button', { name: 'Reset and try again' }).click()
  await expect(page.getByText(`Question 1 of ${total}`)).toBeVisible()
  await answerQuestion(page, 'round two', false)
  expect(sql(`select count(*) from public.attempts where user_id = (select id from public.profiles where email = '${email}') and round = 2;`)).toBe('1')
  expect(sql(`select count(*) from public.attempts where user_id = (select id from public.profiles where email = '${email}') and round = 1;`)).toBe(String(total))

  await page.getByRole('link', { name: '← Lessons' }).click()
  const card = page.locator('li', { hasText: 'Computer Basics & Components' })
  await expect(card).toContainText(`Best: ${firstScore}/`)
  await expect(card).toContainText(`1 of ${total} done`)
})

test('after a miss, the result shows each point ✓ or ✗, and does not ask for the answer again', async ({ page }) => {
  const email = await newLearner('steps', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/B')
  await typeAnswer(page, 'firmware is software on a chip')
  await page.getByRole('button', { name: 'I’m done' }).click()
  // CSH model answers are the marking points, so marking is one step.
  await expect(page.getByRole('heading', { name: 'Mark it: tick each point you made' })).toBeVisible()
  await expect(page.locator('input[type=checkbox].accent-emerald-700')).toHaveCount(4)
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status').filter({ hasText: '0 / 4' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'The marking points' })).toBeVisible()
  await expect(page.getByText('To learn:')).toHaveCount(4)
  await expect(page.locator('textarea')).toHaveCount(0) // marked already: no second answer box
  await expect(page.getByText(/own words|from memory/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Next question' }).click()
  await expect(page.getByText('Question 2 of')).toBeVisible()
})

test('a partly right answer: the ticked point shows ✓, the rest ✗, and the model answer is one tap away', async ({ page }) => {
  const email = await newLearner('partly', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/2/B')
  await typeAnswer(page, 'some of it')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await page.locator('input[type=checkbox].accent-emerald-700').first().check()
  const next = page.getByRole('button', { name: 'Next: see the model answer' })
  if (await next.isVisible()) {
    await next.click()
    await expect(page.getByText('once')).toHaveCount(0) // ticks can be changed any number of times
  }
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status')).toContainText('Learn the points marked ✗')
  await expect(page.getByText('You made this point:')).toHaveCount(1)
  await expect(page.locator('textarea')).toHaveCount(0)
})

test('a waiting learner sees the module open after approval, without signing out', async ({ page }) => {
  const email = await newLearner('wait', false)
  await signIn(page, email)
  await page.goto('#/csh')
  await expect(page.getByText(/Waiting for approval/)).toBeVisible()
  approve(email)
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /Part A · Short questions/ }).first()).toBeVisible()
})

test('practice exam: timed, autosaved, self-marked, then a band', async ({ page }) => {
  const email = await newLearner('paper', true)
  await signIn(page, email)
  await page.goto('#/csh')
  await page.getByRole('link', { name: /Mock paper 1/ }).click()
  await page.getByRole('button', { name: 'Start the paper' }).click()
  await expect(page.getByRole('timer')).toContainText(/89:5d|90:00/)
  await expect(page.locator('textarea')).toHaveCount(16)
  await expect(page.getByRole('button', { name: /hint/i })).toHaveCount(0)

  await page.locator('textarea').first().fill('Power Supply Unit')
  await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 5000 })
  await page.reload() // closing the page keeps the answers and the clock
  await expect(page.locator('textarea').first()).toHaveValue('Power Supply Unit')

  await page.getByRole('button', { name: 'I’ve finished: mark my paper' }).click()
  await expect(page.getByText('15 questions are still blank')).toBeVisible()
  await page.getByRole('button', { name: 'Finish and mark' }).click()
  await expect(page.getByRole('heading', { name: 'Step 1: tick each point you made' })).toBeVisible()
  await expect(page.locator('input[type=checkbox]:not([disabled])')).toHaveCount(1) // blank answers can't earn ticks
  await page.locator('input[type=checkbox]:not([disabled])').first().check()
  await page.getByRole('button', { name: 'Next: see the model answers' }).click()
  await page.getByRole('button', { name: 'Save my marks: 1 / 30' }).click()
  await expect(page.getByRole('status').filter({ hasText: '1 / 30' })).toBeVisible()
  await expect(page.getByText('Not yet a pass').first()).toBeVisible()
  // "Go over these" opens in place: their answer, ✓/✗ points and the model answer.
  const item = page.locator('details').filter({ hasText: 'A2' }).first() // A1 got full marks, so A2 is the first to go over
  await item.locator('summary').click()
  await expect(item.getByText('Your answer')).toBeVisible()
  await expect(item.getByText('To learn:').first()).toBeAttached()
  expect(sql(`select score || '/' || max_score || ',' || (submitted_at is not null) from public.papers where user_id = (select id from public.profiles where email = '${email}') and not coalesce((answers->>'closed')::boolean, false);`)).toBe('1/30,true')

  await page.getByRole('link', { name: 'Back to the module' }).click()
  await expect(page.getByText('Best: 1/30 · 3% · Not yet a pass')).toBeVisible()
})

test('after a hint, the learner still types their own answer and moves on', async ({ page }) => {
  const email = await newLearner('ownhint', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/A')
  await page.getByRole('button', { name: /Show a hint/ }).click()
  await typeAnswer(page, 'Power Supply Unit') // typing works during the 5-second pause
  await expect(page.getByText('Nudge:')).toBeVisible({ timeout: 7000 })
  await expect(page.getByPlaceholder('Type your answer here')).toHaveValue('Power Supply Unit')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await page.locator('input[type=checkbox].accent-emerald-700').first().check()
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status').filter({ hasText: '1 / 1 with 1 hint' })).toBeVisible()
  await page.getByRole('button', { name: 'Next question' }).click()
  await expect(page.getByText('Question 2 of')).toBeVisible()
})

test('after "I\'m stuck", writing it from memory is optional, hides the answer, then checks it', async ({ page }) => {
  const email = await newLearner('ownwords', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/A')
  await page.getByRole('button', { name: 'I’m stuck, show me' }).click()
  await expect(page.getByRole('heading', { name: 'Model answer' })).toBeVisible()
  await expect(page.locator('textarea')).toHaveCount(0) // nothing to fill in unless they choose to
  await page.getByRole('button', { name: /Practise writing it from memory/ }).click()
  await expect(page.getByRole('heading', { name: 'Model answer' })).toHaveCount(0)
  await expect(page.getByText('not marked or saved')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check with the model answer' })).toBeDisabled()
  await page.getByLabel(/Write it from memory/).fill('It is the power supply unit')
  await page.getByRole('button', { name: 'Check with the model answer' }).click()
  await expect(page.getByRole('heading', { name: 'Model answer' })).toBeVisible()
  await page.getByRole('button', { name: 'Next question' }).click()
  await expect(page.getByText('Question 2 of')).toBeVisible()
})
test('end of a part: each listed question opens your answer and the model answer on the same page', async ({ page }) => {
  const email = await newLearner('summary', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/B')
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: 'I’m stuck, show me' }).click()
    await page.getByRole('button', { name: 'Next question' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Part finished' })).toBeVisible()
  const first = page.locator('details').first()
  await first.locator('summary').click()
  await expect(first.getByText('Model answer', { exact: true })).toBeVisible()
  await expect(first.getByText(/Firmware: software stored on a/)).toBeVisible()
  await page.locator('details').nth(1).locator('summary').click()
  await expect(page.locator('details').nth(1).getByText('Your answer')).toBeVisible()
  await page.getByRole('link', { name: '← Lessons' }).click()
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware' })).toBeVisible()
})

test('a page file missing after a deploy shows a Reload screen, not a blank page', async ({ page }) => {
  const email = await newLearner('stale', true)
  await signIn(page, email)
  await page.goto('#/csh')
  await expect(page.getByRole('heading', { name: 'Computer Systems Hardware' })).toBeVisible()
  await page.route(/pages\/Practice/, (r) => r.abort())
  await page.getByRole('link', { name: /Part A/ }).first().click()
  // First it reloads once by itself (onto the new version); if the file is still missing, it shows the Reload screen.
  await page.waitForEvent('load')
  await expect(page.getByRole('heading', { name: 'This page needs a reload' })).toBeVisible({ timeout: 15000 })
  await page.waitForTimeout(1000)
  await expect(page.getByRole('heading', { name: 'This page needs a reload' })).toBeVisible()
  await page.unroute(/pages\/Practice/)
  await page.getByRole('button', { name: 'Reload the page' }).click()
  await expect(page.getByText(/Question 1 of/)).toBeVisible()
})

test('the last hint plays the model answer as audio, and counts as one hint', async ({ page }) => {
  const email = await newLearner('audio', true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/1/A')
  await page.getByRole('button', { name: /Show a hint \(1 of 3\)/ }).click()
  await expect(page.getByText('Nudge:')).toBeVisible({ timeout: 7000 })
  await page.getByRole('button', { name: /Show a hint \(2 of 3\)/ }).click()
  await expect(page.getByText(/^First letters:/)).toBeVisible({ timeout: 7000 })
  await page.getByRole('button', { name: /Hear the answer \(hint 3 of 3\)/ }).click()
  await expect(page.getByText('The answer clip is coming…')).toBeVisible()
  const audio = page.locator('audio')
  await expect(audio).toBeVisible({ timeout: 7000 })
  const src = await audio.getAttribute('src')
  expect(src).toMatch(/\/audio\/csh\/csh\.1\.A\d+\.mp3\?v=\w+$/)
  const res = await page.request.get(new URL(src!, page.url()).toString())
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('audio')
  // It plays (the clip has a real length).
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration), { timeout: 7000 }).toBeGreaterThan(1)
  await expect(page.getByRole('button', { name: 'No more hints' })).toBeDisabled()
  await page.getByPlaceholder('Type your answer here').fill('Power Supply Unit')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await page.locator('input[type=checkbox].accent-emerald-700').first().check()
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('status').filter({ hasText: '1 / 1 with 3 hints' })).toBeVisible()
})

test('admin sees each learner’s progress, then every answer in detail', async ({ page, browser }) => {
  const tag = `prog${Math.floor(Math.random() * 1e6)}`
  const email = await newLearner(tag, true)
  await signIn(page, email)
  await page.goto('#/csh/lesson/2/A')
  await page.getByPlaceholder('Type your answer here').fill('my own answer for the admin')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await page.getByRole('button', { name: 'Save my result' }).click()
  await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible()

  const ctx = await browser.newContext({ viewport: page.viewportSize()! })
  const admin = await ctx.newPage()
  await signIn(admin, ADMIN.email, ADMIN.password)
  await admin.goto('#/admin')
  await expect(admin.getByRole('heading', { name: 'Progress' })).toBeVisible()
  await admin.getByLabel('Sort by').selectOption('active')
  const row = admin.getByRole('row').filter({ hasText: `${tag}, Test` })
  await expect(row).toBeVisible()
  await expect(row.getByText('1/177')).toBeVisible()
  await row.getByRole('link', { name: `${tag}, Test` }).click()
  await expect(admin.getByRole('heading', { name: `Test ${tag}` })).toBeVisible()
  await expect(admin.getByText('1 / 177')).toBeVisible()
  await expect(admin.getByRole('heading', { name: 'Every answer (1)' })).toBeVisible()
  await admin.locator('details summary').filter({ hasText: 'L2 A' }).click()
  await expect(admin.getByText('my own answer for the admin')).toBeVisible()
  await admin.getByRole('link', { name: '← Admin' }).click()
  await expect(admin.getByRole('heading', { name: 'Admin' })).toBeVisible()
  await ctx.close()
})
