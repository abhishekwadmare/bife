// Makes one audio clip per question: the model answer read aloud in a natural Irish English voice.
// The clip is the last hint on the practice screen (Abhi, 10 Dec 2026: it counts as one more hint).
//
// Run on a PC with internet:  python -m pip install --user edge-tts   then   npm run audio
// Uses Microsoft's free neural voices (edge-tts). Only the public question-bank answers are sent; nothing about learners.
// Output: public/audio/<module>/<id>.mp3 (served by GitHub Pages) and src/content/audio_<module>.json,
// which keeps a hash of the spoken text so a changed answer is re-recorded (and the check catches stale clips).
// Not run in CI (needs the network); the clips are committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { spokenText, textHash } from './lib/audio.mjs'

const run = promisify(execFile)
const PARALLEL = 6

const VOICE = 'en-IE-EmilyNeural'
const RATE = '-5%' // a touch slower than normal, for note-taking
const modules = process.argv.slice(2).length ? process.argv.slice(2) : ['csh']
const force = process.env.FORCE === '1'

for (const module of modules) {
  const content = JSON.parse(readFileSync(join('src/content', `${module}.json`), 'utf8'))
  const outDir = join('public/audio', module)
  mkdirSync(outDir, { recursive: true })
  const manifestFile = join('src/content', `audio_${module}.json`)
  const old = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : { clips: {} }
  // Keep the clips that still match; resume after an interruption (the manifest is saved as we go).
  const clips = {}
  const todo = []
  for (const q of content.questions) {
    const text = spokenText(q.answer)
    const hash = textHash(text, VOICE, RATE)
    const file = join(outDir, `${q.id}.mp3`)
    if (!force && old.clips[q.id] === hash && existsSync(file) && statSync(file).size > 1000) clips[q.id] = hash
    else todo.push({ id: q.id, text, hash, file })
  }
  const kept = Object.keys(clips).length
  const save = () =>
    writeFileSync(manifestFile, JSON.stringify({ module, voice: VOICE, rate: RATE, clips: Object.fromEntries(content.questions.filter((q) => clips[q.id]).map((q) => [q.id, clips[q.id]])) }, null, 1) + '\n')
  let made = 0
  const worker = async () => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      for (let tries = 1; ; tries++) {
        try {
          await run('python', ['-m', 'edge_tts', '--voice', VOICE, `--rate=${RATE}`, '--text', job.text, '--write-media', job.file])
          if (statSync(job.file).size < 1000) throw new Error('clip too small')
          break
        } catch (e) {
          if (tries >= 3) throw new Error(`${job.id}: could not make the clip (${e.message})`)
        }
      }
      clips[job.id] = job.hash
      made++
      save()
      process.stdout.write(`\r${module}: ${made} made, ${kept} unchanged`)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  save()
  console.log(`\r${module}: ${made} made, ${kept} unchanged, ${Object.keys(clips).length} clips -> ${outDir}`)
}
