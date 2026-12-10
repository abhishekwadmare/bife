import { ButtonLink, Card } from '../components/ui'
import { MODULE_IDS, MODULES } from '../lib/modules'

export function Landing() {
  return (
    <div>
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-5xl px-4 pb-12 pt-8 sm:pt-14">
          <h1 className="max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">Practise for your theory exam, one lesson at a time.</h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">
            After each lesson, answer that lesson’s exam questions in your own words, then mark your answer point by point.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/signup" size="lg" className="bg-brand-accent! text-white">
              Create your account
            </ButtonLink>
            <ButtonLink to="/login" size="lg" variant="secondary">
              Sign in
            </ButtonLink>
          </div>
          <p className="mt-4 text-sm text-white/75">Use your college email (it ends in @wicklowvec.ie).</p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <h2 className="text-2xl font-extrabold">How it works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            ['1', 'Sign up', 'Use your college email and choose your group. Pick the modules you take.'],
            ['2', 'Wait for approval', 'Your lecturer approves each module. You’ll see it open on “My modules”.'],
            ['3', 'Practise after each lesson', 'Type your answer, then tick the marking points you got. Then see the model answer.'],
          ].map(([n, t, d]) => (
            <li key={n}>
              <Card className="h-full">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-lg font-bold text-white">{n}</span>
                <h3 className="mt-3 text-lg font-bold">{t}</h3>
                <p className="mt-1 text-ink-soft">{d}</p>
              </Card>
            </li>
          ))}
        </ol>

        <h2 className="mt-10 text-2xl font-extrabold">Modules</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {MODULE_IDS.map((id) => {
            const m = MODULES[id]
            return (
              <li key={id}>
                <Card className="h-full border-t-8" style={{ borderTopColor: m.colors.dark }}>
                  <p className="text-sm font-semibold text-ink-soft">
                    {m.code} · {m.level} · group {m.group}
                  </p>
                  <h3 className="mt-1 text-lg font-bold">{m.title}</h3>
                  <p className="mt-2 text-sm text-ink-soft">Theory exam: {m.exam}</p>
                  {!m.ready && <p className="mt-2 text-sm font-semibold text-amber-800">Practice opens soon</p>}
                </Card>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
