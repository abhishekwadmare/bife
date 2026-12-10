import { useEffect, useState } from 'react'
import { useAuth } from './auth'
import { loadModule, MODULES } from './modules'
import { setLocalOnly } from './store'
import type { HintFile, ModuleContent, ModuleId } from '../content/types'

export type Access = 'open' | 'preview' | 'pending' | 'rejected' | 'none' | 'not-ready' | 'unknown'

/** Can the signed-in user practise this module? The admin may preview any ready module. */
export function useModuleAccess(id: string | undefined): { access: Access; module: ModuleId | null } {
  const { profile, enrolments } = useAuth()
  if (!id || !(id in MODULES)) return { access: 'unknown', module: null }
  const m = id as ModuleId
  const e = enrolments.find((x) => x.module === m)
  let access: Access = e?.status === 'approved' ? 'open' : e?.status ?? 'none'
  if (access !== 'open' && profile?.is_admin) access = 'preview'
  if ((access === 'open' || access === 'preview') && !MODULES[m].ready) access = 'not-ready'
  setLocalOnly(access === 'preview')
  return { access, module: m }
}

export function useModuleContent(id: ModuleId | null) {
  const [data, setData] = useState<{ content: ModuleContent; hints: HintFile } | null>(null)
  useEffect(() => {
    if (!id) return
    const p = loadModule(id)
    if (p) void p.then(setData)
  }, [id])
  return data
}

export const ACCESS_TEXT: Record<Exclude<Access, 'open' | 'preview'>, string> = {
  pending: 'Waiting for approval. Your lecturer will open this module for you soon. This page checks again by itself, so you can leave it open.',
  rejected: 'This module request was not approved. Ask your lecturer if you think this is a mistake.',
  none: 'You have not joined this module yet. Go to My modules and choose “Join another module”.',
  'not-ready': 'Practice for this module opens soon.',
  unknown: 'That page does not exist.',
}
