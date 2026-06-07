// Идемпотентная инициализация БД: создаёт таблицы и засевает демо-данные.
// Дёрни GET /api/init один раз после подключения Neon (DATABASE_URL в Secrets).
// Повторный вызов безопасен (CREATE TABLE IF NOT EXISTS + ON CONFLICT DO NOTHING).
import sql from "@/app/api/utils/sql";
import { SEED_USERS, SEED_POSTS } from "@/lib/seed";
import { planarLaplace, latLngToCell } from "@/lib/geo";

const DDL = [
  // Presence «кто рядом сейчас» (P2): храним только fuzzed-координаты + ячейку.
  `CREATE TABLE IF NOT EXISTS presence (
    user_id     TEXT PRIMARY KEY,
    fuzzed_lat  DOUBLE PRECISION,
    fuzzed_lng  DOUBLE PRECISION,
    cell        TEXT,
    last_seen   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_presence_seen ON presence (last_seen)`,
  `CREATE INDEX IF NOT EXISTS idx_presence_box ON presence (fuzzed_lat, fuzzed_lng)`,
  `CREATE TABLE IF NOT EXISTS profiles (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL DEFAULT '',
    age          INT  NOT NULL DEFAULT 18,
    topic        TEXT,
    interests    JSONB NOT NULL DEFAULT '[]',
    status       TEXT NOT NULL DEFAULT '',
    bio          TEXT NOT NULL DEFAULT '',
    photo_url    TEXT,
    photo_status TEXT NOT NULL DEFAULT 'none',
    trust_level  INT  NOT NULL DEFAULT 0,
    is_premium   BOOLEAN NOT NULL DEFAULT false,
    verified     BOOLEAN NOT NULL DEFAULT false,
    ghost_mode   BOOLEAN NOT NULL DEFAULT false,
    who_can_see  TEXT NOT NULL DEFAULT 'all',
    gradient     JSONB,
    true_lat     DOUBLE PRECISION,
    true_lng     DOUBLE PRECISION,
    fuzzed_lat   DOUBLE PRECISION,
    fuzzed_lng   DOUBLE PRECISION,
    cell         TEXT,
    last_active  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_profiles_box ON profiles (fuzzed_lat, fuzzed_lng)`,
  `CREATE INDEX IF NOT EXISTS idx_profiles_cell ON profiles (cell)`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender TEXT`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS telegram_username TEXT`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS active_topics JSONB NOT NULL DEFAULT '[]'`,
  `CREATE TABLE IF NOT EXISTS active_searches (
    id               BIGSERIAL PRIMARY KEY,
    initiator_id     TEXT NOT NULL,
    initiator_name   TEXT NOT NULL DEFAULT '',
    initiator_gender TEXT,
    initiator_age    INT,
    topic            TEXT NOT NULL,
    text             TEXT NOT NULL DEFAULT '',
    audience         JSONB NOT NULL DEFAULT '{}',
    init_lat         DOUBLE PRECISION,
    init_lng         DOUBLE PRECISION,
    cell             TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at       TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_active_searches_live ON active_searches (topic, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_active_searches_cell ON active_searches (cell)`,
  `CREATE TABLE IF NOT EXISTS likes (
    liker_id   TEXT NOT NULL,
    target_id  TEXT NOT NULL,
    action     TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (liker_id, target_id)
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id         TEXT PRIMARY KEY,
    user_a     TEXT NOT NULL,
    user_b     TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_matches_a ON matches (user_a)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_b ON matches (user_b)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id         BIGSERIAL PRIMARY KEY,
    match_id   TEXT NOT NULL,
    sender_id  TEXT NOT NULL,
    text       TEXT NOT NULL,
    kind       TEXT NOT NULL DEFAULT 'text',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'text'`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_url TEXT`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS duration_ms INT NOT NULL DEFAULT 0`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_for_all BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_for JSONB NOT NULL DEFAULT '[]'`,
  `CREATE INDEX IF NOT EXISTS idx_messages_match ON messages (match_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS posts (
    id         TEXT PRIMARY KEY,
    author_id  TEXT,
    author     TEXT NOT NULL,
    mood       TEXT,
    text       TEXT NOT NULL,
    place      TEXT,
    likes      INT NOT NULL DEFAULT 0,
    status     TEXT NOT NULL DEFAULT 'approved',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_posts_created ON posts (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS post_comments (
    id         BIGSERIAL PRIMARY KEY,
    post_id    TEXT NOT NULL,
    author_id  TEXT,
    author     TEXT NOT NULL,
    text       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS post_reactions (
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    reaction TEXT NOT NULL DEFAULT 'heart',
    PRIMARY KEY (post_id, user_id)
  )`,
  `ALTER TABLE post_reactions ADD COLUMN IF NOT EXISTS reaction TEXT NOT NULL DEFAULT 'heart'`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id          BIGSERIAL PRIMARY KEY,
    match_id    TEXT NOT NULL,
    reviewer_id TEXT NOT NULL,
    target_id   TEXT NOT NULL,
    tags        JSONB NOT NULL DEFAULT '[]',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (match_id, reviewer_id)
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    id          BIGSERIAL PRIMARY KEY,
    reporter_id TEXT,
    target_id   TEXT NOT NULL,
    reason      TEXT,
    status      TEXT NOT NULL DEFAULT 'open',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS blocks (
    blocker_id TEXT NOT NULL,
    target_id  TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, target_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON blocks (blocker_id)`,
  `CREATE INDEX IF NOT EXISTS idx_blocks_target ON blocks (target_id)`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT ''`,
  // Локальные комменты (посты ленты) привязаны к гео-ячейке/теме и имеют TTL.
  `ALTER TABLE posts ADD COLUMN IF NOT EXISTS topic TEXT`,
  `ALTER TABLE posts ADD COLUMN IF NOT EXISTS cell TEXT`,
  `ALTER TABLE posts ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ`,
  `CREATE INDEX IF NOT EXISTS idx_posts_cell ON posts (cell)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_expires ON posts (expires_at)`,
  // Партнёрка: связь реферер->приглашённый (БЫЛА ПРОПУЩЕНА — роут /api/referral её использует).
  `CREATE TABLE IF NOT EXISTS referrals (
    referrer_id  TEXT NOT NULL,
    invitee_id   TEXT NOT NULL,
    code         TEXT,
    activated    BOOLEAN NOT NULL DEFAULT false,
    activated_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (invitee_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals (referrer_id)`,
  // Награды рефералки начисляются в profiles.earned_rewinds (КОЛОНКА БЫЛА ПРОПУЩЕНА).
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS earned_rewinds INT NOT NULL DEFAULT 0`,
  // Срок премиума (раньше был только булев is_premium без срока окончания).
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ`,
  // Платежи (Telegram Stars / Stripe). Идемпотентность по provider_payment_id.
  `CREATE TABLE IF NOT EXISTS payments (
    id                  TEXT PRIMARY KEY,
    user_id             TEXT NOT NULL,
    plan                TEXT NOT NULL,
    amount_stars        INT NOT NULL DEFAULT 0,
    status              TEXT NOT NULL DEFAULT 'pending',
    provider_payment_id TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at             TIMESTAMPTZ
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider ON payments (provider_payment_id) WHERE provider_payment_id IS NOT NULL`,
  // Начисленная комиссия партнёрки на реальные покупки (2 уровня).
  `CREATE TABLE IF NOT EXISTS commissions (
    id                BIGSERIAL PRIMARY KEY,
    payer_id          TEXT NOT NULL,
    beneficiary_id    TEXT NOT NULL,
    tier              INT NOT NULL,
    rate              DOUBLE PRECISION NOT NULL,
    amount_stars      DOUBLE PRECISION NOT NULL,
    source_payment_id TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_commissions_beneficiary ON commissions (beneficiary_id)`,
  // Выплаты партнёрам через ЮKassa Payouts API. Статус комиссии и привязка к выплате.
  `ALTER TABLE commissions ADD COLUMN IF NOT EXISTS paid BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE commissions ADD COLUMN IF NOT EXISTS payout_id TEXT`,
  `CREATE INDEX IF NOT EXISTS idx_commissions_unpaid ON commissions (beneficiary_id) WHERE paid = false`,
  // Сохранённые реквизиты получателя (НЕ храним PAN — только СБП phone+bank_id или синоним карты).
  `CREATE TABLE IF NOT EXISTS payout_methods (
    user_id        TEXT PRIMARY KEY,
    type           TEXT NOT NULL,
    phone          TEXT,
    bank_id        TEXT,
    card_synonym   TEXT,
    account_number TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Реестр выплат. Идемпотентность по idempotence_key.
  `CREATE TABLE IF NOT EXISTS payouts (
    id              TEXT PRIMARY KEY,
    beneficiary_id  TEXT NOT NULL,
    amount_rub      DOUBLE PRECISION NOT NULL,
    amount_stars    DOUBLE PRECISION NOT NULL DEFAULT 0,
    status          TEXT NOT NULL DEFAULT 'pending',
    idempotence_key TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at         TIMESTAMPTZ
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_payouts_idemp ON payouts (idempotence_key) WHERE idempotence_key IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_payouts_beneficiary ON payouts (beneficiary_id)`,
  // v14: самозанятость партнёра + согласия (ToS/Privacy/Partner) с версиями и датами.
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS partner_self_employed BOOLEAN`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS partner_agreement_at TIMESTAMPTZ`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS tos_accepted_at TIMESTAMPTZ`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ`,
  // Журнал принятых согласий (для доказуемости по 152-ФЗ): кто, какой документ, версия, когда.
  `CREATE TABLE IF NOT EXISTS consents (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    doc_key     TEXT NOT NULL,
    version     TEXT NOT NULL,
    scope       TEXT NOT NULL DEFAULT 'signup',
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_consents_user ON consents (user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_consents_uniq ON consents (user_id, doc_key, version)`,
  // v15: несколько фото на профиле (массив URL). Первые 3 видны бесплатно, остальные под гейтом.
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]'`,
  // v24: ответы на вопросы совместимости (Duolicious-style) { qid: { choice, importance } }.
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '{}'`,
  // Анти-«бан-бомбинг»: один репортёр на одну цель = одна ОТКРЫТАЯ жалоба.
  // Частичный уникальный индекс (только status='open') — повтор не плодит дубли,
  // но после resolve пользователь может пожаловаться снова при новом инциденте.
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_open_uniq ON reports (reporter_id, target_id) WHERE status = 'open'`,
  // Баны (персистентные + временные). until=NULL => перманентный.
  `CREATE TABLE IF NOT EXISTS bans (
    user_id    TEXT PRIMARY KEY,
    reason     TEXT,
    by_admin   TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    until      TIMESTAMPTZ
  )`,
];

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return Response.json(
      {
        error: "Нет DATABASE_URL — подключите Neon Postgres в Secrets проекта.",
      },
      { status: 500 },
    );
  }
  try {
    for (const stmt of DDL) {
      await sql.query(stmt);
    }

    // Сид профилей (фаззим координаты один раз, точные не храним как публичные).
    for (const u of SEED_USERS) {
      const f = planarLaplace(u.trueLat, u.trueLng, 0.005);
      const cell = latLngToCell(f.lat, f.lng);
      await sql`INSERT INTO profiles
        (id, name, age, topic, interests, status, trust_level, verified, gradient,
         telegram_username, true_lat, true_lng, fuzzed_lat, fuzzed_lng, cell, last_active)
        VALUES (${u.id}, ${u.name}, ${u.age}, ${u.topic},
          ${JSON.stringify(u.interests)}::jsonb, ${u.status}, ${u.trustLevel},
          ${u.verified}, ${JSON.stringify(u.gradient)}::jsonb,
          ${u.telegramUsername ?? null},
          ${u.trueLat}, ${u.trueLng}, ${f.lat}, ${f.lng}, ${cell},
          to_timestamp(${u.lastActive / 1000}))
        ON CONFLICT (id) DO NOTHING`;
    }

    // Сид ленты — только если постов ещё нет (чтобы не плодить дубли комментариев).
    const existing = await sql`SELECT count(*)::int AS n FROM posts`;
    if (existing[0].n === 0) {
      for (const p of SEED_POSTS) {
        const author = SEED_USERS.find((u) => u.name === p.author);
        await sql`INSERT INTO posts (id, author_id, author, mood, text, place, likes, status)
          VALUES (${p.id}, ${author?.id ?? null}, ${p.author}, ${p.mood}, ${p.text},
            ${p.place}, ${p.likes}, 'approved')
          ON CONFLICT (id) DO NOTHING`;
        for (const c of p.comments || []) {
          await sql`INSERT INTO post_comments (post_id, author, text)
            VALUES (${p.id}, ${c.a}, ${c.t})`;
        }
      }
    }

    const cnt = await sql`SELECT count(*)::int AS n FROM profiles`;
    return Response.json({ ok: true, profiles: cnt[0].n });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
