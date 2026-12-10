import { CheckListIcon, KeyIcon, ModuleIcon, TerminalIcon } from '../components/Icons'
import { ButtonLink, Card, Tag } from '../components/ui'
import { MODULE_IDS, MODULES } from '../lib/modules'

/** What one practice question looks like, shown on the home page. */
function PreviewWindow() {
  return (
    <figure className="w-full max-w-md overflow-hidden rounded-xl bg-brand-2 text-left shadow-2xl shadow-black/40 ring-1 ring-signal/30" aria-label="Example practice question">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
        <span className="h-3 w-3 rounded-full bg-rose-400/80" />
        <span className="h-3 w-3 rounded-full bg-amber-300/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
        <span className="ml-2 font-mono text-xs text-white/60">csh · lesson 3 · Q 01/24</span>
      </div>
      <div className="space-y-3 p-4 font-mono text-sm leading-relaxed">
        <p className="text-amber-200">★ past paper · 1 mark</p>
        <p className="font-sans text-base font-semibold text-white">What is the function of a trace on the motherboard?</p>
        <p className="rounded-md bg-black/30 px-3 py-2 text-white/90">
          <span className="text-signal">&gt;</span> carries signals between the parts<span className="cursor-blink text-signal">▌</span>
        </p>
        <p className="text-white/70">
          hint: <span className="tracking-widest text-white">a c_____ l___ …</span>
        </p>
        <p className="text-emerald-300">✓ 1 / 1, no hints</p>
      </div>
    </figure>
  )
}

export function Landing() {
  return (
    <div>
      <section className="circuit bg-brand text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 pb-14 pt-10 sm:pt-16 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="font-mono text-sm text-signal">// theory exam practice</p>
            <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-5xl">
              Practise for your theory exam, one lesson at a time.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-white/80">
              After each lesson, answer that lesson’s exam questions in your own words, then mark your answer point by point.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/signup" size="lg" variant="signal">
                Create your account
              </ButtonLink>
              <ButtonLink to="/login" size="lg" variant="secondary" className="bg-transparent text-white ring-white/40 hover:bg-white/10">
                Sign in
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-white/70">Use your college email (it ends in @wicklowvec.ie).</p>
          </div>
          <div className="flex justify-center lg:justify-end">
            <PreviewWindow />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <h2 className="text-2xl font-extrabold">How it works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            ['01', KeyIcon, 'Sign up', 'Use your college email and choose your group. Pick the modules you take.'],
            ['02', CheckListIcon, 'Wait for approval', 'Your lecturer approves each module. You’ll see it open on “My modules”.'],
            ['03', TerminalIcon, 'Practise after each lesson', 'Type your answer, then tick the marking points you got. Then see the model answer.'],
          ].map(([n, Icon, t, d]) => {
            const I = Icon as typeof KeyIcon
            return (
              <li key={n as string}>
                <Card className="h-full">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-signal">
                      <I />
                    </span>
                    <span className="font-mono text-sm font-bold text-signal-ink">{n as string}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold">{t as string}</h3>
                  <p className="mt-1 text-ink-soft">{d as string}</p>
                </Card>
              </li>
            )
          })}
        </ol>

        <h2 className="mt-10 text-2xl font-extrabold">Modules</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {MODULE_IDS.map((id) => {
            const m = MODULES[id]
            return (
              <li key={id}>
                <Card className="h-full overflow-hidden p-0!">
                  <div className="circuit flex items-center gap-3 px-5 py-4 text-white" style={{ backgroundColor: m.colors.dark, ['--trace' as string]: m.colors.accent }}>
                    <ModuleIcon id={id} className="h-8 w-8" />
                    <span className="font-mono text-sm font-semibold">{m.code}</span>
                  </div>
                  <div className="p-5">
                    <h3 className="text-lg font-bold">{m.title}</h3>
                    <p className="mt-1 flex flex-wrap gap-1.5">
                      <Tag>{m.level}</Tag>
                      <Tag>group {m.group}</Tag>
                    </p>
                    <p className="mt-3 text-sm text-ink-soft">Theory exam: {m.exam}</p>
                    {m.ready ? (
                      <p className="mt-2 text-sm font-semibold text-emerald-800">✓ Practice open</p>
                    ) : (
                      <p className="mt-2 text-sm font-semibold text-amber-800">Practice opens soon</p>
                    )}
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
