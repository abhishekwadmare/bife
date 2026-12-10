import { test as base, expect, type Page } from '@playwright/test'
import { LEARNER_PASSWORD } from './fixtures'

/** Every test fails if the page ever talks to a hosted Supabase project (the live site's database). */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page }, use) => {
      const leaks: string[] = []
      page.on('request', (r) => {
        if (/supabase\.co/.test(r.url())) leaks.push(r.url())
      })
      await use()
      expect(leaks, 'requests to the live Supabase project').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export async function signIn(page: Page, email: string, password = LEARNER_PASSWORD) {
  await page.goto('#/login')
  await page.getByLabel('College email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** Types an answer for the question on screen. */
export const typeAnswer = (page: Page, text: string) => page.getByPlaceholder('Type your answer here').fill(text)

/** Answers the question on screen: type, I'm done, optionally tick the first point, save, next. */
export async function answerQuestion(page: Page, text: string, tickFirst: boolean) {
  await typeAnswer(page, text)
  await page.getByRole('button', { name: 'I’m done' }).click()
  if (tickFirst) await page.locator('input[type=checkbox].accent-emerald-700').first().check()
  // 1-mark terms are marked in one step (the model answer is the point); others have step 2.
  const next = page.getByRole('button', { name: 'Next: see the model answer' })
  if (await next.isVisible()) await next.click()
  await page.getByRole('button', { name: 'Save my result' }).click()
  await page.getByRole('button', { name: 'Next question' }).click()
}
