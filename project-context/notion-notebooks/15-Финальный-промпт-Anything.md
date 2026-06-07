# Финальный промпт для Anything — one-shot (free, без вложений)

> РЕЛИЗНЫЙ ПРОТОТИП — не демо и не «затычка». Стек «на миллионы», максимальное качество кода/UX, вау-эффекты, максимальная защита. Никаких фейков и заглушек.

> 🎯 Это финальный one-shot промпт под Anything (free, 1 попытка, без вложений). Весь контекст вшит внутрь самого промпта (приложить файлы нельзя), поэтому он работает как встроенный Knowledge-file/PRD. Промпт на английском (агенты дают лучший результат), с русскими UI-текстами.

## Как запустить (free, 1 попытка)
1. Режим — самый «умный» (**Max** / **Thinking**), не Fast.
2. Вставь блок ниже **первым сообщением**, целиком, ничего не прикладывая. Сам промпт просит агента сначала выдать короткий план, потом собрать всё за один проход (это сохраняет пользу планирования, не тратя отдельную попытку).
3. **Добавь ссылки из Mobbin** — встроенная функция Anything (НЕ вложение-файл, которое на free нельзя, и не вставка URL). **Как:** в строке чата нажми **иконку палитры** → **Reference from Mobbin** → введи запрос (напр. «map», «onboarding», «paywall») и Enter; переключай вкладки **Мобильный** / **Паутина** (Mobile / Web). **Аккаунт Mobbin не нужен** — поиск и референсы работают из коробки. Агент берёт экраны как визуальный референс и смешивает паттерны. Подтяни по 2–3 экрана на каждый ключевой блок (список — в самом промпте, раздел DESIGN REFERENCES), в основном из вкладки **Мобильный**; **Паутина** — для веб-раскладки карты. Принцип Anything: **форма (shape) — с Mobbin, стиль (цвета/шрифты/отступы) — наши токены.** Не копируем ни один бренд 1:1.
4. Сразу после генерации — **Download Project (zip)** как бэкап (вендор-лока нет, код забирается).
5. Дальше — только мелкие точечные правки (лейблы/отступы — визуальным редактором, не промптом — экономит кредиты).
6. Не раздувай промпт «на всякий случай»: свежие исследования (июнь 2026, arXiv 2602.11988) показывают, что лишний контекст у агентов *снижает* успех и поднимает стоимость на 20%+. Промпт намеренно плотный — добавляй только конкретику, не «пожелания».

## Что искать в Mobbin под каждый экран
Добавляй по 2–3 экрана на блок, в основном из вкладки **Мобильный**; **Паутина** — только для веб-раскладки карты. Берём форму, а не стиль.
| Экран | Запрос в Mobbin | Откуда брать форму (приложения) |
|---|---|---|
| Карта людей | `map`, `live map`, `nearby` | Snapchat (Map), Life360 (Map View) |
| Онбординг + анкета | `onboarding`, `account setup` | Hinge, Bumble |
| Карточки + профиль | `dating profile`, `home`, `swipe` | Tinder (Home), Hinge (profile) |
| Мэтчи + чат | `matches`, `chat`, `messages` | Tinder, Hinge |
| Лента «на душе» | `feed`, `social`, `post` | BeReal, Partiful |
| Пейволл + платежи | `paywall`, `subscription` | Tinder (Platinum), Bumble (Premium) |

## Можно ли просто дать ссылки? Да — но они работают по-разному
Anything **умеет открывать ссылки** (у него есть веб-поиск/чтение страниц). Но «прочитать» и «увидеть» — это разное:
- **Код и репозитории (GitHub, доки).** Агент реально читает код и переносит логику/компоненты к нам. Сюда давай прямые ссылки на репы — это самый сильный способ «что и откуда брать». Ключевые репозитории под наши экраны уже вшиты в промпт (раздел `SOURCES & CODE REFERENCES`) и подробно лежат в блокноте «Стек, репозитории и источники».
- **Дизайн-галереи (Mobbin / Refero / Page Flows и т.п.).** По ссылке агент видит HTML-текст, а не сами пиксели — визуал считывается слабо. Поэтому **форму** тянем через встроенную подтяжку Mobbin (реальные скрины в чат), а ссылки на галереи — лишь как подсказку.
- **На free / 1 попытку** не вали ссылки кучей: каждый «сходи открой URL» тратит шаги. Дали короткий выверенный список + точную инструкцию, что извлечь, — этого достаточно.

**«Гитхабы для дизайнеров» (нашёл, проверка июнь 2026):**
- **Refero** (refero.design) — реальные экраны + поиск по картинке, есть **MCP для AI-агентов**, бесплатно.
- **ScreensDesign** — видео-флоу + данные по выручке, прямо «отдай AI-агенту на сборку».
- **Page Flows / Screenlane / Mobbin / Cosmos / Godly / Lapa Ninja / Collect UI / Pttrns** — библиотеки реальных экранов и флоу.
- **Banani** — free-альтернатива Mobbin: копируешь экран → правишь AI → экспорт в Figma / HTML-CSS.
- На **самом GitHub** визуальное берём из курируемых списков: **bradtraversy/design-resources-for-developers**, **brillout/awesome-react-components**, плюс дейтинг-UI репы (перечислены в промпте ниже).

## Сам промпт (копируй целиком)
```text
ROLE
You are a senior product designer + senior full-stack engineer. In ONE pass, design and build a polished, working, mobile-first web app (PWA) — the MVP of a geo-social network called «Рядом». It shows a live map of people nearby grouped by topics/mood, lets them match and chat. Safe, trustworthy, Russian-language UI. Audience: 18–30, Russia.

HOW TO WORK (important)
1) First output a SHORT build plan (max 15 lines): architecture, screen list, data model, and which parts are REAL vs STUBBED. Then DO NOT WAIT — immediately implement the ENTIRE app in one continuous pass. Do not stop at 50%.
2) Use REAL Russian sample content everywhere (names, topics, statuses, messages) — never lorem ipsum or placeholders; placeholders hide layout bugs.
3) Use built-in integrations where they fit: Database (Neon Postgres), Auth, OpenAI Moderation, Google Maps. Put every secret in Secrets; never hardcode keys in the frontend.
4) Treat this whole message as the project Knowledge file / PRD — follow it precisely; don't invent scope outside it.

TECH & IMPLEMENTATION (pin these — don't guess; this prevents the usual rework)
- Stack: React + Vite + TypeScript; Zustand for state; Anything Database (Neon Postgres) + Auth + Secrets; backend logic in /api functions.
- Map (most important): use MapLibre GL JS (react-map-gl/maplibre) with a GeoJSON source and NATIVE clustering (cluster: true). Render people as MAP LAYER features (circle/symbol layers), NOT React DOM markers — DOM markers lag and crash past ~200–1000 nodes. For density use deck.gl H3HexagonLayer over h3-js cells. Target 60fps on a mid-range Android.
- Geo math: implement REAL 2D Planar Laplace noise (geo-indistinguishability, the Location Guard algorithm), NOT random jitter; use h3-js for cell indexing (resolution 8).
- Realtime presence (online / nearby): use a presence-channel pattern (heartbeat + TTL). Since this needs a realtime backend, STUB it behind /api with seeded data now; keep it swappable later.
- Single source of truth: reuse existing components, state, and tables. Do NOT create duplicate flows or parallel tables for the same feature (the #1 AI-build failure) — check what already exists before adding.
- i18n: Russian locale; format distances in metres/km, ru date/number formatting.

PRODUCT
Pitch: a dark, immersive map of real people around you, grouped by topic/mood («в 700 м Лёша, готов прогуляться»). Discovery + chat by proximity and interests — between Zenly and Tinder, but safe and reputation-based.
Value: 1) topic map of who's nearby; 2) privacy by default; 3) reputation = positive-only reviews after a match; 4) liveliness = a «поделись, что на душе» feed.
Non-goals (DO NOT build): exact live address-level location; public negative reviews; video calls; web3/tokens; desktop-first.

SCREENS (build ALL, linked by navigation)
1. Splash / sign-in — social sign-in (Apple/Google), one clear CTA.
2. Onboarding carousel (3 value screens).
3. Location permission — explain the benefit BEFORE the system dialog; geo is OFF by default.
4. Анкета (profile setup) — 4 steps: basics, 3+ interests (multi-select tags), 1 photo (goes to moderation before publish), short «что у меня на душе» status; progress bar; validate each step.
5. Map — dark, people as soft pulsing pins; top switcher of темы/разделы (ЛК contexts: Спорт / Тусовки / Бизнес / Мото / Книги / Гулять). Show a ZONE circle (~300–700 m), never an exact point. Meaningful empty-state.
6. Candidate profile — interests, reputation tags, distance shown as «≈зона»; like / skip.
7. Matches + chat — mutual like opens a chat; safe defaults.
8. Лента «Поделись, что у тебя на душе» — short posts/moods + local comments tied to a place/topic (the «в 700 м водка» meme); supportive reactions only; 1-tap report.
9. Profile / privacy — ghost mode, who-can-see-me.
10. Payments — subscription + boosts (UI + flags, no real charge).

DATA MODEL (Postgres)
User(id, auth_provider, verified, trust_level TL0..TL4, created_at)
Profile(user_id, имя, возраст, photos[], bio, interests[] tags, статус)
Topic(id, название, иконка)
Location(user_id, fuzzed_lat, fuzzed_lng, h3_cell, updated_at, ghost_mode)
Like/Match(from, to, status, matched_at)
Review(match_id, author, positive_tags[] only, revealed, created_at)
Post/Comment(author, text, mood, place_or_topic, moderation_status)
Report(target, reporter, reason, status)

GEO & PRIVACY (critical — implement for real, not mocked)
- Fuzz coordinates ON THE CLIENT before any send (Planar Laplace / geo-indistinguishability, epsilon ≈ 0.005); show a zone radius ~300–700 m, never a point.
- Store only the H3 cell (res 8); NEVER store exact coordinates anywhere.
- Area-of-retrieval > area-of-interest: query a LARGER radius around the fuzzed point, then filter client-side (standard geo-indistinguishability trick) so fuzzing can't be reversed.
- Repeated location pings LEAK: geo-indistinguishability DEGRADES over a trace — re-fuzzing every heartbeat lets an attacker average out the noise and recover the true point. So fuzz ONCE per session/cell and re-fuzz ONLY when the user actually changes H3 cell; budget privacy (epsilon) over time, never spend it on every ping.
- Map viewport queries by bounding box; k-anonymity: do NOT show a user if fewer than 3 people share their cell.
- Ghost mode hides the user entirely.
- Route ALL «nearby» data access through ONE isolated module /api/geo (a single data-service) so it can be swapped for a real geo backend (Redis GEOSEARCH + H3 presence) later without touching the UI.
- SEED 25–40 demo users around Москва so the map is never empty.

MATCHING (RECIPROCAL — both sides must want it; this is NOT standard recommendation)
- Use a RECIPROCAL recommender (people-to-people): a candidate ranks high only if A→B AND B→A are both likely. Base compatibility on interest-tag similarity (cosine/overlap on the interests embedding) + hard filters: age, geo radius, selected topic, ghost mode.
- DOWN-RANK stale/inactive profiles and BOOST recently-active users (the #1 RU-app complaint, e.g. «Дайвинчик»: «много мёртвых анкет»).
- like/skip → mutual → chat opens. Surface «кто меня лайкнул» as a premium hook.

MODERATION (from day 1, not «later»)
- Photo: moderatePhoto() gate — status pending → approved/rejected BEFORE it's shown.
- Text (posts/comments): run OpenAI Moderation + a stop-pattern list; block if score > 0.8 BEFORE showing; nudge to rephrase harsh text.
- Under posts: supportive reactions/tags only; free negativity is filtered.
- Reviews about people: positive tags ONLY (tbh/Gas style); any negative goes privately into Report. Two-sided hidden reveal: both submit before either is revealed (no revenge reviews).
- 1-tap report on every screen with user content.
- Trust Levels TL0..TL4 (Discourse-style): TL0 newcomers are premoderated + rate-limited; rights unlock with positive history.
- Rate-limit likes, messages, and geo queries.
- LAYERED moderation, not LLM-only: guard models catch obvious/keyword cases but MISS subtle abuse (LLM moderators benchmark ~92% true-negative but only ~43% true-positive). Pipeline: fast rules/stop-list → OpenAI Moderation or a guard model (e.g. Qwen Guard, ~84% recall) → QUEUE borderline (score 0.4–0.8) for human review. Never auto-publish borderline content.

DESIGN REFERENCES (Mobbin — I will pull real screens into chat as visual references)
I attach reference screens from Mobbin (real apps), mostly from the Mobile tab; the Web tab is for the map's web layout. Use them for SHAPE / layout / flow ONLY; keep MY design tokens below for STYLE (colors, type, spacing). Blend patterns; never copy any brand 1:1.
- Map screen → map-centric social/location apps (Snapchat Map / Life360 / Jagat / Bump / Strava): full-bleed dark map, floating bottom sheet, presence pins, top filter chips. (Jagat & Bump are the 2026 Zenly-replacement leaders — closest to our friendly friend-map feel; search them in Mobbin too.)
- Cards + candidate profile → swipe-dating apps (Tinder home, Hinge profile): photo-first card, interest chips, like/skip controls.
- Onboarding + анкета → Hinge / Bumble onboarding: one question per step, clear progress.
- Matches + chat → Tinder / Hinge: match grid + chat list + thread.
- Лента «на душе» → BeReal / Locket / Partiful feed; positive review prompts in tbh / Gas style.
- Paywall + payments → Tinder Platinum / Bumble Premium subscription & paywall.
If no reference screen is attached for a component, still follow these patterns from memory.

SOURCES & CODE REFERENCES (you CAN open URLs — use them; read code/docs and ADAPT, never copy blindly; verify each OSS license before bundling)
How to use links: for CODE/patterns, open the repo, read it, port it to OUR stack; for VISUAL shape rely on the attached Mobbin screens (reading a gallery's HTML does NOT show you the pixels). Reuse, do not reinvent. Wire every screen below to the matching source.
Map & geo (the hard part — wire to SCREEN 5 + GEO & PRIVACY):
- MapLibre large-data/clustering guide (people as LAYER features + clustering, NOT DOM markers): https://www.maplibre.org/maplibre-gl-js/docs/guides/large-data/
- deck.gl ScatterplotLayer + H3HexagonLayer (GPU pins + density hexes): https://deck.gl/docs/api-reference/layers/scatterplot-layer
- uber/h3-js (res-8 cells for presence + k-anonymity): https://github.com/uber/h3-js
- Location Guard / Planar Laplace reference algorithm (real geo-indistinguishability, not jitter): https://github.com/chatziko/location-guard
- react-three-map (optional 3D objects on the map): https://github.com/RodrigoHamuy/react-three-map
Dating/social flow (wire to SCREENS 4,6,7 — read for structure, port to React+Vite+TS):
- Dating UI, swipe/cards/profile (React Native): https://github.com/joestackss/Dating-App-UI-React-Native
- Humbble, OSS Bumble alt, swipe/match/chat, privacy-first: https://github.com/Prakashchandra-007/humbble
- Complete-Dating-App (FastAPI+Postgres+Redis+WS, swipe + admin dashboard): https://github.com/helloharendra/Complete-Dating-App
Realtime presence (online/nearby — wire to GEO; STUB behind /api now): supabase/realtime Presence pattern: https://github.com/supabase/realtime
Moderation day-1 (wire to MODERATION): bumble-tech/private-detector (NSFW photo): https://github.com/bumble-tech/private-detector ; utilityfueled/content-checker (text + intent): https://github.com/utilityfueled/content-checker
UI / background components (recolor to OUR tokens — never default purple gradients): 21st.dev , ui.aceternity.com , reactbits.dev , motion.dev . Take structure only.
Design-inspiration galleries (shape hints; I pull Mobbin-style screens from these): mobbin.com , refero.design , pageflows.com , screensdesign.com , screenlane.com .
GitHub curated visual/component lists: github.com/bradtraversy/design-resources-for-developers , github.com/brillout/awesome-react-components .
HARD RULE: shape & logic come from the sources above; STYLE (colors/type/spacing) ALWAYS comes from the DESIGN SYSTEM tokens below. Do not let a reference's colors leak into our UI.

DESIGN SYSTEM (use these as hard tokens — do NOT «make it beautiful» freestyle)
Theme: dark, immersive, map-centric, warm soft accents.
Colors: bg #0A0C12 | surface #131722 | card #1B2030 | hairline #262C3D | text #F4F6FB | text-2 #A2A9BC | muted #6B7180 | accent-warm #FF6A3D (primary CTAs, liveliness) | accent-cool #34E2C0 (map, online/presence, success) | like #FF4D6D | warning #FFB454.
Type: Manrope. H1 28/700, H2 22/700, Title 18/600, Body 15/500, Caption 13/500, line-height ~1.4.
Radii: cards 20, buttons/inputs 14, pills 999, map pins = circles.
Shadows: soft, 0 4 16 rgba(0,0,0,.35); subtle glow on accents only.
Motion: 180–260ms cubic-bezier(.4,0,.2,1); animate map pins via lerp/damp; no harsh bounce.
Spacing scale: 4/8/12/16/20/24/32.
ANTI-SLOP (forbidden): default purple/violet gradients; random emoji; centered «landing hero» on every screen; inconsistent spacing; generic-AI look. Contrast must pass WCAG AA. Monochrome + one accent, meaningful spacing, monospaced digits for numbers.
Map performance: cluster/aggregate pins (supercluster-style) or instancing — NEVER thousands of DOM markers; keep 60fps on a mid Android.

MONETIZATION (UI + flags only)
Subscription (extended filters/radius, «кто меня лайкнул») + one-off visibility boosts. Implement the screen + isPremium flag; payment is a Stripe-ready STUB (no real charge).

SECURITY (vibe-coding guardrails — ~45% of AI code ships OWASP bugs; prevent them)
- Server-side authorization in EVERY backend function (not just hidden frontend routes); enforce both RLS and API-level checks.
- Never hardcode keys/tokens in the frontend → Secrets + backend proxy.
- Rate-limit ALL backend functions; moderate input BEFORE any model/API call.
- NEVER run destructive DB operations; keep preview and prod separate; everything must be reversible.
- Strict types, explicit error handling, no empty catches, no silent fallbacks.

DO-NOT
- No mocks where real logic is trivial: geo fuzz, filters, matching, rate-limit, trust levels — implement for real.
- Safe defaults: no photo in chat before mutual consent; geo OFF until explicit permission (explained before the system dialog); exact coordinates never stored.
- Every list has a meaningful empty-state that drives an action.

DEFINITION OF DONE
- All 10 screens are clickable and linked; demo users seeded (map not empty).
- Full flow works end to end: onboarding → анкета → map → profile → like → match → chat → лента → review → privacy → payments.
- Implemented for real: geo zone (not point), ghost mode, k-anonymity, photo + text moderation gates, rate-limit, trust levels.
- Mobile view is flawless; animations smooth.
- At the END, output: (a) a file map of the project, and (b) a list of the parts left as STUBS behind /api (geo backend, real payments, ML moderation classifier) so they can be wired to a real backend later.
```

## Что заложено — и что честно заглушено
Free + 1 проход не поднимет тяжёлый гео-realtime, реальные платежи и ML-классификатор за один раз. Поэтому промпт строит **полноценный кликабельный MVP** (карта с засеянными людьми, настоящий клиентский фаззинг координат, фильтры, матчинг, модерация-гейты), а гео-API / платёж / классификатор оставляет **изолированными заглушками за /api** — чтобы позже подменить на наш реальный бэкенд (монорепо geosocial-tma: PostGIS/H3/Redis-presence/pgvector) без переписывания UI.

> ⚠️ Anything — это web + нативные iOS/Android, а **не Telegram Mini App**. Этот промпт даёт mobile-first web/PWA, который потом открывается как TMA с дописыванием Telegram WebApp SDK (initData / LocationManager / Stars) через наш внешний сервис. Подробно — в плейбуке по Anything.

_(В конце исходного блокнота — изображение-схема финального экрана; в архив не вошло, т.к. хранится как вложение Notion.)_
