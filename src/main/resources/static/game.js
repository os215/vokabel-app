// Game breaks (ticket #48): after every GAME_EVERY answered words the learner may play a short game (or skip it).
// The games take turns (rotation stored in localStorage['gameNext']):
//   🏹 Ballon-Jagd     – shoot the balloon with the right translation with bow and arrow (birds in the background)
//   🃏 Memory          – find the pairs word ↔ translation
//   🔤 Buchstabensalat – put the shuffled letters of the translation in the right order
//   ⚡ Blitz-Runde     – 30 seconds: does the translation fit? Stimmt / Falsch
// Pure fun – the games never change any word statistics.
(function (root) {
  const GAME_EVERY = 15
  const GAME_ROUNDS = 8
  const GAME_OPTIONS = 4
  const ROUND_MS = 7000
  const MEMORY_PAIRS = 6
  const SCRAMBLE_ROUNDS = 5
  const SCRAMBLE_MAX_LETTERS = 14
  const BLITZ_MS = 30000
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

  // Words as { question, answer } (direction depends on reverse), empty ones dropped
  function pairsOf(list, reverse) {
    return (list || [])
      .filter(w => w)
      .map(w => ({ question: ((reverse ? w.translation : w.word) || '').trim(), answer: ((reverse ? w.word : w.translation) || '').trim() }))
      .filter(p => p.question && p.answer)
  }

  // Distinct answers (case-insensitive) of all words
  function distinctAnswers(pairs) {
    const answers = []
    pairs.forEach(p => { if (!answers.some(a => norm(a) === norm(p.answer))) answers.push(p.answer) })
    return answers
  }

  // Focus words first (shuffled), then the rest of the list (shuffled), each question only once
  function focusFirst(focusWords, allWords, reverse) {
    const seen = new Set()
    const out = []
    shuffled(pairsOf(focusWords, reverse)).concat(shuffled(pairsOf(allWords, reverse))).forEach(p => {
      const key = norm(p.question)
      if (!seen.has(key)) { seen.add(key); out.push(p) }
    })
    return out
  }

  // n questions from the focus words (all words if there are none); few words are repeated, reshuffled
  function pickQuestions(focusWords, allWords, reverse, n) {
    let questions = shuffled(pairsOf(focusWords, reverse))
    if (questions.length === 0) questions = shuffled(pairsOf(allWords, reverse))
    const picked = []
    while (questions.length > 0 && picked.length < n) {
      if (picked.length > 0 && picked.length % questions.length === 0) questions = shuffled(questions)
      picked.push(questions[picked.length % questions.length])
    }
    return picked
  }

  // 🏹 Ballon-Jagd: rounds { question, answer, options[] } – distinct options with the answer among them
  function buildGameRounds(focusWords, allWords, reverse, rounds = GAME_ROUNDS, optionCount = GAME_OPTIONS) {
    const answers = distinctAnswers(pairsOf(allWords, reverse).concat(pairsOf(focusWords, reverse)))
    if (answers.length < 2) return []
    return pickQuestions(focusWords, allWords, reverse, rounds).map(p => {
      const wrong = shuffled(answers.filter(a => norm(a) !== norm(p.answer))).slice(0, optionCount - 1)
      return { question: p.question, answer: p.answer, options: shuffled([p.answer].concat(wrong)) }
    })
  }

  // Points for a correct shot: 10 base + up to 10 bonus for speed
  function pointsFor(elapsedMs, roundMs = ROUND_MS) {
    const left = Math.max(0, Math.min(1, 1 - elapsedMs / roundMs))
    return 10 + Math.round(left * 10)
  }

  // 🃏 Memory: up to n pairs { id, question, answer }; all card texts distinct so every card has exactly one partner
  function buildMemoryPairs(focusWords, allWords, reverse, n = MEMORY_PAIRS) {
    const texts = new Set()
    const pairs = []
    focusFirst(focusWords, allWords, reverse).forEach(p => {
      if (pairs.length >= n) return
      const q = norm(p.question), a = norm(p.answer)
      if (q === a || texts.has(q) || texts.has(a)) return
      texts.add(q); texts.add(a)
      pairs.push({ id: pairs.length, question: p.question, answer: p.answer })
    })
    return pairs.length >= 3 ? pairs : []
  }

  // Letters (without spaces) in random order – different from the right order whenever possible
  function scrambleLetters(answer) {
    const letters = Array.from(answer).filter(ch => ch.trim())
    const original = letters.join('')
    let mixed = letters
    for (let i = 0; i < 12; i++) {
      mixed = shuffled(letters)
      if (mixed.join('') !== original) break
    }
    return mixed
  }

  // 🔤 Buchstabensalat: up to n rounds { question, answer, letters[] } with short answers (2–14 letters)
  function buildScrambleRounds(focusWords, allWords, reverse, n = SCRAMBLE_ROUNDS) {
    const fits = p => {
      const count = Array.from(p.answer).filter(ch => ch.trim()).length
      return count >= 2 && count <= SCRAMBLE_MAX_LETTERS
    }
    const rounds = focusFirst(focusWords, allWords, reverse).filter(fits).slice(0, n)
      .map(p => ({ question: p.question, answer: p.answer, letters: scrambleLetters(p.answer) }))
    return rounds.length >= 2 ? rounds : []
  }

  // ⚡ Blitz-Runde: n cards { question, shown, answer, isTrue }; about half of them show a wrong translation
  function buildBlitzRounds(focusWords, allWords, reverse, n = 60) {
    const answers = distinctAnswers(pairsOf(allWords, reverse).concat(pairsOf(focusWords, reverse)))
    if (answers.length < 2) return []
    return pickQuestions(focusWords, allWords, reverse, n).map(p => {
      const isTrue = Math.random() < 0.5
      const shown = isTrue ? p.answer : shuffled(answers.filter(a => norm(a) !== norm(p.answer)))[0]
      return { question: p.question, shown, answer: p.answer, isTrue }
    })
  }

  // ---- Browser UI ----
  function el(tag, cls, text) {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text !== undefined) e.textContent = text
    return e
  }

  const BIRD_SVG = '<svg viewBox="0 0 40 20" aria-hidden="true"><path d="M2 9 Q11 0 20 11 Q29 0 38 9 Q29 5 20 15 Q11 5 2 9Z"/></svg>'
  const BOW_SVG = '<svg viewBox="0 0 120 90" aria-hidden="true">' +
    '<path class="bow-limb" d="M8 64 Q60 -12 112 64"/>' +
    '<polyline class="bow-string" points="8,64 60,76 112,64"/>' +
    '<g class="bow-arrow"><line x1="60" y1="80" x2="60" y2="10"/><path d="M53 16 L60 2 L67 16Z"/>' +
    '<path class="bow-feather" d="M60 80 L53 88 M60 80 L67 88 M60 72 L53 80 M60 72 L67 80"/></g>' +
    '</svg>'

  // Birds flying in the background (purely decorative)
  function makeBirds(count = 7) {
    const layer = el('div', 'game-birds')
    layer.setAttribute('aria-hidden', 'true')
    for (let i = 0; i < count; i++) {
      const bird = el('div', 'bird')
      const dur = 10 + Math.random() * 10
      bird.style.setProperty('--y', (4 + Math.random() * 50).toFixed(0) + '%')
      bird.style.setProperty('--size', (22 + Math.random() * 26).toFixed(0) + 'px')
      bird.style.setProperty('--dur', dur.toFixed(1) + 's')
      bird.style.setProperty('--delay', (-Math.random() * dur).toFixed(1) + 's')
      bird.style.setProperty('--flap', (0.25 + Math.random() * 0.25).toFixed(2) + 's')
      bird.innerHTML = BIRD_SVG
      layer.appendChild(bird)
    }
    return layer
  }

  // Shared frame of a running game: top bar (info, score, skip), question, message and a stage for the game.
  // Timers registered via ctx.after/ctx.every are cleared when the game ends or is skipped.
  function openGame(game, onDone) {
    const timers = []
    let closed = false
    const overlay = el('div', 'game-overlay game-playing game-' + game.id)
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    const top = el('div', 'game-top')
    const info = el('span', 'game-pill')
    const scorePill = el('span', 'game-pill', '⭐ 0')
    const skip = el('button', 'game-quit', 'Überspringen ⏭')
    top.append(info, scorePill, skip)
    const question = el('div', 'game-question')
    const message = el('div', 'game-message')
    const stage = el('div', 'game-stage')
    overlay.append(top, question, message, stage)
    document.body.appendChild(overlay)

    const stop = () => {
      closed = true
      timers.forEach(t => { clearTimeout(t); clearInterval(t) })
    }
    const close = () => { stop(); overlay.remove(); onDone() }
    skip.onclick = close

    const ctx = {
      overlay, stage, question,
      setInfo: text => { info.textContent = text },
      setScore: n => { scorePill.textContent = `⭐ ${n}` },
      say: (text, cls = '') => { message.textContent = text; message.className = 'game-message ' + cls },
      after: (ms, fn) => { timers.push(setTimeout(() => { if (!closed) fn() }, ms)) },
      every: (ms, fn) => { timers.push(setInterval(() => { if (!closed) fn() }, ms)) },
      // Result screen with the record per game
      finish: ({ score, line }) => {
        if (closed) return
        stop()
        const key = 'gameBest:' + game.id
        const best = Number(localStorage.getItem(key)) || 0
        const record = score > best
        if (record) localStorage.setItem(key, String(score))
        overlay.className = 'game-overlay'
        overlay.innerHTML = ''
        const box = el('div', 'game-box')
        box.append(
          el('div', 'game-emoji', record ? '🏆' : game.emoji),
          el('h2', null, record ? 'Neuer Rekord!' : 'Spiel vorbei!'),
          el('p', 'game-text', `${line} · ⭐ ${score} Punkte`),
          el('p', 'game-hint', record ? `So viele Punkte hattest du bei „${game.name}“ noch nie!` : `Dein Rekord bei „${game.name}“: ⭐ ${best}`)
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
    }
    return ctx
  }

  // 🏹 Ballon-Jagd with bow, arrow and birds
  function playBalloons(ctx, rounds) {
    let index = 0, score = 0, hits = 0, roundStart = 0, locked = false
    ctx.overlay.insertBefore(makeBirds(), ctx.overlay.firstChild)
    const sky = el('div', 'game-sky')
    const bow = el('div', 'game-bow')
    bow.innerHTML = BOW_SVG
    ctx.stage.append(sky, bow)

    const reveal = (text, cls) => {
      locked = true
      ctx.say(text, cls)
      sky.querySelectorAll('.balloon').forEach(b => {
        if (b.dataset.correct === '1') b.classList.add('balloon-correct')
        else if (!b.classList.contains('balloon-popped')) b.classList.add('balloon-fade')
      })
      ctx.after(cls === 'hit' ? 1000 : 1700, () => { index++; showRound() })
    }

    // Aim the bow at the balloon and let an arrow fly to it, then call hit()
    const shoot = (balloon, hit) => {
      locked = true
      balloon.classList.add('balloon-target')
      const box = ctx.overlay.getBoundingClientRect ? ctx.overlay.getBoundingClientRect() : null
      if (!box) { hit(); return }
      const bowBox = bow.getBoundingClientRect()
      const target = balloon.getBoundingClientRect()
      const sx = bowBox.left + bowBox.width / 2 - box.left
      const sy = bowBox.top + bowBox.height * 0.7 - box.top
      const dx = target.left + target.width / 2 - box.left - sx
      const dy = target.top + target.height / 2 - box.top - sy
      const angle = Math.atan2(dx, -dy) * 180 / Math.PI
      bow.style.setProperty('--aim', angle.toFixed(1) + 'deg')
      bow.classList.add('bow-empty')
      const arrow = el('div', 'flying-arrow')
      arrow.style.left = sx + 'px'
      arrow.style.top = sy + 'px'
      arrow.style.transform = `translate(-50%, -100%) rotate(${angle}deg)`
      ctx.overlay.appendChild(arrow)
      void arrow.offsetWidth
      arrow.style.transform = `translate(calc(-50% + ${dx}px), calc(-100% + ${dy}px)) rotate(${angle}deg)`
      ctx.after(280, () => { arrow.remove(); hit() })
      ctx.after(650, () => bow.classList.remove('bow-empty'))
    }

    const showRound = () => {
      if (index >= rounds.length) {
        ctx.finish({ score, line: `${hits} von ${rounds.length} Ballons getroffen` })
        return
      }
      locked = false
      const round = rounds[index]
      const roundIndex = index
      ctx.setInfo(`🎈 ${index + 1} / ${rounds.length}`)
      ctx.question.textContent = round.question
      ctx.say('Ziel auf den richtigen Ballon!')
      bow.style.setProperty('--aim', '0deg')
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
          const elapsed = Date.now() - roundStart
          shoot(b, () => {
            if (b.dataset.correct === '1') {
              const pts = pointsFor(elapsed)
              score += pts
              hits++
              b.classList.add('balloon-popped')
              ctx.setScore(score)
              reveal(`Volltreffer! +${pts} 🎯`, 'hit')
            } else {
              b.classList.add('balloon-popped', 'balloon-wrong')
              reveal(`Daneben – richtig ist: ${round.answer}`, 'miss')
            }
          })
        }
        sky.appendChild(b)
      })
      roundStart = Date.now()
      ctx.after(ROUND_MS, () => {
        if (!locked && index === roundIndex) reveal(`Davongeflogen! Richtig ist: ${round.answer}`, 'miss')
      })
    }
    showRound()
  }

  // 🃏 Memory: flip two cards, find word and translation
  function playMemory(ctx, pairs) {
    let first = null, busy = false, moves = 0, found = 0
    ctx.question.textContent = 'Finde die Paare!'
    ctx.say('Decke zwei Karten auf: Wort und Übersetzung.')
    const update = () => ctx.setInfo(`🃏 ${found} / ${pairs.length} Paare · ${moves} Züge`)
    update()
    const grid = el('div', 'memory-grid')
    const cards = shuffled(pairs.flatMap(p => [{ id: p.id, text: p.question, side: 'q' }, { id: p.id, text: p.answer, side: 'a' }]))
    cards.forEach(card => {
      const b = el('button', 'memory-card side-' + card.side)
      b.type = 'button'
      const inner = el('span', 'mc-inner')
      inner.append(el('span', 'mc-front', '?'), el('span', 'mc-back', card.text))
      b.appendChild(inner)
      b.dataset.pair = String(card.id)
      b.dataset.text = card.text
      b.onclick = () => {
        if (busy || b === first || b.classList.contains('matched')) return
        b.classList.add('flipped')
        if (!first) { first = b; return }
        moves++
        const other = first
        first = null
        if (other.dataset.pair === b.dataset.pair) {
          found++
          other.classList.add('matched')
          b.classList.add('matched')
          ctx.say(`Paar gefunden! ${other.dataset.text} = ${b.dataset.text} ✨`, 'hit')
          const score = Math.max(pairs.length * 5, pairs.length * 20 - Math.max(0, moves - pairs.length) * 5)
          update()
          ctx.setScore(found === pairs.length ? score : found * 10)
          if (found === pairs.length) ctx.after(900, () => ctx.finish({ score, line: `Alle ${pairs.length} Paare in ${moves} Zügen gefunden` }))
        } else {
          busy = true
          update()
          ctx.say('Passt nicht – merk dir die Karten! 🧠', 'miss')
          ctx.after(1000, () => {
            other.classList.remove('flipped')
            b.classList.remove('flipped')
            busy = false
          })
        }
      }
      grid.appendChild(b)
    })
    ctx.stage.appendChild(grid)
  }

  // 🔤 Buchstabensalat: tap the letters in the right order
  function playScramble(ctx, rounds) {
    let index = 0, score = 0, hits = 0
    const slotsRow = el('div', 'scramble-slots')
    const tilesRow = el('div', 'scramble-tiles')
    const giveUp = el('button', 'btn-secondary scramble-giveup', 'Weiß nicht 🤷')
    ctx.stage.append(slotsRow, tilesRow, giveUp)

    const showRound = () => {
      if (index >= rounds.length) {
        ctx.finish({ score, line: `${hits} von ${rounds.length} Wörtern richtig gelegt` })
        return
      }
      const round = rounds[index]
      let locked = false
      ctx.setInfo(`🔤 ${index + 1} / ${rounds.length}`)
      ctx.question.textContent = round.question
      ctx.say('Tippe die Buchstaben in der richtigen Reihenfolge an.')
      slotsRow.innerHTML = ''
      tilesRow.innerHTML = ''
      slotsRow.classList.remove('shake')
      const slots = []
      Array.from(round.answer).forEach(ch => {
        if (!ch.trim()) { slotsRow.appendChild(el('span', 'scramble-gap')); return }
        const slot = el('button', 'scramble-slot')
        slot.type = 'button'
        slot.tile = null
        slot.onclick = () => {
          if (locked || !slot.tile) return
          slot.tile.classList.remove('used')
          slot.tile = null
          slot.textContent = ''
        }
        slots.push(slot)
        slotsRow.appendChild(slot)
      })
      const done = (ok) => {
        locked = true
        if (ok) {
          hits++
          score += 15
          ctx.setScore(score)
          ctx.say(`Richtig: ${round.answer} 🎉`, 'hit')
          slotsRow.classList.add('solved')
        } else {
          ctx.say(`Nicht ganz – richtig ist: ${round.answer}`, 'miss')
          slots.forEach((s, i) => { s.textContent = Array.from(round.answer).filter(c => c.trim())[i] })
          slotsRow.classList.add('shake')
        }
        ctx.after(ok ? 1100 : 1900, () => { slotsRow.classList.remove('solved'); index++; showRound() })
      }
      round.letters.forEach(ch => {
        const tile = el('button', 'scramble-tile', ch)
        tile.type = 'button'
        tile.onclick = () => {
          if (locked || tile.classList.contains('used')) return
          const slot = slots.find(s => !s.tile)
          if (!slot) return
          slot.tile = tile
          slot.textContent = ch
          tile.classList.add('used')
          if (slots.every(s => s.tile)) done(slots.map(s => s.textContent).join('') === Array.from(round.answer).filter(c => c.trim()).join(''))
        }
        tilesRow.appendChild(tile)
      })
      giveUp.onclick = () => { if (!locked) done(false) }
    }
    showRound()
  }

  // ⚡ Blitz-Runde: as many cards as possible in 30 seconds
  function playBlitz(ctx, rounds) {
    let index = 0, score = 0, hits = 0, answered = 0, combo = 0, locked = false
    const started = Date.now()
    const timeBar = el('div', 'blitz-time')
    const timeFill = el('div', 'blitz-time-fill')
    timeBar.appendChild(timeFill)
    const card = el('div', 'blitz-card')
    const shown = el('div', 'blitz-shown')
    const buttons = el('div', 'blitz-buttons')
    const yes = el('button', 'blitz-btn blitz-yes', '✅ Stimmt')
    const no = el('button', 'blitz-btn blitz-no', '❌ Falsch')
    buttons.append(no, yes)
    card.appendChild(shown)
    ctx.stage.append(timeBar, card, buttons)
    ctx.say('Passt die Übersetzung? Schnell entscheiden!')

    const end = () => ctx.finish({ score, line: `${hits} von ${answered} richtig in ${BLITZ_MS / 1000} Sekunden` })
    const tick = () => {
      const left = Math.max(0, BLITZ_MS - (Date.now() - started))
      timeFill.style.width = (left / BLITZ_MS * 100) + '%'
      ctx.setInfo(`⚡ ${Math.ceil(left / 1000)} s`)
    }
    const showCard = () => {
      if (index >= rounds.length) { end(); return }
      locked = false
      const round = rounds[index]
      ctx.question.textContent = round.question
      shown.textContent = '= ' + round.shown
      card.classList.remove('blitz-right', 'blitz-wrong')
    }
    const answer = (saysTrue) => {
      if (locked || index >= rounds.length) return
      locked = true
      const round = rounds[index]
      answered++
      if (saysTrue === round.isTrue) {
        hits++
        combo++
        const pts = 10 + Math.min(combo - 1, 5) * 2
        score += pts
        ctx.setScore(score)
        ctx.say(combo >= 3 ? `+${pts} · ${combo}er-Serie! 🔥` : `+${pts} 👍`, 'hit')
        card.classList.add('blitz-right')
      } else {
        combo = 0
        ctx.say(round.isTrue ? `Doch, das stimmte: ${round.answer}` : `Falsch – richtig ist: ${round.answer}`, 'miss')
        card.classList.add('blitz-wrong')
      }
      index++
      ctx.after(saysTrue === round.isTrue ? 350 : 900, showCard)
    }
    yes.onclick = () => answer(true)
    no.onclick = () => answer(false)
    tick()
    showCard()
    ctx.every(250, tick)
    ctx.after(BLITZ_MS, end)
  }

  const GAMES = [
    { id: 'balloon', emoji: '🏹', name: 'Ballon-Jagd', build: buildGameRounds, play: playBalloons,
      hint: 'Ziel mit Pfeil und Bogen auf den Ballon mit der richtigen Übersetzung, bevor er davonfliegt. Je schneller, desto mehr Punkte!' },
    { id: 'memory', emoji: '🃏', name: 'Memory', build: buildMemoryPairs, play: playMemory,
      hint: 'Decke immer zwei Karten auf und finde die Paare aus Wort und Übersetzung – mit möglichst wenigen Zügen.' },
    { id: 'scramble', emoji: '🔤', name: 'Buchstabensalat', build: buildScrambleRounds, play: playScramble,
      hint: 'Die Buchstaben der Übersetzung sind durcheinander geraten. Tippe sie in der richtigen Reihenfolge an!' },
    { id: 'blitz', emoji: '⚡', name: 'Blitz-Runde', build: buildBlitzRounds, play: playBlitz,
      hint: '30 Sekunden: Stimmt die Übersetzung oder nicht? Richtige Antworten in Serie geben Extrapunkte.' }
  ]

  // Next game in turn starting at index start, skipping games the word list is not suitable for
  function pickGame(focusWords, allWords, reverse, start = 0) {
    for (let k = 0; k < GAMES.length; k++) {
      const index = ((start % GAMES.length) + GAMES.length + k) % GAMES.length
      const data = GAMES[index].build(focusWords, allWords, reverse)
      if (data.length > 0) return { index, game: GAMES[index], data }
    }
    return null
  }

  // Offer the next game. onDone() is called once the game is skipped or finished.
  function offer({ focusWords, allWords, reverse, onDone }) {
    const picked = pickGame(focusWords, allWords, reverse, Number(localStorage.getItem('gameNext')) || 0)
    if (!picked) { onDone(); return }
    localStorage.setItem('gameNext', String((picked.index + 1) % GAMES.length))
    const { game, data } = picked
    const overlay = el('div', 'game-overlay')
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    const box = el('div', 'game-box game-offer')
    const dots = el('div', 'game-dots')
    GAMES.forEach(g => dots.appendChild(el('span', g === game ? 'game-dot current' : 'game-dot', g.emoji)))
    box.append(
      el('div', 'game-emoji', game.emoji),
      el('h2', null, 'Spielpause!'),
      el('p', 'game-text', `Du hast ${GAME_EVERY} Vokabeln gelernt – Zeit für eine kleine Belohnung.`),
      el('p', 'game-name', `Diesmal: ${game.name}`),
      el('p', 'game-hint', game.hint),
      dots
    )
    const play = el('button', 'btn-primary btn-large', '🎮 Spielen')
    const skip = el('button', 'btn-secondary game-skip', 'Überspringen ⏭')
    const actions = el('div', 'game-actions')
    actions.append(play, skip)
    box.appendChild(actions)
    overlay.appendChild(box)
    document.body.appendChild(overlay)
    skip.onclick = () => { overlay.remove(); onDone() }
    play.onclick = () => { overlay.remove(); game.play(openGame(game, onDone), data) }
    setTimeout(() => play.focus(), 50)
  }

  const api = {
    GAME_EVERY, GAME_ROUNDS, GAMES: GAMES.map(g => g.id),
    buildGameRounds, buildMemoryPairs, buildScrambleRounds, buildBlitzRounds, scrambleLetters, pointsFor, pickGame, offer
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.VokabelGame = api
})(typeof window !== 'undefined' ? window : globalThis)
