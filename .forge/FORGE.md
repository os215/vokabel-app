# Forge notes – vokabel-app (Vokabel Trainer)

## Stack
- Java 25, Spring Boot 4.1 (web, security, oauth2-client, Thymeleaf, Data JPA, actuator), Maven.
- MariaDB (prod). Schema is managed by Hibernate `ddl-auto: update` – no migrations.
- Frontend: Thymeleaf templates + vanilla JS in `src/main/resources/{templates,static}` (PWA).

## Layout
- `src/main/java/net/suevern/vokabel/` – `SecurityConfig`, `api/` (REST: `/api/vocab`, `/api/users`),
  `web/` (page controllers), `entity/`, `repository/`, `security/` (user details + OIDC role mapping).
- `src/main/resources/application.yml` – config via env: `DATABASE_URL/USER/PASSWORD`, `CLIENT_ID/SECRET`, `TENANT_ID`.
- `src/test/` – dev launcher (`VokabelServerTestApplication`, KeePass/jasypt based, not a test) plus plain
  JUnit/Mockito unit tests (e.g. `security/CustomUserDetailsServiceTest`). No Spring context/DB tests.
- Root `Dockerfile` expects a prebuilt jar in `target/`; Forge uses its own multi-stage `.forge/Dockerfile` instead.
  Keep `apt-get install --no-install-recommends` in both Dockerfiles (Trivy flags it otherwise).

## Forge setup
- `.forge/Dockerfile`: stage `build` (maven:3.9-eclipse-temurin-25, deps in image's ~/.m2), stage `test`
  (`mvn -B test`; NOT offline – Surefire's JUnit provider isn't prefetched by go-offline), stage `runtime` (temurin 25 JRE, non-root, port 8080).
- `.forge/compose.yml`: `app` (port 8080) + `db` (mariadb:11, volume `db-data`, healthcheck) + `test`
  (profile `test`) + `test-js` (profile `test`, Node JS unit tests). Test command: Maven `test` run, then `test-js` run (see forge.json).
- Health: `/actuator/health` (public). `/` redirects (302) to `/login` when not signed in.

## Gotchas
- For curl checks: form login needs the `_csrf` token from `/login`; `/api/**` ignores CSRF.
- `application.yml` uses `issuer-uri` discovery for Azure, which fails at startup without a real tenant
  (and needs internet). Compose overrides this via `SPRING_APPLICATION_JSON`: the `azure` registration is pointed at a
  static provider `azure-static` (Microsoft `common` endpoints) with explicit grant type/redirect URI. An empty
  `issuer-uri` does NOT work ("issuer cannot be empty"). Azure sign-in is non-functional with the dummy client ID.
- Bootstrap login (ticket #42): while `app_user` is empty, username `Moin` / password `Scheiße` signs in as
  POWERUSER (in-memory, `CustomUserDetailsService`) so the first users can be created at `/users`. It stops working
  as soon as one user exists. Login field is `type="text"` so non-email names are accepted.
- Roles (ticket #43): POWERUSER (admin, Azure/bootstrap only) sees+edits all lists; MEMBER ("Mitnutzer", internal
  users, set at `/users` or `PUT /api/users/{id}/role`) owns/edits own lists and sees published lists of others
  read-only; VISITOR sees published lists only. Rules live in `security/ListAccess` (unit-tested). `VocabList.published`
  is a nullable Boolean – null (pre-#43 rows) counts as published. Role changes apply at the user's next login.
- Notes ("Anmerkungen", `entity/ListComment`, `/api/vocab/lists/{id}/comments`, `/api/vocab/comments[/{id}]`):
  MEMBER/POWERUSER send them on visible lists; visible to author, list owner and admins; owner/admins mark done,
  author/owner/admins edit/delete. Frontend mirrors permissions in `app.js` (`canEditList`), server enforces them.
- Practice flow (`app.js`, ticket #44): `startRound(words)` starts a round (`practiceTotal`, `wrongWords` reset);
  wrong answers go into `wrongWords` ("Das stimmt" removes them). At the end `showRoundResult()` lists them
  (`#practiceResult`/`#wrongList`) with buttons "Falsche nochmal lernen" (`#retryWrong`) and "Alle nochmal üben".
  There is no JS test setup; for logic checks a throwaway Node script with stubbed DOM in `node:22-alpine` works.
  Static files (`/app.js`) require login.
- Vocab scan (ticket #45): "Hinzufügen" has a mode switch "Eingeben | Scannen" (`applyAddMode`/`setupScan` in
  `app.js`). The browser shrinks the photo (max 2400px JPEG) and posts it to `POST /api/vocab/scan` (multipart
  `image`, `lang` = en/fr/es/it/la). `scan/OcrService` runs the `tesseract` CLI (`<lang>+deu`, `--psm 6`,
  `preserve_interword_spaces=1`, 60s timeout, max 2 parallel) and `scan/VocabTextParser` (unit-tested) splits lines
  into pairs (`-`, `=`, `:`, `;`, `|`, tab or wide gap). Phonetic transcriptions (`[…]`, free-standing `/…/`, words with
  IPA chars) are dropped and replaced by a tab, i.e. they act as the column separator – Tesseract keeps the brackets
  but garbles the IPA inside (e.g. `[ˈæpl]` → `[’zepl]`), so bracket detection is what matters. Nothing is saved until the user confirms the editable preview,
  which calls `POST /api/vocab/lists/{id}/words/bulk`. Tesseract + language packs are installed in the runtime stage of
  both Dockerfiles (not in the Maven test stage – no OCR in unit tests). Upload limit 10MB (`spring.servlet.multipart`).
  For a manual OCR check, generate a test image with Pillow in `python:3.12-slim` (apt `fonts-dejavu-core` for IPA glyphs) and curl it to `/api/vocab/scan`.
- Colorful theme (ticket #46): palette/vars at the top of `styles.css` (`--primary` violet, `--primary-dark` pink,
  `--rainbow` gradient) plus an override block "Colorful theme (#46)" at the end of `styles.css` (nav tabs colored via
  `--tab` per `data-tab`, animations, confetti, login page `body.login-page`; honors `prefers-reduced-motion`).
  Motivation in `app.js`: `streak`/`roundScore` badges (`#streakBadge`, `#scoreBadge`), random `PRAISE`/`ENCOURAGE`
  texts via `setFeedback()`, `starsFor()` + `launchConfetti()` in `showRoundResult()`, start card mastery bar
  (`isMastered`: correct ≥ half of attempts) and best streak in `localStorage['bestStreak']`.
- Vocab list rows (ticket #49): the user does NOT want green/red/yellow on vocab rows (`.vocab-list li:nth-child`
  in the #46 block) – they use violet/indigo/blue/sky/purple/fuchsia. Green/red stay only for right/wrong feedback.
- Game breaks (ticket #48): `static/game.js` (loaded before `app.js`, exposes `window.VokabelGame`, also
  `module.exports` for Node). `app.js` counts checked answers (`learnedSinceGame`, `recentWords`); `nextCard()` calls
  `maybeOfferGame()` every `GAME_EVERY` (15) answers → offer overlay (Spielen / Überspringen), continues via `onDone`.
  Games take turns (`GAMES` registry, rotation in `localStorage['gameNext']`, `pickGame` skips games whose
  `build…()` returns `[]` for the list): 🏹 Ballon-Jagd (bow + arrow shoot at rising balloons, SVG birds in the
  background), 🃏 Memory (6 pairs, needs 3 with distinct texts), 🔤 Buchstabensalat (answers 2–14 letters), ⚡ Blitz-Runde
  (30 s Stimmt/Falsch). Shared frame `openGame()` (top bar, skip, timers via `ctx.after/every` cleared on quit, result +
  record per game in `localStorage['gameBest:<id>']`). No server calls, stats unchanged. CSS block "Game breaks (#48)"
  at the end of `styles.css`. JS unit tests: `src/test/js/game.test.js` (node:test, no npm), compose service `test-js`
  (profile test, node:22-alpine, mounts `../src` ro) – part of the Forge test command. Note: Node 22 `--test` needs a
  glob (`test/js/*.test.js`), a bare directory fails.
- Class + subject (ticket #50): login page (`login.html`) has required selects "Klasse" (table `school_class`,
  `entity/SchoolClass`, seeded with "7Gb 26/27"/"7R 26/27" by `school/SchoolClassSeeder` when empty) and "Fach"
  (fixed `LoginSelection.SUBJECTS`: Englisch, Französisch). JS copies them into hidden fields of the submitted form (password or
  Azure); `school/LoginSelectionFilter` (registered in `SecurityConfig` before the OAuth2 redirect filter) validates
  them on `POST /login` and `/oauth2/authorization/*` (else redirect `/login?auswahl`) and stores them in the HTTP session
  (survives the session-id change). Signed-in users without a choice are sent from `/` to `/auswahl` (also reachable via
  the header chip to switch). `VocabList.schoolClass/subject` (null = all, pre-#50 lists); new lists get the session
  choice; `ListAccess.matchesSelection` hides other classes/subjects from everybody except POWERUSER. Admins manage
  classes at `/users` (`/api/classes`, last class cannot be deleted; lists of a deleted class keep the name, admin-only).
  Note: the bootstrap login `Moin` stops working once a user exists – do admin checks before creating test users.
- Internal email/password accounts are VISITOR or MEMBER; POWERUSER only comes from Azure roles (or the bootstrap login).
  For a dev login you can also insert a user into MariaDB once the app has created the tables (password = BCrypt hash):
  `INSERT INTO app_user(email,password,name,enabled,created_at,updated_at) VALUES ('demo@example.com','<bcrypt>','Demo',1,NOW(),NOW());`
  then `INSERT INTO user_roles(user_id,role) VALUES (<id>,'VISITOR');`
- Test data (ticket #47): `testdata/TestDataSeeder` (ApplicationRunner, only when `testdata.enabled=true` /
  env `TESTDATA_ENABLED`, default false; set to "true" in `.forge/compose.yml`) inserts the published list
  "Testvokabeln Englisch" with 10 words, owner `Moin` (bootstrap admin, override via `testdata.owner`), but only if
  `vocab_list` is empty – restarts or existing data are left untouched.
- Database export job writes to `EXPORT_DIRECTORY` (`/app/exports` in the container, not persisted).

## Pushing to the original repo (os215/vokabel-app)
- Forge has no stored GitHub credentials; HTTPS push fails. The user supplies an SSH key per ticket. Load it only into a
  short-lived `ssh-agent` (`ssh-add -` from stdin, never write it to disk/repo), push via
  `git@github.com:os215/vokabel-app.git`, then `ssh-agent -k`.
- Upstream `main` moves on its own (Dependabot), so push Forge's `main` to branch `forge-updates` and merge via PR
  instead of pushing to upstream `main` (ticket #41).
