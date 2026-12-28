import * as store from './store.js'
import * as cloud from './cloud.js'

const $ = (sel) => document.querySelector(sel)
const LANGS = {
  ko: { name: 'Korean', other: 'ja', placeholder: '단어' },
  ja: { name: 'Japanese', other: 'ko', placeholder: '言葉' },
}
const NUDGE_AT = 20 // unsorted words before the app mentions sorting
const BATCH = 30 // most words sent to the AI per tap

let lang = null
let filter = 'all' // 'all', 'unsorted' or 'g:<group>'
let editing = null
let suggested = []
let busy = false

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...kids)
  return node
}
const plural = (n) => `${n} ${n === 1 ? 'word' : 'words'}`

let toastTimer
function toast(text, action, run) {
  clearTimeout(toastTimer)
  const box = $('#toast')
  box.replaceChildren(text)
  if (action) box.append(el('button', { textContent: action, onclick: () => { box.replaceChildren(); run() } }))
  toastTimer = setTimeout(() => box.replaceChildren(), action ? 6000 : 3500)
}

// ---------- screens ----------
function route() {
  const next = location.hash.slice(1)
  lang = LANGS[next] ? next : null
  filter = 'all'
  $('#search').value = ''
  $('#add').reset()
  $('#home').hidden = !!lang
  $('#list').hidden = !lang
  document.documentElement.className = lang ? `lang-${lang}` : ''
  if (lang) {
    const { name, other, placeholder } = LANGS[lang]
    $('#title').textContent = name
    $('#switch').textContent = LANGS[other].name
    $('#switch').href = `#${other}`
    $('#word').lang = lang
    $('#word').placeholder = placeholder
    $('#edit [name=word]').lang = $('#edit [name=reading]').lang = lang
    $('#word').focus()
  }
  render()
}

function render() {
  for (const l of ['ko', 'ja']) {
    const n = store.inLang(l).length
    $(`#count-${l}`).textContent = n ? plural(n) : ''
  }
  if (!lang) return
  const words = store.inLang(lang)
  const unsorted = words.filter((w) => !w.grp)
  const groups = store.groupsIn(lang)
  if (filter.startsWith('g:') && !groups.includes(filter.slice(2))) filter = 'all'
  if (filter === 'unsorted' && !unsorted.length) filter = 'all'

  $('#groups').replaceChildren(...groups.map((value) => el('option', { value })))
  const chip = (key, label) => {
    const b = el('button', { type: 'button', textContent: label, onclick: () => { filter = key; render() } })
    b.setAttribute('aria-pressed', filter === key)
    return b
  }
  $('#browse').hidden = !words.length
  $('#chips').replaceChildren(
    chip('all', `All ${words.length}`),
    ...(unsorted.length ? [chip('unsorted', `Unsorted ${unsorted.length}`)] : []),
    ...groups.map((g) => chip(`g:${g}`, `${g} ${words.filter((w) => w.grp === g).length}`)),
  )

  // Offered at 20 unsorted words, or whenever you open Unsorted yourself.
  const snoozed = Number(localStorage.getItem(`word-catcher:later-${lang}`)) || 0
  $('#nudge').hidden = !(unsorted.length && (filter === 'unsorted' || unsorted.length >= Math.max(NUDGE_AT, snoozed)))
  $('#later').hidden = filter === 'unsorted'
  $('#nudge p').textContent = unsorted.length > BATCH
    ? `${plural(unsorted.length)} unsorted. AI can suggest groups for ${BATCH} at a time.`
    : `${plural(unsorted.length)} unsorted. AI can suggest groups.`
  $('#tidy').disabled = busy || !navigator.onLine
  $('#tidy').textContent = busy ? 'Thinking…' : navigator.onLine ? 'Suggest groups' : 'Needs internet'

  const q = store.clean($('#search').value).toLowerCase()
  const shown = words.filter((w) =>
    (filter === 'all' || (filter === 'unsorted' ? !w.grp : w.grp === filter.slice(2))) &&
    (!q || [w.word, w.reading, w.meaning, w.source, w.grp].some((s) => s.toLowerCase().includes(q))))
  $('#words').replaceChildren(...shown.map((w) => {
    const top = el('span', {}, el('span', { className: 'w', lang: w.lang, textContent: w.word }))
    if (w.reading) top.append(el('span', { className: 'r', lang: w.lang, textContent: w.reading }))
    const b = el('button', { type: 'button', onclick: () => openEdit(w.id) }, top,
      el('span', { className: 'g', textContent: w.grp }))
    if (w.meaning) b.append(el('span', { className: 'm', textContent: w.meaning }))
    if (w.source) b.append(el('span', { className: 's', textContent: w.source }))
    return el('li', {}, b)
  }))
  $('#empty').hidden = shown.length > 0
  $('#empty').textContent = words.length ? 'No words match.' : 'Words you save show up here.'
}

// ---------- adding ----------
$('#add').addEventListener('submit', (e) => {
  e.preventDefault()
  const form = e.target
  const data = Object.fromEntries(new FormData(form))
  const word = store.clean(data.word)
  if (!word) return $('#word').focus()
  const twin = store.findDuplicate(lang, word)
  if (twin) return toast('You already have this word.', 'Open it', () => openEdit(twin.id))
  let entry
  try {
    entry = store.add(lang, data)
  } catch {
    return toast('Could not save: this device is out of storage.')
  }
  form.reset()
  $('#word').focus()
  const looksLike = /\p{Script=Hangul}/u.test(word) ? 'ko' : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word) ? 'ja' : lang
  if (looksLike !== lang) {
    toast(`Saved, but it looks ${LANGS[looksLike].name}.`, `Move to ${LANGS[looksLike].name}`, () => {
      if (store.findDuplicate(looksLike, word)) store.update(entry.id, { deleted: true })
      else store.update(entry.id, { lang: looksLike })
    })
  } else toast('Saved')
})
// Enter while choosing kanji or finishing a syllable must not save a half-typed word.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault()
})
$('#search').addEventListener('input', render)

// ---------- editing ----------
function openEdit(id) {
  const w = store.get(id)
  if (!w) return
  editing = id
  const f = $('#edit form').elements
  for (const name of ['word', 'reading', 'meaning', 'source', 'grp']) f[name].value = w[name]
  $('#edit').returnValue = ''
  $('#edit').showModal()
}
$('#edit').addEventListener('close', () => {
  const how = $('#edit').returnValue
  const id = editing
  if (how === 'delete') {
    store.update(id, { deleted: true })
    toast('Deleted', 'Undo', () => store.update(id, { deleted: false }))
  } else if (how === 'save') {
    const values = Object.fromEntries([...new FormData($('#edit form'))].map(([k, v]) => [k, store.clean(v)]))
    if (values.word) store.update(id, values)
  }
})

// ---------- AI, only ever from this button ----------
$('#later').onclick = () => {
  const n = store.inLang(lang).filter((w) => !w.grp).length
  localStorage.setItem(`word-catcher:later-${lang}`, n + NUDGE_AT)
  render()
}
$('#tidy').onclick = async () => {
  if (busy) return
  if (!cloud.session()) return openSettings()
  const from = lang
  const batch = store.inLang(from).filter((w) => !w.grp).slice(-BATCH) // oldest first in line
  busy = true
  render()
  try {
    suggested = await cloud.suggestGroups(from, batch, store.groupsIn(from))
    if (!suggested.length) throw new Error('no suggestions came back')
    if (lang === from) openReview()
  } catch (e) {
    toast(cloud.session() ? `Could not get suggestions: ${e.message}` : 'Please sign in again in Settings.')
  } finally {
    busy = false
    render()
  }
}
function openReview() {
  $('#suggestions').replaceChildren(...suggested.map((s) => {
    const w = store.get(s.id)
    const tick = el('input', { type: 'checkbox', checked: true })
    tick.setAttribute('aria-label', `Sort ${w.word}`)
    const group = el('input', { value: s.group, maxLength: 40 })
    group.setAttribute('list', 'groups')
    group.setAttribute('aria-label', `Group for ${w.word}`)
    return el('li', {}, tick, el('div', {},
      el('b', { lang: w.lang, textContent: w.word }),
      el('small', { lang: w.lang, textContent: w.reading || s.reading }),
      el('small', { textContent: w.meaning || s.meaning })), group)
  }))
  $('#review').returnValue = ''
  $('#review').showModal()
}
$('#review').addEventListener('close', () => {
  if ($('#review').returnValue !== 'save') return
  const changes = new Map()
  ;[...$('#suggestions').children].forEach((li, i) => {
    const [tick, group] = li.querySelectorAll('input')
    const s = suggested[i]
    const w = store.get(s.id)
    if (!tick.checked || !w || w.deleted) return
    // Your own readings and meanings are never replaced.
    changes.set(s.id, { grp: store.clean(group.value), reading: w.reading || s.reading, meaning: w.meaning || s.meaning })
  })
  if (!changes.size) return
  store.updateMany(changes)
  toast(`Sorted ${plural(changes.size)}`)
})

// ---------- settings, sync, backup ----------
let syncText = ''
function renderSettings() {
  const s = cloud.session()
  $('#signin').hidden = !!s
  $('#signedin').hidden = !s
  $('#who').textContent = s ? `Signed in as ${s.email}` : ''
  $('#sync-state').textContent = syncText
}
function openSettings() {
  renderSettings()
  $('#settings').showModal()
}
$('[data-open=settings]').onclick = openSettings

async function syncNow() {
  if (!cloud.session()) return
  if (!navigator.onLine) syncText = 'Offline. Your words are saved here and will sync later.'
  else {
    try {
      await cloud.sync()
      syncText = `Synced at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    } catch (e) {
      syncText = `Not synced: ${e.message}. Your words are still saved on this device.`
    }
  }
  renderSettings()
}
let syncTimer
store.onChange(() => {
  render()
  if (!store.all().some((w) => w.dirty)) return
  clearTimeout(syncTimer)
  syncTimer = setTimeout(syncNow, 2500)
})
$('#signin').addEventListener('submit', async (e) => {
  e.preventDefault()
  const form = e.target
  const error = form.querySelector('.error')
  const button = form.querySelector('button')
  error.textContent = ''
  button.disabled = true
  try {
    await cloud.signIn(form.elements.email.value.trim(), form.elements.password.value)
    form.reset()
    syncText = 'Syncing…'
    renderSettings()
    await syncNow()
  } catch (err) {
    error.textContent = navigator.onLine ? `Could not sign in: ${err.message}` : 'You need internet to sign in.'
  } finally {
    button.disabled = false
  }
})
$('#sync-now').onclick = syncNow
$('#signout').onclick = () => { cloud.signOut(); renderSettings() }
$('#export').onclick = () => {
  const blob = new Blob([JSON.stringify({ words: store.all().map(store.toRow) }, null, 1)], { type: 'application/json' })
  const a = el('a', { href: URL.createObjectURL(blob), download: `words-${new Date().toISOString().slice(0, 10)}.json` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
$('#import').onclick = () => $('#file').click()
$('#file').onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  $('#settings').close()
  try {
    toast(`Loaded ${plural(store.merge(store.parseBackup(await file.text()), true))}`)
  } catch {
    toast('That file is not a Word Catcher backup.')
  }
}

window.addEventListener('hashchange', route)
window.addEventListener('online', () => { render(); syncNow() })
window.addEventListener('offline', render)
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow() })
navigator.storage?.persist?.()
navigator.serviceWorker?.register('sw.js')
route()
syncNow()
