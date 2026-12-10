import type { ReactNode } from 'react'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  )
}

export function Privacy() {
  return (
    <article className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Privacy notice</h1>
      <p className="mt-2 text-ink-soft">BIFE Exam Practice, Bray Institute of Further Education (part of Kildare and Wicklow ETB).</p>

      <Section title="What we keep">
        <ul className="list-disc space-y-1 pl-6">
          <li>Your first name, last name and group (NA, NB or NC).</li>
          <li>Your college email address (it ends in @wicklowvec.ie).</li>
          <li>Which modules you asked to join, and whether your lecturer approved them.</li>
          <li>
            Your practice: the question, what you typed, the marking points you ticked, your score, how many hints you used, whether you
            used “I’m stuck”, and the date.
          </li>
          <li>Practice papers you do on the site, and any comment your lecturer adds.</li>
        </ul>
        <p>
          We do <strong>not</strong> keep your student number, phone number, date of birth or anything else. There are no adverts, no
          analytics and no tracking cookies.
        </p>
      </Section>

      <Section title="Why">
        <p>So you can practise for your QQI theory exams, see your progress, and so your lecturer can see which questions the class finds hard and go over them in class.</p>
      </Section>

      <Section title="Where it is kept">
        <p>In a Supabase database in the European Union. Your password is stored encrypted; nobody can read it, including your lecturer.</p>
      </Section>

      <Section title="Who can see it">
        <p>You see only your own data. Your lecturer (the site admin) can see everyone’s. Nobody else can.</p>
      </Section>

      <Section title="How long">
        <p>Until the end of this academic year. Then all learner accounts and their data are deleted.</p>
      </Section>

      <Section title="Delete your data or ask a question">
        <p>
          Ask your lecturer at any time and they will delete your account and all your data from the site. For data protection
          questions you can also contact the Kildare and Wicklow ETB Data Protection Officer.
        </p>
      </Section>
    </article>
  )
}
