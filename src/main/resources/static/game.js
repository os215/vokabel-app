// Game break "Ballon-Jagd" (ticket #48): after every GAME_EVERY answered words the learner may play a short
// game (or skip it). A word is shown, balloons with possible translations rise up, and the learner taps the
// right one before they fly away. Pure fun – it does not change any word statistics.
(function (root) {
  const GAME_EVERY = 15
  const GAME_ROUNDS = 8
  const GAME_OPTIONS = 4
  const ROUND_MS = 7000
  const BALLOON_COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ec4899']

  function shuffled(list) {
    const a = list.slice()
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }

  const norm = s => (s || '').trim().toLowerCase()

  // Build the game rounds: questions come from the words just learned (focus), wrong options from the whole list.
  // Each round: { question, answer, options[] } with distinct options (case-insensitive) and the answer among them.
  function buildGameRounds(focusWords, allWords, reverse, rounds = GAME_ROUNDS, optionCount = GAME_OPTIONS) {
    const ask = w => (reverse ? w.translation : w.word)
    const answerOf = w => (reverse ? w.word : w.translation)
    const usable = list => (list || []).filter(w => w && norm(ask(w)) && norm(answerOf(w)))
    const pool = usable(allWords).concat(usable(focusWords))
    const answers = []
    pool.forEach(w => {
      const a = answerOf(w).trim()
      if (!answers.some(x => norm(x) === norm(a))) answers.push(a)
    })
    if (answers.length < 2) return []
    let questions = shuffled(usable(focusWords))
    if (questions.length === 0) questions = shuffled(usable(allWords))
    // Few focus words: repeat them (reshuffled) to fill the rounds
    const picked = []
    while (picked.length < rounds) {
      if (picked.length > 0 && picked.length % questions.length === 0) questions = shuffled(questions)
      picked.push(questions[picked.length % questions.length])
    }
    return picked.map(w => {
      const answer = answerOf(w).trim()
      const wrong = shuffled(answers.filter(a => norm(a) !== norm(answer))).slice(0, optionCount - 1)
      return { question: ask(w).trim(), answer, options: shuffled([answer].concat(wrong)) }
    })
  }

  // Points for a correct tap: 10 base + up to 10 bonus for speed
  function pointsFor(elapsedMs, roundMs = ROUND_MS) {
    const left = Math.max(0, Math.min(1, 1 - elapsedMs / roundMs))
    return 10 + Math.round(left * 10)
  }

  // ---- Browser UI ----
  function el(tag, cls, text) {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text !== undefined) e.textContent = text
    return e
  }

  // Ask whether the learner wants to play. onDone() is called once the game is skipped or finished.
  function offer({ focusWords, allWords, reverse, onDone }) {
    const rounds = buildGameRounds(focusWords, allWords, reverse)
    if (rounds.length === 0) { onDone(); return }
    const overlay = el('div', 'game-overlay')
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    const box = el('div', 'game-box game-offer')
    box.append(
      el('div', 'game-emoji', '🎈'),
      el('h2', null, 'Spielpause!'),
      el('p', 'game-text', `Du hast ${GAME_EVERY} Vokabeln gelernt – Zeit für eine kleine Belohnung.`),
      el('p', 'game-hint', 'Ballon-Jagd: Tippe den Ballon mit der richtigen Übersetzung an, bevor er davonfliegt. Je schneller, desto mehr Punkte!')
    )
    const play = el('button', 'btn-primary btn-large', '🎮 Spielen')
    const skip = el('button', 'btn-secondary game-skip', 'Überspringen ⏭')
    const actions = el('div', 'game-actions')
    actions.append(play, skip)
    box.appendChild(actions)
    overlay.appendChild(box)
    document.body.appendChild(overlay)
    const close = () => { overlay.remove(); onDone() }
    skip.onclick = close
    play.onclick = () => { overlay.remove(); run(rounds, onDone) }
    setTimeout(() => play.focus(), 50)
  }

  function run(rounds, onDone) {
    let index = 0
    let score = 0
    let hits = 0
    let timer = null
    let roundStart = 0
    let locked = false

    const overlay = el('div', 'game-overlay game-playing')
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    const top = el('div', 'game-top')
    const roundInfo = el('span', 'game-pill')
    const scoreInfo = el('span', 'game-pill')
    const skip = el('button', 'game-quit', 'Überspringen ⏭')
    top.append(roundInfo, scoreInfo, skip)
    const question = el('div', 'game-question')
    const message = el('div', 'game-message')
    const sky = el('div', 'game-sky')
    overlay.append(top, question, message, sky)
    document.body.appendChild(overlay)

    const finish = () => {
      clearTimeout(timer)
      overlay.remove()
      onDone()
    }
    skip.onclick = finish

    const updateTop = () => {
      roundInfo.textContent = `🎈 ${Math.min(index + 1, rounds.length)} / ${rounds.length}`
      scoreInfo.textContent = `⭐ ${score}`
    }

    const reveal = (text, cls) => {
      locked = true
      clearTimeout(timer)
      message.textContent = text
      message.className = 'game-message ' + cls
      sky.querySelectorAll('.balloon').forEach(b => {
        if (b.dataset.correct === '1') b.classList.add('balloon-correct')
        else if (!b.classList.contains('balloon-popped')) b.classList.add('balloon-fade')
      })
      setTimeout(() => { index++; showRound() }, cls === 'hit' ? 900 : 1600)
    }

    const showRound = () => {
      if (index >= rounds.length) { showResult(); return }
      locked = false
      const round = rounds[index]
      updateTop()
      question.textContent = round.question
      message.textContent = 'Welcher Ballon passt?'
      message.className = 'game-message'
      sky.innerHTML = ''
      round.options.forEach((opt, i) => {
        const b = el('button', 'balloon')
        b.type = 'button'
        b.style.setProperty('--balloon', BALLOON_COLORS[(index + i) % BALLOON_COLORS.length])
        b.style.setProperty('--delay', (Math.random() * 0.6).toFixed(2) + 's')
        b.style.setProperty('--sway', (Math.random() * 30 - 15).toFixed(0) + 'px')
        b.style.setProperty('--rise', ROUND_MS + 'ms')
        b.dataset.correct = opt === round.answer ? '1' : '0'
        b.append(el('span', 'balloon-text', opt))
        b.onclick = () => {
          if (locked) return
          if (b.dataset.correct === '1') {
            const pts = pointsFor(Date.now() - roundStart)
            score += pts
            hits++
            b.classList.add('balloon-popped')
            updateTop()
            reveal(`Peng! +${pts} 🎉`, 'hit')
          } else {
            b.classList.add('balloon-popped', 'balloon-wrong')
            reveal(`Leider nein – richtig ist: ${round.answer}`, 'miss')
          }
        }
        sky.appendChild(b)
      })
      roundStart = Date.now()
      timer = setTimeout(() => {
        if (!locked) reveal(`Davongeflogen! Richtig ist: ${round.answer}`, 'miss')
      }, ROUND_MS)
    }

    const showResult = () => {
      const best = Number(localStorage.getItem('gameBest')) || 0
      const record = score > best
      if (record) localStorage.setItem('gameBest', String(score))
      overlay.classList.remove('game-playing')
      overlay.innerHTML = ''
      const box = el('div', 'game-box')
      box.append(
        el('div', 'game-emoji', hits === rounds.length ? '🏆' : hits >= rounds.length / 2 ? '🎉' : '🎈'),
        el('h2', null, record ? 'Neuer Rekord!' : 'Spiel vorbei!'),
        el('p', 'game-text', `${hits} von ${rounds.length} Ballons getroffen · ⭐ ${score} Punkte`),
        el('p', 'game-hint', record ? 'So viele Punkte hattest du noch nie!' : `Dein Rekord: ⭐ ${best}`)
      )
      const cont = el('button', 'btn-primary btn-large', 'Weiter lernen 🚀')
      cont.onclick = () => { overlay.remove(); onDone() }
      const actions = el('div', 'game-actions')
      actions.appendChild(cont)
      box.appendChild(actions)
      overlay.appendChild(box)
      if (record && typeof root.launchConfetti === 'function') root.launchConfetti(100)
      setTimeout(() => cont.focus(), 50)
    }

    showRound()
  }

  const api = { GAME_EVERY, GAME_ROUNDS, buildGameRounds, pointsFor, offer }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.VokabelGame = api
})(typeof window !== 'undefined' ? window : globalThis)
