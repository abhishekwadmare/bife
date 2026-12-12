import { ADMIN, apiSignUp, sql } from './fixtures'

/** Clears old test learners and makes sure the local test admin exists (idempotent). */
export default async function globalSetup() {
  // Earlier runs' learners (always e2e.<tag>.<time>@…, see learnerEmail), local database only. With over 1,000 of them the admin page gets slow.
  sql(`delete from auth.users where email like 'e2e.%@wicklowvec.ie';`)
  const exists = sql(`select count(*) from public.profiles where email = '${ADMIN.email}';`)
  if (exists === '0') {
    const r = await apiSignUp(ADMIN.email, ADMIN.password, { first_name: 'Test', last_name: 'Admin', group_code: 'NB', modules: [] })
    if (r.status >= 300) throw new Error(`Could not create the test admin: ${JSON.stringify(r.body)}`)
  }
  sql(`update public.profiles set is_admin = true where email = '${ADMIN.email}';`)
}
