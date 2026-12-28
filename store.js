// Words live on this device first. The network is never needed to add or read them.
const KEY = 'word-catcher:words'
const FIELDS = ['id', 'lang', 'word', 'reading', 'meaning', 'source', 'grp', 'created_at', 'updated_at', 'deleted']

let words = load()
const listeners = new Set()

function load() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function commit(next) {
  // Write first: if storage is full this throws and the old list stays intact.
  localStorage.setItem(KEY, JSON.stringify(next))
  words = next
  listeners.forEach((fn) => fn())
}

// Another tab changed the list.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    words = load()
    listeners.forEach((fn) => fn())
  })
}

export const onChange = (fn) => listeners.add(fn)
export const all = () => words
export const inLang = (lang) =>
  words.filter((w) => w.lang === lang && !w.deleted).sort((a, b) => b.created_at - a.created_at)
export const get = (id) => words.find((w) => w.id === id)
export const groupsIn = (lang) =>
  [...new Set(inLang(lang).map((w) => w.grp).filter(Boolean))].sort((a, b) => a.localeCompare(b))

export const clean = (s) => String(s ?? '').normalize('NFC').trim()
export const findDuplicate = (lang, word) => inLang(lang).find((w) => w.word === clean(word))

export function add(lang, { word, meaning = '', reading = '' }) {
  const now = Date.now()
  const entry = {
    id: crypto.randomUUID(), lang, word: clean(word), reading: clean(reading), meaning: clean(meaning),
    source: '', grp: '', created_at: now, updated_at: now, deleted: false, dirty: true,
  }
  commit([...words, entry])
  return entry
}

// changes: Map of id -> fields to change
export function updateMany(changes) {
  commit(words.map((w) =>
    changes.has(w.id)
      ? { ...w, ...changes.get(w.id), updated_at: Math.max(Date.now(), w.updated_at + 1), dirty: true }
      : w))
}
export const update = (id, fields) => updateMany(new Map([[id, fields]]))

export const toRow = (w) => Object.fromEntries(FIELDS.map((f) => [f, w[f]]))

// The newest edit of each word wins, word by word.
export function merge(rows, dirty) {
  const byId = new Map(words.map((w) => [w.id, w]))
  let changed = 0
  for (const row of rows) {
    const mine = byId.get(row.id)
    if (mine && mine.updated_at >= row.updated_at) continue
    byId.set(row.id, { ...toRow(row), dirty })
    changed++
  }
  if (changed) commit([...byId.values()])
  return changed
}

export function markSynced(sent) {
  const at = new Map(sent.map((w) => [w.id, w.updated_at]))
  commit(words.map((w) => (w.dirty && at.get(w.id) === w.updated_at ? { ...w, dirty: false } : w)))
}
export const markAllDirty = () => commit(words.map((w) => ({ ...w, dirty: true })))

export function parseBackup(text) {
  const list = JSON.parse(text)?.words
  if (!Array.isArray(list)) throw new Error('not a backup')
  const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
  return list
    .filter((w) => w && uuid.test(w.id) && ['ko', 'ja'].includes(w.lang) && clean(w.word))
    .map((w) => ({
      id: w.id, lang: w.lang, word: clean(w.word), reading: clean(w.reading), meaning: clean(w.meaning),
      source: clean(w.source), grp: clean(w.grp), created_at: Number(w.created_at) || Date.now(),
      updated_at: Number(w.updated_at) || Date.now(), deleted: w.deleted === true,
    }))
}
