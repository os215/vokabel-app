// Vokabeltrainer - Mobile Web App
let currentListId = null
let currentList = null
let words = []
let practiceQueue = []
let current = null
let practiceReverse = false
let practiceTotal = 0     // number of cards in the current round
let wrongWords = []       // words answered wrong in the current round
let learnedSinceGame = 0  // answered words since the last game break (#48)
let recentWords = []      // distinct words answered since the last game break

// DOM refs
let listSelector, newListBtn, listEl, addForm, wordIn, transIn, startBtn, reverseToggle
let practiceCard, practiceSetup, cardWord, answerIn, checkBtn, nextBtn, markCorrect, feedback, stats, statsSummary, progressBar
let practiceResult, resultSummary, wrongList, retryWrongBtn
let streakBadge, scoreBadge, resultStars

// Motivation (ticket #46): streak of correct answers in a row, points per round, best streak (per device)
let streak = 0
let roundScore = 0
let bestStreak = Number(localStorage.getItem('bestStreak')) || 0

const PRAISE = ['Richtig! 🎉', 'Super! 🌟', 'Klasse! 💪', 'Genau so! ✨', 'Stark! 🚀', 'Spitze! 🏆', 'Perfekt! 💯', 'Toll gemacht! 🥳']
const STREAK_PRAISE = { 3: '3 in Folge – du bist on fire! 🔥', 5: '5 in Folge – unglaublich! 🤩', 10: '10 in Folge – Vokabel-Profi! 👑' }
const ENCOURAGE = ['Fast! Beim nächsten Mal klappt\'s 💪', 'Nicht schlimm – so lernt man! 🌱', 'Kopf hoch, weiter geht\'s! 🙌', 'Gleich hast du\'s! 💡']
const GREETINGS = [
  ['🚀', 'Jede Vokabel bringt dich weiter!'],
  ['🌈', 'Schön, dass du da bist – los geht\'s!'],
  ['🧠', 'Dein Gehirn freut sich auf Training!'],
  ['🏆', 'Heute holst du dir neue Sterne!'],
  ['🦄', 'Ein paar Minuten reichen schon!'],
  ['🎯', 'Ziel: eine neue Bestserie!']
]
const CONFETTI_COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ec4899', '#facc15']

function randomOf(list) {
  return list[Math.floor(Math.random() * list.length)]
}

// A word counts as "sicher" (mastered) when it was answered correctly at least half of the time
function isMastered(w) {
  return (w.correct || 0) > 0 && (w.correct || 0) * 2 >= (w.attempts || 0)
}

// Star rating for a round: 3 = all right, 2 = at least 70 %, 1 = at least 40 %, else 0
function starsFor(right, total) {
  if (total <= 0) return 0
  const ratio = right / total
  if (ratio >= 1) return 3
  if (ratio >= 0.7) return 2
  if (ratio >= 0.4) return 1
  return 0
}

function restartAnimation(el, cls) {
  if (!el) return
  el.classList.remove(cls)
  void el.offsetWidth
  el.classList.add(cls)
}

function launchConfetti(count = 80) {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const box = document.createElement('div')
  box.className = 'confetti'
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('i')
    piece.style.left = Math.random() * 100 + 'vw'
    piece.style.background = randomOf(CONFETTI_COLORS)
    piece.style.animationDuration = (1.8 + Math.random() * 1.8) + 's'
    piece.style.animationDelay = (Math.random() * 0.5) + 's'
    piece.style.setProperty('--drift', (Math.random() * 160 - 80) + 'px')
    box.appendChild(piece)
  }
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 4500)
}

function renderMotivation() {
  if (scoreBadge) scoreBadge.textContent = `⭐ ${roundScore}`
  if (streakBadge) {
    streakBadge.textContent = `🔥 ${streak}`
    streakBadge.classList.toggle('visible', streak >= 2)
  }
}

function setFeedback(type, main, sub) {
  feedback.className = 'feedback ' + type
  feedback.textContent = ''
  const strong = document.createElement('span')
  strong.textContent = main
  feedback.appendChild(strong)
  if (sub) {
    const small = document.createElement('span')
    small.className = 'feedback-sub'
    small.textContent = sub
    feedback.appendChild(small)
  }
  restartAnimation(practiceCard, type === 'correct' ? 'glow-correct' : 'glow-wrong')
  practiceCard.classList.remove(type === 'correct' ? 'glow-wrong' : 'glow-correct')
}

function countCorrect() {
  streak++
  roundScore++
  if (streak > bestStreak) {
    bestStreak = streak
    try { localStorage.setItem('bestStreak', String(bestStreak)) } catch (e) { /* ignore */ }
  }
  renderMotivation()
  if (streak >= 2) restartAnimation(streakBadge, 'bump')
}

function updateWelcome() {
  const [emoji, text] = randomOf(GREETINGS)
  const emojiEl = document.getElementById('welcomeEmoji')
  const greetEl = document.getElementById('welcomeGreeting')
  if (emojiEl) emojiEl.textContent = emoji
  if (greetEl) greetEl.textContent = text
  const bestEl = document.getElementById('bestStreak')
  if (bestEl) {
    bestEl.style.display = bestStreak >= 2 ? 'block' : 'none'
    bestEl.textContent = `🔥 Deine beste Serie: ${bestStreak} richtig in Folge`
  }
}

// Permissions (mirrors server-side ListAccess; the server enforces them)
function isOwnList(list) {
  return !!list && !!window.usermail && list.ownerEmail === window.usermail
}

function canEditList(list) {
  return !!list && (window.isPowerUser || (window.isMember && isOwnList(list)))
}

function canEditCurrent() {
  return canEditList(currentList)
}

function canSendComments() {
  return window.isPowerUser || window.isMember
}

function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  return isNaN(d) ? '' : d.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
}

// API helpers
async function apiGet(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function apiPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function apiPut(url, body) {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function apiDelete(url) {
  const res = await fetch(url, { method: 'DELETE' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

// Classes and subjects (#50): lists belong to a class and subject; the user picks both at sign-in
let schoolClasses = []
let subjects = []
let mySelection = { schoolClass: null, subject: null }

async function loadClassChoices() {
  try {
    const [classes, selection] = await Promise.all([apiGet('/api/classes'), apiGet('/api/classes/selection')])
    schoolClasses = classes.map(c => c.name)
    subjects = selection.subjects || []
    mySelection = { schoolClass: selection.schoolClass, subject: selection.subject }
  } catch (e) {
    console.error('Failed to load classes', e)
  }
}

function listScopeLabel(list) {
  return `${list.schoolClass || 'alle Klassen'} · ${list.subject || 'alle Fächer'}`
}

function fillScopeSelect(select, values, current, allLabel) {
  select.innerHTML = ''
  const choices = [...values]
  if (current && !choices.includes(current)) choices.unshift(current) // e.g. a class that was deleted
  if (window.isPowerUser || !current) {
    const all = document.createElement('option')
    all.value = ''
    all.textContent = allLabel
    all.disabled = !window.isPowerUser
    select.appendChild(all)
  }
  choices.forEach(v => {
    const opt = document.createElement('option')
    opt.value = v
    opt.textContent = v
    select.appendChild(opt)
  })
  select.value = current || ''
}

// Load lists
async function loadLists() {
  try {
    const lists = await apiGet('/api/vocab/lists')
    listSelector.innerHTML = ''
    if (lists.length === 0) {
      listSelector.innerHTML = '<option value="">Keine Listen vorhanden</option>'
      currentListId = null
      currentList = null
      words = []
      renderList()
      updateStatsSummary()
      loadComments()
      loadInbox()
      return
    }
    const ownLists = lists.filter(isOwnList)
    const otherLists = lists.filter(l => !isOwnList(l))
    const addGroup = (label, groupLists) => {
      if (groupLists.length === 0) return
      const group = document.createElement('optgroup')
      group.label = label
      groupLists.forEach(list => {
        const opt = document.createElement('option')
        opt.value = list.id
        opt.textContent = (list.published ? '' : '🔒 ') + list.name + (window.isPowerUser ? ` (${listScopeLabel(list)})` : '')
        group.appendChild(opt)
      })
      listSelector.appendChild(group)
    }
    if (ownLists.length > 0 && otherLists.length > 0) {
      addGroup('Meine Listen', ownLists)
      addGroup('Listen von anderen', otherLists)
    } else {
      lists.forEach(list => {
        const opt = document.createElement('option')
        opt.value = list.id
        opt.textContent = (list.published ? '' : '🔒 ') + list.name + (window.isPowerUser ? ` (${listScopeLabel(list)})` : '')
        listSelector.appendChild(opt)
      })
    }
    const storedId = localStorage.getItem('vokabel-app:currentListId')
    if (storedId && lists.find(l => l.id == storedId)) {
      listSelector.value = storedId
    } else {
      listSelector.value = lists[0].id
    }
    await loadCurrentList()
    loadInbox()
  } catch (e) {
    console.error('Failed to load lists', e)
    listSelector.innerHTML = '<option value="">Fehler beim Laden</option>'
  }
}

async function loadCurrentList() {
  const id = listSelector.value
  if (!id) {
    currentListId = null
    currentList = null
    words = []
    renderList()
    updateStatsSummary()
    loadComments()
    return
  }
  try {
    currentList = await apiGet(`/api/vocab/lists/${id}`)
    currentListId = currentList.id
    words = currentList.words || []
    localStorage.setItem('vokabel-app:currentListId', currentListId)
    renderList()
    renderStats()
    updateStatsSummary()
    loadComments()
  } catch (e) {
    console.error('Failed to load list', e)
  }
}

// Add panel: manual entry or scanning a photo
let addMode = 'manual'

function applyAddMode() {
  const readOnly = !!currentList && !canEditCurrent()
  const modeSwitch = document.getElementById('addModeSwitch')
  const scanPanel = document.getElementById('scanPanel')
  if (modeSwitch) {
    modeSwitch.style.display = readOnly ? 'none' : ''
    modeSwitch.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === addMode))
  }
  if (addForm) addForm.style.display = (readOnly || addMode !== 'manual') ? 'none' : ''
  if (scanPanel) scanPanel.style.display = (readOnly || addMode !== 'scan') ? 'none' : ''
}

// Shrinks a photo in the browser (phone photos are huge) and returns it as JPEG blob
const SCAN_MAX_SIDE = 2400
function prepareScanImage(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, SCAN_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(blob => resolve(blob || file), 'image/jpeg', 0.9)
    }
    // Format the browser can't decode: let the server try the original file
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file) }
    img.src = url
  })
}

function addScanRow(word = '', translation = '') {
  const rows = document.getElementById('scanRows')
  const row = document.createElement('div')
  row.className = 'scan-row'
  row.innerHTML = `
    <input type="checkbox" class="scan-row-check" checked title="Übernehmen" />
    <input type="text" class="scan-row-word" placeholder="Wort" autocomplete="off" />
    <input type="text" class="scan-row-translation" placeholder="Übersetzung" autocomplete="off" />
    <button type="button" class="scan-row-remove" title="Zeile entfernen">✕</button>`
  row.querySelector('.scan-row-word').value = word
  row.querySelector('.scan-row-translation').value = translation
  const update = () => {
    const complete = row.querySelector('.scan-row-word').value.trim() && row.querySelector('.scan-row-translation').value.trim()
    row.classList.toggle('incomplete', !complete)
    updateScanSaveButton()
  }
  row.querySelectorAll('input').forEach(i => i.addEventListener('input', update))
  row.querySelector('.scan-row-check').addEventListener('change', update)
  row.querySelector('.scan-row-remove').onclick = () => { row.remove(); updateScanSaveButton() }
  rows.appendChild(row)
  update()
  return row
}

function selectedScanPairs() {
  return [...document.querySelectorAll('#scanRows .scan-row')]
    .filter(r => r.querySelector('.scan-row-check').checked)
    .map(r => ({
      word: r.querySelector('.scan-row-word').value.trim(),
      translation: r.querySelector('.scan-row-translation').value.trim()
    }))
    .filter(p => p.word && p.translation)
}

function updateScanSaveButton() {
  const btn = document.getElementById('scanSave')
  if (!btn) return
  const n = selectedScanPairs().length
  btn.disabled = n === 0
  btn.textContent = n === 1 ? '1 Vokabel übernehmen' : `${n} Vokabeln übernehmen`
}

function setupScan() {
  const fileIn = document.getElementById('scanFile')
  if (!fileIn) return
  const preview = document.getElementById('scanPreview')
  const scanBtn = document.getElementById('scanBtn')
  const status = document.getElementById('scanStatus')
  const result = document.getElementById('scanResult')
  const rows = document.getElementById('scanRows')

  document.querySelectorAll('#addModeSwitch .mode-btn').forEach(btn => {
    btn.onclick = () => { addMode = btn.dataset.mode; applyAddMode() }
  })

  fileIn.onchange = () => {
    const file = fileIn.files[0]
    status.textContent = ''
    if (preview.src) URL.revokeObjectURL(preview.src)
    if (!file) {
      preview.style.display = 'none'
      preview.removeAttribute('src')
      scanBtn.disabled = true
      return
    }
    preview.src = URL.createObjectURL(file)
    preview.style.display = 'block'
    scanBtn.disabled = false
  }

  scanBtn.onclick = async () => {
    const file = fileIn.files[0]
    if (!file) return
    scanBtn.disabled = true
    status.textContent = '⏳ Vokabeln werden erkannt… das kann einige Sekunden dauern.'
    try {
      const image = await prepareScanImage(file)
      const form = new FormData()
      form.append('image', image, 'scan.jpg')
      form.append('lang', document.getElementById('scanLang').value)
      const res = await fetch('/api/vocab/scan', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Das Foto konnte nicht ausgewertet werden.')
      rows.innerHTML = ''
      ;(data.pairs || []).forEach(p => addScanRow(p.word, p.translation))
      document.getElementById('scanRawText').textContent = data.text || ''
      result.style.display = 'block'
      const found = (data.pairs || []).length
      status.textContent = found
        ? `${found} Zeilen erkannt. Bitte kurz prüfen und dann übernehmen.`
        : 'Es wurden keine Vokabeln erkannt. Versuche ein schärferes Foto oder trage sie unten von Hand ein.'
      if (!found) addScanRow()
      updateScanSaveButton()
    } catch (e) {
      status.textContent = '⚠️ ' + e.message
    } finally {
      scanBtn.disabled = false
    }
  }

  document.getElementById('scanAddRow').onclick = () => addScanRow().querySelector('.scan-row-word').focus()

  document.getElementById('scanSwap').onclick = () => {
    rows.querySelectorAll('.scan-row').forEach(r => {
      const w = r.querySelector('.scan-row-word')
      const t = r.querySelector('.scan-row-translation')
      ;[w.value, t.value] = [t.value, w.value]
      w.dispatchEvent(new Event('input'))
    })
  }

  document.getElementById('scanSave').onclick = async () => {
    const pairs = selectedScanPairs()
    if (!pairs.length) return
    if (!currentListId) {
      alert('Bitte wähle oder erstelle eine Liste')
      return
    }
    try {
      const added = await apiPost(`/api/vocab/lists/${currentListId}/words/bulk`, pairs)
      await loadCurrentList()
      rows.innerHTML = ''
      result.style.display = 'none'
      fileIn.value = ''
      fileIn.onchange()
      status.textContent = `✓ ${added.length} Vokabeln zur Liste „${currentList ? currentList.name : ''}“ hinzugefügt. Du kannst sie jetzt lernen.`
    } catch (e) {
      alert('Fehler beim Hinzufügen der Vokabeln')
    }
  }
}

// List header: owner, published state, owner controls
function renderListHeader() {
  const title = document.getElementById('listTitle')
  const meta = document.getElementById('listMeta')
  const ownerControls = document.getElementById('listOwnerControls')
  const publishToggle = document.getElementById('publishToggle')
  const deleteListBtn = document.getElementById('deleteListBtn')
  const deleteListHeaderBtn = document.getElementById('deleteListHeaderBtn')
  const addHint = document.getElementById('addReadOnlyHint')
  if (!title) return
  const editable = canEditCurrent()
  applyAddMode()
  if (addHint) addHint.style.display = (currentList && !editable) ? 'block' : 'none'
  if (!currentList) {
    title.textContent = 'Vokabeln'
    meta.textContent = ''
    ownerControls.style.display = 'none'
    deleteListBtn.style.display = 'none'
    if (deleteListHeaderBtn) deleteListHeaderBtn.style.display = 'none'
    return
  }
  title.textContent = currentList.name
  const owner = isOwnList(currentList) ? 'dir' : currentList.ownerEmail
  meta.textContent = `Erstellt von ${owner} · ${listScopeLabel(currentList)} · ${currentList.published ? 'veröffentlicht' : 'privat'}` +
    (editable ? '' : ' · nur lesen')
  ownerControls.style.display = editable ? 'block' : 'none'
  publishToggle.checked = !!currentList.published
  if (editable) {
    fillScopeSelect(document.getElementById('listClassSelect'), schoolClasses, currentList.schoolClass, 'Alle Klassen')
    fillScopeSelect(document.getElementById('listSubjectSelect'), subjects, currentList.subject, 'Alle Fächer')
  }
  deleteListBtn.style.display = editable ? 'inline-block' : 'none'
  if (deleteListHeaderBtn) deleteListHeaderBtn.style.display = editable ? 'flex' : 'none'
}

// Notes ("Anmerkungen")
function renderComment(c, { showList = false, onChange } = {}) {
  const li = document.createElement('li')
  if (c.done) li.classList.add('done')
  const meta = document.createElement('div')
  meta.className = 'comment-meta'
  const author = c.authorEmail === window.usermail ? 'Du' : c.authorEmail
  meta.textContent = (showList ? `${c.listName} · ` : '') + `${author} · ${formatDateTime(c.createdAt)}` +
    (c.done ? ' · erledigt' : '')
  const text = document.createElement('div')
  text.className = 'comment-text'
  text.textContent = c.text
  li.appendChild(meta)
  li.appendChild(text)

  const isAuthor = c.authorEmail === window.usermail
  const canManage = window.isPowerUser || (currentList && currentList.id === c.listId && isOwnList(currentList)) || showList
  const actions = document.createElement('div')
  actions.className = 'comment-actions'
  const addAction = (label, handler, cls) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    if (cls) b.className = cls
    b.onclick = async () => {
      try {
        await handler()
        if (onChange) await onChange()
      } catch (e) {
        alert('Aktion fehlgeschlagen')
      }
    }
    actions.appendChild(b)
  }
  if (showList) {
    addAction('Liste öffnen', async () => {
      listSelector.value = c.listId
      await loadCurrentList()
    })
  }
  if (canManage) {
    addAction(c.done ? 'Wieder öffnen' : 'Erledigt', () => apiPut(`/api/vocab/comments/${c.id}`, { done: !c.done }))
  }
  if (isAuthor || canManage) {
    addAction('Bearbeiten', async () => {
      const t = prompt('Anmerkung bearbeiten:', c.text)
      if (t === null || !t.trim()) return
      await apiPut(`/api/vocab/comments/${c.id}`, { text: t })
    })
    addAction('Löschen', async () => {
      if (!confirm('Anmerkung wirklich löschen?')) return
      await apiDelete(`/api/vocab/comments/${c.id}`)
    }, 'danger')
  }
  if (actions.children.length > 0) li.appendChild(actions)
  return li
}

async function loadComments() {
  const card = document.getElementById('commentsCard')
  const listUl = document.getElementById('comments')
  const form = document.getElementById('commentForm')
  const hint = document.getElementById('commentsHint')
  renderListHeader()
  if (!card) return
  if (!currentList) {
    card.style.display = 'none'
    return
  }
  const seesAll = window.isPowerUser || isOwnList(currentList)
  // Visitors without own notes see nothing here
  if (!seesAll && !canSendComments()) {
    card.style.display = 'none'
    return
  }
  card.style.display = 'block'
  form.style.display = canSendComments() ? 'block' : 'none'
  hint.textContent = seesAll
    ? 'Anmerkungen anderer Benutzer zu dieser Liste.'
    : 'Du kannst diese Liste nicht verändern, aber eine Anmerkung senden. Sie ist nur für den Ersteller und die Admins sichtbar.'
  try {
    const comments = await apiGet(`/api/vocab/lists/${currentList.id}/comments`)
    listUl.innerHTML = ''
    if (comments.length === 0) {
      listUl.innerHTML = '<li class="hint-text">Noch keine Anmerkungen</li>'
    }
    comments.forEach(c => listUl.appendChild(renderComment(c, {
      onChange: async () => { await loadComments(); await loadInbox() }
    })))
  } catch (e) {
    console.error('Failed to load comments', e)
  }
}

// Open notes on lists the user is responsible for (own lists; all lists for admins)
async function loadInbox() {
  const card = document.getElementById('inboxCard')
  const ul = document.getElementById('inbox')
  if (!card || !canSendComments()) return
  try {
    const comments = await apiGet('/api/vocab/comments')
    const open = comments.filter(c => !c.done && c.authorEmail !== window.usermail &&
      (window.isPowerUser || c.listOwnerEmail === window.usermail))
    card.style.display = open.length > 0 ? 'block' : 'none'
    ul.innerHTML = ''
    open.forEach(c => ul.appendChild(renderComment(c, {
      showList: true,
      onChange: async () => { await loadInbox(); await loadComments() }
    })))
  } catch (e) {
    console.error('Failed to load notes', e)
  }
}

function renderList() {
  listEl.innerHTML = ''
  if (words.length === 0) {
    listEl.innerHTML = canEditCurrent()
      ? '<li style="color:#94a3b8;padding:24px;text-align:center">Keine Vokabeln vorhanden<br><small>Füge neue Vokabeln hinzu</small></li>'
      : '<li style="color:#94a3b8;padding:24px;text-align:center">Keine Vokabeln vorhanden</li>'
    return
  }
  words.forEach((w) => {
    const li = document.createElement('li')
    const span = document.createElement('span')
    span.textContent = `${escapeHtml(w.word)} — ${escapeHtml(w.translation)}`
    li.appendChild(span)

    // show alternatives with remove buttons (only for PowerUsers)
    if (w.alternatives && (Array.isArray(w.alternatives) ? w.alternatives.length : (w.alternatives + '').trim().length)) {
      const altWrap = document.createElement('div')
      altWrap.className = 'alternatives'
      const altList = Array.isArray(w.alternatives) ? w.alternatives.map(a => a.text || a) : (w.alternatives + '').split(',')
      altList.forEach((a) => {
        const badge = document.createElement('span')
        badge.className = 'alt-badge'
        badge.textContent = a.trim()

        // Only show remove button for users who may edit the list
        if (canEditCurrent()) {
          const remove = document.createElement('button')
          remove.className = 'alt-remove'
          remove.textContent = 'x'
          remove.title = 'Alternative entfernen'
          remove.onclick = async () => {
            try {
              const newList = altList.filter(item => item.trim() !== a.trim())
              await apiPut(`/api/vocab/words/${w.id}`, { alternatives: newList.join(', ') })
              await loadCurrentList()
            } catch (e) {
              alert('Fehler beim Entfernen')
            }
          }
          badge.appendChild(remove)
        }
        altWrap.appendChild(badge)
      })
      li.appendChild(altWrap)
    }

    // Only show delete button for users who may edit the list
    if (canEditCurrent()) {
      const del = document.createElement('button')
      del.textContent = 'Löschen'
      del.onclick = async () => {
        if (!confirm('Vokabel wirklich löschen?')) return
        try {
          await apiDelete(`/api/vocab/words/${w.id}`)
          await loadCurrentList()
        } catch (e) {
          alert('Fehler beim Löschen')
        }
      }
      li.appendChild(del)
    }

    listEl.appendChild(li)
  })
}

function escapeHtml(s) {
  return (s + '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function updateStatsSummary() {
  if (!statsSummary) return
  const total = words.length
  const done = words.filter(w => w.attempts > 0).length
  const mastery = document.getElementById('mastery')
  if (total === 0) {
    statsSummary.textContent = 'Noch keine Vokabeln vorhanden'
    if (mastery) mastery.style.display = 'none'
  } else {
    statsSummary.textContent = `${total} Vokabeln · ${done} geübt`
    if (mastery) {
      const sure = words.filter(isMastered).length
      const percent = Math.round(sure / total * 100)
      mastery.style.display = 'block'
      document.getElementById('masteryFill').style.width = percent + '%'
      document.getElementById('masteryText').textContent = `💎 ${sure} von ${total} sicher`
      document.getElementById('masteryPercent').textContent = `${percent} %`
    }
  }
}

function renderStats() {
  const total = practiceTotal
  const remaining = practiceQueue.length
  if (stats) {
    stats.textContent = `${remaining} übrig · ${total - remaining} von ${total} geschafft`
  }
}

function updateProgress() {
  if (!progressBar) return
  const total = practiceTotal
  const remaining = practiceQueue.length
  const progress = total > 0 ? ((total - remaining) / total) * 100 : 0
  progressBar.style.width = progress + '%'
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Start a practice round with the given words (all words or only the wrong ones)
function startRound(roundWords) {
  practiceQueue = shuffle(roundWords.slice())
  practiceTotal = practiceQueue.length
  wrongWords = []
  streak = 0
  roundScore = 0
  renderMotivation()
  practiceResult.style.display = 'none'
  retryWrongBtn.style.display = 'none'
  answerIn.style.display = 'block'
  nextBtn.textContent = 'Weiter'
  nextBtn.onclick = () => nextCard()
  nextCard()
}

function markWrong(word) {
  if (!wrongWords.includes(word)) wrongWords.push(word)
}

function unmarkWrong(word) {
  wrongWords = wrongWords.filter(w => w !== word)
}

// End of a round: show the words that were answered wrong and offer to learn them again
function showRoundResult() {
  current = null
  answerIn.style.display = 'none'
  checkBtn.style.display = 'none'
  updateProgress()
  wrongList.innerHTML = ''
  const stars = starsFor(practiceTotal - wrongWords.length, practiceTotal)
  resultStars.innerHTML = [0, 1, 2].map(i => `<span class="${i < stars ? '' : 'star-off'}">⭐</span>`).join('')
  if (stars >= 2) launchConfetti(stars === 3 ? 120 : 60)
  restartAnimation(cardWord, 'pop')
  if (wrongWords.length === 0) {
    cardWord.textContent = '🎉 Fertig!'
    resultSummary.textContent = practiceTotal === 1 ? 'Alles richtig – super!' : `Alle ${practiceTotal} Vokabeln richtig – super!`
    retryWrongBtn.style.display = 'none'
  } else {
    cardWord.textContent = stars >= 2 ? '🏁 Starke Runde!' : '🏁 Runde geschafft'
    const right = practiceTotal - wrongWords.length
    resultSummary.textContent = `${right} von ${practiceTotal} richtig. Diese ${wrongWords.length === 1 ? 'Vokabel war' : wrongWords.length + ' Vokabeln waren'} falsch:`
    wrongWords.forEach(w => {
      const li = document.createElement('li')
      const asked = document.createElement('span')
      asked.className = 'wrong-word'
      asked.textContent = practiceReverse ? w.translation : w.word
      const answer = document.createElement('span')
      answer.className = 'wrong-translation'
      answer.textContent = practiceReverse ? w.word : w.translation
      li.append(asked, answer)
      wrongList.appendChild(li)
    })
    const toRetry = wrongWords.slice()
    retryWrongBtn.textContent = `Falsche nochmal lernen (${toRetry.length})`
    retryWrongBtn.style.display = 'block'
    retryWrongBtn.onclick = () => startRound(toRetry)
  }
  if (stats) stats.textContent = ''
  practiceResult.style.display = 'block'
  nextBtn.textContent = 'Alle nochmal üben'
  nextBtn.style.display = 'block'
  nextBtn.onclick = () => startRound(words)
}

// Every VokabelGame.GAME_EVERY answered words: offer the game break (can be skipped), then go on
function maybeOfferGame(then) {
  const game = window.VokabelGame
  if (!game || learnedSinceGame < game.GAME_EVERY) return false
  const focusWords = recentWords.slice()
  learnedSinceGame = 0
  recentWords = []
  answerIn.blur()
  game.offer({ focusWords, allWords: words, reverse: practiceReverse, onDone: then })
  return true
}

function nextCard() {
  if (maybeOfferGame(() => nextCard())) return
  feedback.textContent = ''
  feedback.className = 'feedback'
  answerIn.value = ''
  practiceCard.classList.remove('glow-correct', 'glow-wrong', 'shake')
  checkBtn.style.display = 'block'
  nextBtn.style.display = 'none'
  markCorrect.style.display = 'none'
  
  if (practiceQueue.length === 0) {
    showRoundResult()
    return
  }
  
  current = practiceQueue.shift()
  cardWord.textContent = practiceReverse ? current.translation : current.word
  restartAnimation(cardWord, 'pop')
  answerIn.placeholder = practiceReverse ? 'Wort eingeben...' : 'Übersetzung eingeben...'
  renderStats()
  updateProgress()
  setTimeout(() => answerIn.focus(), 100)
}

// Navigation
function switchPanel(panelName) {
  document.querySelectorAll('.content-panel').forEach(p => {
    p.classList.toggle('active', p.dataset.panel === panelName)
  })
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === panelName)
  })
}

// Init
document.addEventListener('DOMContentLoaded', () => {
  listSelector = document.getElementById('listSelector')
  newListBtn = document.getElementById('newListBtn')
  listEl = document.getElementById('list')
  addForm = document.getElementById('addForm')
  wordIn = document.getElementById('word')
  transIn = document.getElementById('translation')
  startBtn = document.getElementById('startPractice')
  reverseToggle = document.getElementById('reverseToggle')
  practiceCard = document.getElementById('practiceCard')
  practiceSetup = document.getElementById('practiceSetup')
  cardWord = document.getElementById('cardWord')
  answerIn = document.getElementById('answer')
  checkBtn = document.getElementById('check')
  nextBtn = document.getElementById('next')
  markCorrect = document.getElementById('markCorrect')
  feedback = document.getElementById('feedback')
  stats = document.getElementById('stats')
  statsSummary = document.getElementById('statsSummary')
  progressBar = document.getElementById('progressBar')
  practiceResult = document.getElementById('practiceResult')
  resultSummary = document.getElementById('resultSummary')
  wrongList = document.getElementById('wrongList')
  retryWrongBtn = document.getElementById('retryWrong')
  streakBadge = document.getElementById('streakBadge')
  scoreBadge = document.getElementById('scoreBadge')
  resultStars = document.getElementById('resultStars')
  updateWelcome()

  // Navigation
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      switchPanel(btn.dataset.tab)
      if (btn.dataset.tab === 'list') renderList()
    })
  })

  listSelector.onchange = () => loadCurrentList()

  // Only set up newListBtn handler if button exists (PowerUsers only)
  if (newListBtn) {
    newListBtn.onclick = async () => {
      const name = prompt('Name der neuen Liste:')
      if (!name) return
      try {
        const created = await apiPost('/api/vocab/lists', { name })
        localStorage.setItem('vokabel-app:currentListId', created.id)
        await loadLists()
        if (!window.isPowerUser) {
          alert('Die Liste ist zunächst privat. Unter „Liste“ kannst du sie veröffentlichen.')
        }
      } catch (e) {
        alert('Fehler beim Erstellen der Liste')
      }
    }
  }

  // Publish / delete list (owner or admin)
  const publishToggle = document.getElementById('publishToggle')
  if (publishToggle) {
    publishToggle.onchange = async () => {
      if (!currentList) return
      try {
        await apiPut(`/api/vocab/lists/${currentList.id}`, { published: publishToggle.checked })
        await loadLists()
      } catch (e) {
        alert('Fehler beim Speichern')
        publishToggle.checked = !publishToggle.checked
      }
    }
  }
  // Class / subject of the current list (owner or admin)
  ;[['listClassSelect', 'schoolClass'], ['listSubjectSelect', 'subject']].forEach(([id, field]) => {
    const select = document.getElementById(id)
    if (!select) return
    select.onchange = async () => {
      if (!currentList) return
      const value = select.value
      // Non-admins only see lists of the class/subject they signed in with
      if (!window.isPowerUser && value && value !== mySelection[field] &&
          !confirm(`Die Liste gehört dann zu „${value}“ und erscheint nur noch, wenn du dich damit anmeldest. Trotzdem ändern?`)) {
        renderListHeader()
        return
      }
      try {
        await apiPut(`/api/vocab/lists/${currentList.id}`, { [field]: value })
        await loadLists()
      } catch (e) {
        alert('Fehler beim Speichern')
        renderListHeader()
      }
    }
  })

  const deleteCurrentList = async () => {
    if (!currentList || !canEditCurrent()) return
    const n = words.length
    const what = n === 1 ? '1 Vokabel' : `${n} Vokabeln`
    if (!confirm(`Liste „${currentList.name}“ mit ${what} wirklich löschen?\n\nDas kann nicht rückgängig gemacht werden.`)) return
    try {
      await apiDelete(`/api/vocab/lists/${currentList.id}`)
      localStorage.removeItem('vokabel-app:currentListId')
      await loadLists()
    } catch (e) {
      alert('Fehler beim Löschen der Liste')
    }
  }
  ;['deleteListBtn', 'deleteListHeaderBtn'].forEach(id => {
    const btn = document.getElementById(id)
    if (btn) btn.onclick = deleteCurrentList
  })

  // Send a note about the current list
  const commentForm = document.getElementById('commentForm')
  if (commentForm) {
    commentForm.onsubmit = async (e) => {
      e.preventDefault()
      const textEl = document.getElementById('commentText')
      const text = textEl.value.trim()
      if (!text || !currentList) return
      try {
        await apiPost(`/api/vocab/lists/${currentList.id}/comments`, { text })
        textEl.value = ''
        await loadComments()
      } catch (e) {
        alert('Fehler beim Senden der Anmerkung')
      }
    }
  }

  // Only set up addForm handler if form exists (PowerUsers and Mitnutzer only)
  if (addForm) {
    addForm.onsubmit = async (e) => {
    e.preventDefault()
    const w = wordIn.value.trim()
    const t = transIn.value.trim()
    if (!w || !t) return
    if (!currentListId) {
      alert('Bitte wähle oder erstelle eine Liste')
      return
    }
    try {
      await apiPost(`/api/vocab/lists/${currentListId}/words`, { word: w, translation: t })
      await loadCurrentList()
      wordIn.value = ''
      transIn.value = ''
      wordIn.focus()
      // Show success feedback
      const btn = addForm.querySelector('button')
      const originalText = btn.textContent
      btn.textContent = '✓ Hinzugefügt'
      setTimeout(() => btn.textContent = originalText, 1500)
    } catch (e) {
      alert('Fehler beim Hinzufügen der Vokabel')
    }
  }
  }

  setupScan()

  startBtn.onclick = () => {
    if (words.length === 0) {
      alert('Keine Vokabeln vorhanden.')
      return
    }
    practiceReverse = reverseToggle.checked
    practiceSetup.style.display = 'none'
    practiceCard.style.display = 'block'
    startRound(words)
  }

  checkBtn.onclick = async () => {
    if (!current) return
    const ans = answerIn.value.trim().toLowerCase()
    const correct = (practiceReverse ? current.word : current.translation).trim().toLowerCase()
    // normalize alternatives whether they're an array of objects or a comma-separated string
    const alternativesList = Array.isArray(current.alternatives)
      ? current.alternatives.map(a => (a && a.text ? a.text : (typeof a === 'string' ? a : '')).trim().toLowerCase()).filter(Boolean)
      : (current.alternatives || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    current.attempts = (current.attempts || 0) + 1
    learnedSinceGame++
    if (!recentWords.includes(current)) recentWords.push(current)
    
    checkBtn.style.display = 'none'
    nextBtn.style.display = 'block'
    
    const matchedDirect = ans === correct
    const matchedAlt = alternativesList.includes(ans)
    if (matchedDirect || matchedAlt) {
      countCorrect()
      const main = STREAK_PRAISE[streak] || randomOf(PRAISE)
      if (matchedAlt && !matchedDirect) {
        setFeedback('correct', main, `Alternative erkannt – richtig: ${practiceReverse ? current.word : current.translation}`)
      } else {
        setFeedback('correct', main)
      }
      current.correct = (current.correct || 0) + 1
    } else {
      streak = 0
      renderMotivation()
      setFeedback('incorrect', randomOf(ENCOURAGE), `Richtig ist: ${practiceReverse ? current.word : current.translation}`)
      restartAnimation(practiceCard, 'shake')
      markCorrect.style.display = 'inline-block'
      markWrong(current)
    }
    try {
      if (canEditCurrent()) {
        await apiPut(`/api/vocab/words/${current.id}`, { correct: current.correct, attempts: current.attempts })
      }
    } catch (e) {
      console.error('Failed to update word stats', e)
    }
    renderStats()
  }

  // Mark as correct button handler
  markCorrect.onclick = async () => {
    if (!current) return
    const given = answerIn.value.trim()
    // build list of strings from either array of alternative objects or CSV
    let list = []
    if (Array.isArray(current.alternatives)) {
      list = current.alternatives.map(a => (a && a.text) ? a.text : (typeof a === 'string' ? a : '')).filter(Boolean)
    } else {
      list = (current.alternatives || '').split(',').map(s => s.trim()).filter(Boolean)
    }
    if (given) {
      if (!list.map(s => s.toLowerCase()).includes(given.toLowerCase())) {
        list.push(given)
      }
    }
    const altStr = list.join(', ')
    // represent alternatives in-memory as array of {text:...} for later checks
    current.alternatives = list.map(t => ({ text: t }))
    current.correct = (current.correct || 0) + 1
    unmarkWrong(current)
    countCorrect()
    setFeedback('correct', 'Alles klar – zählt als richtig! 👍', 'Deine Antwort wird künftig auch akzeptiert.')
    markCorrect.style.display = 'none'
    try {
      if (canEditCurrent()) {
        await apiPut(`/api/vocab/words/${current.id}`, { correct: current.correct, attempts: current.attempts, alternatives: altStr })
      }
    } catch (e) {
      console.error('Failed to update word stats', e)
    }
    renderStats()
  }

  // Enter key to check/next
  answerIn.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      if (checkBtn.style.display !== 'none') {
        checkBtn.click()
      } else {
        nextBtn.click()
      }
    }
  })

  loadClassChoices().then(loadLists)
})
