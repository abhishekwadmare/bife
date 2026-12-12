import { Navigate, useNavigate, useParams } from 'react-router'
import { useModuleAccess, useModuleContent } from '../lib/access'
import { MODULES } from '../lib/modules'
import { Button, Card, FullPageSpinner, ModuleTheme } from '../components/ui'
import { marksLabel } from '../lib/practice'

/** One question with its marking points and model answer (linked from the end-of-part summary). */
export default function Review() {
  const params = useParams()
  const nav = useNavigate()
  const { access, module } = useModuleAccess(params.module)
  const data = useModuleContent(access === 'open' || access === 'preview' ? module : null)
  if (!module || !(access === 'open' || access === 'preview')) return <Navigate to={module ? `/${module}` : '/modules'} replace />
  if (!data) return <FullPageSpinner />
  const q = data.content.questions.find((x) => x.id === params.qid)
  if (!q) return <p className="p-6">Question not found.</p>
  return (
    <ModuleTheme m={MODULES[module]}>
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Button variant="ghost" size="sm" onClick={() => (window.history.length > 1 ? nav(-1) : nav(`/${module}`))}>
          ← Back
        </Button>
        <p className="text-sm font-semibold text-ink-soft">
          Lesson {q.lesson} · {marksLabel(q)}
        </p>
        {q.scenario && (
          <p className="rounded-xl bg-mod-tint p-3">
            <span className="block text-xs font-bold uppercase tracking-wide text-ink-soft">Scenario</span>
            {q.scenario}
          </p>
        )}
        <h1 className="text-2xl font-bold">{q.q}</h1>
        <Card>
          <h2 className="font-bold">Marking points</h2>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {q.points.map((p, i) => (
              <li key={i}>
                {p.text} <span className="text-sm text-ink-soft">({p.marks})</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="border-l-8 border-mod">
          <h2 className="font-bold">Model answer</h2>
          <p className="mt-1 whitespace-pre-wrap">{q.answer}</p>
          {q.accept.length > 0 && <p className="mt-2 text-sm text-ink-soft">Also accept: {q.accept.join('; ')}</p>}
        </Card>
      </div>
    </ModuleTheme>
  )
}
