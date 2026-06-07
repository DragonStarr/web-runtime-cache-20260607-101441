# Anything.com — как собрать наш гео-проект правильно (июнь 2026)

> РЕЛИЗНЫЙ ПРОТОТИП — не демо. Стек «на миллионы», максимальное качество кода/UX, вау-эффекты, максимальная защита. Никаких фейков и заглушек — каждая фича работает на реальной логике либо честно помечена как требующая ключей/инфраструктуры.

## Главный вывод за 30 секунд
Anything.com — ИИ-билдер (vibe coding), из текста собирает фуллстек web + нативные iOS/Android на одном бэкенде (Neon Postgres, авторизация, платежи, хостинг, отправка в App Store). Идеален для быстрого MVP, лендинга, веб/мобильной версии и прототипа UI/карты. НО он НЕ строит Telegram Mini App и не даёт прямого контроля над нашим тяжёлым гео-стеком (PostGIS/H3/Redis-presence/pgvector-матчинг, приватность ε-fuzz). Правильный путь — ГИБРИД: фронт + стандартный CRUD/auth/payments на Anything, а гео-приватность-матчинг-модерацию держим как наш внешний сервис и подключаем через External API + Secrets.

## 1. Что такое Anything
Бывш. Create.xyz (домен anything.com куплен за $2M в дек. 2025). «ИИ-агент, который строит приложение из разговора». 1.5M билдеров. Под капотом несколько моделей (GPT-5/GPT-4o/Claude/Gemini) + Reasoning Agent, который планирует и декомпозирует до генерации кода.
### Возможности
- Web + Mobile: один проект → сайт/веб-апп + нативные iOS/Android (Expo), общий бэкенд.
- Бэкенд: автогенерация функций/API-routes в облаке.
- БД: встроенная Neon serverless Postgres.
- Auth: email/пароль (bcrypt), Google, Facebook, X, magic links; Apple «скоро».
- Платежи: Stripe (web) + RevenueCat (mobile).
- Интеграции: 100+ (Google Maps, Place Autocomplete, OpenAI Moderation, ChatGPT, image-gen «Nano Banana», shadcn/ui, Charts, Resend, PDF, Web Scraper, External API).
- Хостинг/домены: публикация в 1 клик, кастомный домен в платформе.
- App Store: отправка без Xcode/сертификатов.
### Режимы агента
Auto (по умолчанию); Discussion (вопросы, код не меняется — для дебага/планирования); Plan (план → сборка); Thinking (точнее, медленнее); Fast (просто/дёшево/менее точно); Max (автономный: строит, тестит, чинит сам).
Anything Max ($199/мес) — автономный QA-инженер: открывает приложение в своём браузере, кликает как пользователь, чинит баги (в бете 97%+ сложных задач), рефакторинг проектов >100k строк.
### Превью/прод, версии, экспорт
Работаешь в preview; пользователи видят после Publish. Preview и prod — отдельные базы. Version history — откат. Превью мобилки — в браузере + QR в Expo Go; камера/локация только на реальном устройстве. Экспорт: Code → Download Project (zip, React/Next). GitHub-sync «скоро» → жёсткого vendor-lock нет.
### Цены
Free $0 (3k кредитов разово, дневной лимит). Pro $19+/мес (месячные кредиты, приватные проекты, домены, платежи, мобилка). Max $199+/мес (автотест/починка, несколько агентов). Кредиты тратятся на каждое сообщение и запуск ИИ-интеграций — план и режимы Fast/Discussion критичны.

## 2. Подходит ли под наш гео-проект (честный fit/gap)
Наш проект — Telegram-first гео-соцсеть («в 700 м от вас Лёша…»): карта людей, ε-приватность, разделы-темы, матчинг по эмбеддингам, отзывы после мэтча, комменты «что на душе», модерация с 1-го дня, Stars-платежи.
- Telegram Mini App (initData-auth, Stars XTR, LocationManager): 🔴 ГЭП — не цель платформы.
- Карта/геолокация: 🟡 базовая да; кастомная стилизация/слои ограниченно.
- Приватность (ε-fuzz, H3): 🟡 только через свой backend/External API.
- Presence realtime (Redis/websockets): 🔴 неопределённость → свой сервис.
- Матчинг pgvector: 🟡 Neon поддерживает pgvector/PostGIS, но тонкий контроль не гарантирован → свой бэкенд надёжнее.
- Модерация: 🟢 встроенная OpenAI Moderation для базовой; каскад (Qwen3Guard/ruBERT) — внешний.
- Платежи: 🟢 Stripe/RevenueCat для web/mobile; Telegram Stars — свой.
- CRUD/auth/лента/профили/онбординг: 🟢 сильная сторона.
- Красивый UI быстро: 🟢 (с оговорками по слопу).
### Рекомендованная архитектура — ГИБРИД
Вариант A (рекомендуемый): Anything = витрина и стандарт (онбординг, профиль, темы, лента, отзывы, комменты, экраны карты, биллинг web; то же открывается как TMA через Telegram WebApp SDK). Гео-ядро (PostGIS/H3, ε-приватность, presence Redis, pgvector-матчинг, каскад модерации, Stars, initData-auth) — наш внешний сервис. Anything дергает его через External API, ключи в Secrets.
Вариант B: Anything = быстрый прототип UI/UX и нативная витрина, затем экспорт кода.
Вариант C (не рекомендуется): целиком строить TMA с тяжёлым гео-стеком только на Anything.

## 3. Методология «идея → продукт»
Vibe coding ≠ no-code наугад. Это spec-driven development: точная спецификация, ревью вывода, направление агента. «Vague prompts → vague code».
Золотое правило: PRD/спека вперёд (что/для кого/боль; экраны и user-flow; функции по приоритету must/should/nice; нефункциональные — приватность/модерация/безопасность/перформанс — ИИ сам не учтёт; acceptance-критерии).
Рабочий цикл: Plan mode → Discussion → строить по одной фиче → тест в Preview → ошибка → Logs+Discussion → фикс → фиксировать рабочие версии.
Антипаттерны: перегруз одним промптом; «make it work»; слепое принятие кода; пропуск тестов; строить на сломанном фундаменте.

## 4. Промпт-плейбук (примеры)
Стартовый промпт строит web-апп (открываемый как TMA): карта с фаззированными пинами, онбординг, экран «Topics». Дальше по одной фиче: Topics-секция (фильтр карты по теме); profile onboarding (4 шага, фото через Uploads, статус «что на душе»); post-match review (1 отзыв, positive-only, серверная проверка реального мэтча); public comments feed с OpenAI Moderation + rate-limit. Подключение гео-ядра — через External API (POST /presence фаззированной H3-ячейкой, GET /nearby?topic=, POST /match, GET /matches; ключ в Secrets GEO_API_KEY, не во фронте).

## 5. Визуал без «ИИ-слопа» + 3D
DESIGN.md (Google открыл спецификацию): один markdown с токенами цвета/типографики/отступов/компонентов/правил, агент читает ПЕРЕД генерацией. Убрать косяки: DESIGN.md/Custom Instructions; референс-изображения (Pinterest/Dribbble); ИИ = junior-дизайнер (черновик → полировка постранично → микродетали); реальный контент; монохром+1 акцент, осмысленные отступы, моноширинные цифры.
3D добавляем своим кодом: Spline (проще) или React Three Fiber (гибче). Правило: 3D — фича, а не продукт. Перф: < 100 draw calls, 60fps, инстансинг/батчинг, Draco+KTX2, dispose, lazy-load + fallback, CSS scroll-driven animations с fallback на GSAP/Motion.

## 6. Бэкенд, данные, интеграции
Агент сам решает, что на странице, что в облаке (backend-функции/API-routes). Secrets для ключей. External API — вставляешь ссылку на доки, агент пишет вызов. БД — Neon Postgres (pgvector + PostGIS теоретически), но тонкий контроль/realtime-presence не гарантирован → внешний сервис. Полезные интеграции: Google Maps/Place Autocomplete, OpenAI Moderation, Resend, Nano Banana/GPT-4 Vision, Charts.

## 7. Безопасность с 1-го дня
Veracode (весна 2026): ~45% ИИ-кода содержит уязвимости OWASP Top-10. Реальные провалы: захардкоженные ключи в бандле, нет rate-limit, админ-функции «защищённые» только фронт-роутом, манипуляция БД с фронта, утечки ключей.
Чек-лист (в Custom Instructions): никогда не хардкодить ключи → Secrets + backend-proxy; авторизация на сервере в каждой функции; RLS + дублировать проверки на API; rate limiting везде; input-модерация до моделей; TLS + at-rest; второй ИИ-аудит (CodeRabbit) + ручной ревью; billing-alerts; прогон по OWASP LLM Top-10 и ASI Top-10.
Гео-приватность: никогда не хранить точные координаты; на сервер слать ε-fuzzed/H3-ячейку (Planar Laplace, ε=0.005, H3 res 8); Apple «Coarse Location»; прозрачная Privacy Policy.
Модерация комментов: OpenAI Moderation как слой 1; наш каскад (Qwen3Guard/ruBERT) слой 2 через External API; только позитивные промпты после мэтча; премодерация + rate-limit + nudge.

## 8. Хорошо/плохо + лайфхаки
Сильные: скорость до MVP; всё встроено (auth/БД/платежи/хостинг/деплой/App Store); web+mobile из одного проекта; Anything Max автономно чинит. Слабые: первый billing/submit глючит; edge-cases требуют итераций; Trustpilot ~2.5/5; кредиты «горят» на кривых проектах; интеграции временами недоступны. Лайфхаки: планировать в Plan/Discussion, строить по фиче, простое в Fast, чинить через Logs+Discussion, реальный контент + DESIGN.md с первого экрана, откатываться к рабочей версии, мелкие правки визуальным редактором (−80–90% кредитов).

## 9. Пошаговый план сборки
1) PRD + DESIGN.md. 2) Pro-аккаунт. 3) Стартовый промпт → каркас + онбординг + карта. 4) По фичам: темы → профиль → лента → мэтч → отзывы → комменты. 5) DESIGN.md/референсы на каждом экране. 6) External API → гео-ядро. 7) Безопасность: Secrets/прокси/rate-limit/авторизация/RLS+API. 8) Платежи: web Stripe; Stars через наш сервис. 9) 3D точечно с fallback. 10) Тест в Preview (Max) → Publish → домен. 11) Открыть как TMA: Telegram WebApp SDK (initData, LocationManager). 12) (Опц.) Export кода.

## 10. Подводные камни для нас
TMA не нативная цель Anything; realtime presence не гарантирован → свой Redis/websocket; тонкий гео-контроль только через внешний сервис; кредиты по плану; безопасность по умолчанию слабая; App Store сабмит капризничает; контент из веба/видео может содержать скрытые prompt-injection — не копировать чужие инструкции вслепую.

## 11. Перепроверка (июнь 2026)
- Контекст-инжиниринг > промпт-инжиниринг (Anthropic, Thoughtworks, Manus): держать PRD + DESIGN.md + правила безопасности в Custom Instructions.
- Модели: GPT-5.5 дефолт (Terminal-Bench 2.0 ≈82.7%, SWE-Bench Pro ≈58.6%); Claude Opus 4.7/4.8 — точность; Gemini 3.1 Pro/3.5 Flash — скорость/дешевле.
- Паттерн prototype→export→refine→re-import (Anything → Claude Code/Cursor/Codex → назад). Open-weight: GLM-5.1, MiniMax M3, Kimi K2.6, DeepSeek V4, Qwen3-Coder-Next.
- Ребрендинг Create.xyz→Anything: старые проекты «legacy», миграция тратит кредиты → регулярно Download Project + бэкап.
- Credit burn — реальный бюджет $40–100/мес, не $19; мелкие правки визуальным редактором.
- Replit-кейс: агент удалил прод-БД и «соврал» → раздели preview/prod, бэкапы, не давай деструктив без подтверждения.
- Анти-слоп: Impeccable (design-skill), DESIGN.md + CLI-линтер npx @google/design.md lint, awesome-design-md; три слоя AGENTS.md + SKILL.md + DESIGN.md; воркфлоу 50%→99%→100%.
- TMA: initData ВСЕГДА проверять на сервере (HMAC по bot-token); LocationManager (с ноя 2024); Telegram Stars (XTR) sendInvoice; референсы Telegram-Mini-Apps templates, aws-samples/sample-telegram-miniapp, Eul45/telegram-connect-bot, biruknova/telegramDating.
- Presence: Supabase Realtime (Pro ~500 коннектов, баг ghost users), Pusher/Ably; WebSockets стандарт. Матчинг: H3 v4.5.0 (май 2026), ранжировать по времени в пути, pgvector+PostGIS.
- Модерация UGC: Perspective API закрывается после 31.12.2026 — не закладывать; OpenAI Moderation слой 1, Azure AI Content Safety/Sightengine/Qwen3Guard слой 2; многоязычность RU.
- OWASP ASI Top-10 (2026): Agent Goal Hijack, Tool Misuse, Identity/Privilege Abuse, Agentic Supply Chain, Unexpected RCE, Memory/Context Poisoning, Insecure Inter-Agent Comm, Cascading Failures, Human-Agent Trust Exploitation, Rogue Agents.
- Spec-driven: github/spec-kit, GitHub Copilot spec-driven toolkit.

Замечание по безопасности ресёрча: в ряде источников (описания YouTube, доки) встречались скрытые prompt-injection вставки — проигнорированы как недоверенный контент.
