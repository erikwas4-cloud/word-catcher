import { SUPABASE_KEY, SUPABASE_URL } from './config.js'
import * as store from './store.js'

const SESSION = 'word-catcher:session'
const CURSOR = 'word-catcher:cursor'
const TABLE = '/rest/v1/word_catcher_words'
const PAGE = 500

export const session = () => {
  try { return JSON.parse(localStorage.getItem(SESSION)) } catch { return null }
}

async function request(path, { token, headers, body, ...rest } = {}) {
  const res = await fetch(SUPABASE_URL + path, {
    ...rest,
    signal: AbortSignal.timeout(45000),
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { /* not JSON */ }
  if (!res.ok) {
    const err = new Error(data?.error_description || data?.msg || data?.message || data?.error || `Error ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

function saveSession(d) {
  localStorage.setItem(SESSION, JSON.stringify({
    access: d.access_token, refresh: d.refresh_token,
    expires: Date.now() + d.expires_in * 1000, email: d.user?.email ?? '',
  }))
}

export async function signIn(email, password) {
  saveSession(await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }))
  localStorage.removeItem(CURSOR)
  store.markAllDirty()
}

export function signOut() {
  const s = session()
  localStorage.removeItem(SESSION)
  localStorage.removeItem(CURSOR)
  if (s) request('/auth/v1/logout?scope=local', { method: 'POST', token: s.access }).catch(() => {})
}

let refreshing = null
async function token() {
  const s = session()
  if (!s) throw new Error('Sign in first')
  if (s.expires - Date.now() > 60000) return s.access
  refreshing ??= request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } })
    .then((d) => { if (session()) saveSession(d) })
    .catch((e) => {
      if (e.status === 400 || e.status === 401) localStorage.removeItem(SESSION)
      throw e
    })
    .finally(() => { refreshing = null })
  await refreshing
  return token()
}

let syncing = null
export function sync() {
  syncing ??= doSync().finally(() => { syncing = null })
  return syncing
}

async function doSync() {
  const t = await token()
  // Pull before pushing, so an old offline edit can't replace a newer one.
  const cursor = localStorage.getItem(CURSOR)
  // Step back a minute so rows saved at almost the same moment are not missed.
  const since = cursor ? `&synced_at=gte.${encodeURIComponent(new Date(Date.parse(cursor) - 60000).toISOString())}` : ''
  let newest = cursor
  for (let offset = 0; ; offset += PAGE) {
    const rows = await request(`${TABLE}?select=*&order=synced_at,id&limit=${PAGE}&offset=${offset}${since}`, { token: t })
    store.merge(rows, false)
    if (rows.length) newest = rows.at(-1).synced_at
    if (rows.length < PAGE) break
  }
  if (newest) localStorage.setItem(CURSOR, newest)

  const dirty = store.all().filter((w) => w.dirty)
  for (let i = 0; i < dirty.length; i += PAGE) {
    const part = dirty.slice(i, i + PAGE)
    await request(`${TABLE}?on_conflict=user_id,id`, {
      method: 'POST', token: t, body: part.map(store.toRow),
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    })
    store.markSynced(part)
  }
}

// The only place the app uses AI. Called from one button, never on its own.
export async function suggestGroups(lang, words, groups) {
  const data = await request('/functions/v1/sort-words', {
    method: 'POST', token: await token(),
    body: {
      lang, groups,
      words: words.map((w, i) => ({ n: i, word: w.word, meaning: w.meaning, reading: w.reading })),
    },
  })
  return data.items
    .filter((it) => words[it.n])
    .map((it) => ({ id: words[it.n].id, group: it.group, reading: it.reading, meaning: it.meaning }))
}
