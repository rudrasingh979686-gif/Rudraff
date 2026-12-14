import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'money_earning.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    fullName TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    mobile TEXT UNIQUE NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    availableCoins INTEGER NOT NULL DEFAULT 0,
    pendingCoins INTEGER NOT NULL DEFAULT 0,
    totalEarnedCoins INTEGER NOT NULL DEFAULT 0,
    totalEarnedInr REAL NOT NULL DEFAULT 0,
    riskScore INTEGER NOT NULL DEFAULT 0,
    upiId TEXT NOT NULL DEFAULT '',
    bankHolder TEXT NOT NULL DEFAULT '',
    bankAccount TEXT NOT NULL DEFAULT '',
    bankIfsc TEXT NOT NULL DEFAULT '',
    adsWatchedToday INTEGER NOT NULL DEFAULT 0,
    lastAdDate TEXT NOT NULL DEFAULT '',
    lastAdCompletedAt INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ad_campaigns (
    id TEXT PRIMARY KEY,
    adUnitId TEXT NOT NULL,
    network TEXT NOT NULL,
    title TEXT NOT NULL,
    advertiser TEXT NOT NULL,
    category TEXT NOT NULL,
    durationSec INTEGER NOT NULL,
    estEcpmInr REAL NOT NULL,
    estCoinRange TEXT NOT NULL,
    bannerImage TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS ad_sessions (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    campaignId TEXT NOT NULL,
    nonce TEXT NOT NULL,
    deviceHash TEXT NOT NULL,
    minDurationSec INTEGER NOT NULL,
    startedAtMs INTEGER NOT NULL,
    completedAtMs INTEGER,
    status TEXT NOT NULL DEFAULT 'started',
    clickedAd INTEGER NOT NULL DEFAULT 0,
    grossRevenueInr REAL NOT NULL DEFAULT 0,
    netRevenueInr REAL NOT NULL DEFAULT 0,
    userShareInr REAL NOT NULL DEFAULT 0,
    ownerShareInr REAL NOT NULL DEFAULT 0,
    coinsAwarded INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (userId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS revenue_ledger (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    sessionId TEXT,
    adUnitId TEXT NOT NULL,
    advertiser TEXT NOT NULL,
    grossRevenueInr REAL NOT NULL,
    netRevenueInr REAL NOT NULL,
    userShareInr REAL NOT NULL,
    ownerShareInr REAL NOT NULL,
    coinsCredited INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    createdAt TEXT NOT NULL,
    settledAtMs INTEGER,
    FOREIGN KEY (userId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS withdrawals (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    method TEXT NOT NULL,
    coinsAmount INTEGER NOT NULL,
    inrAmount REAL NOT NULL,
    destinationMasked TEXT NOT NULL,
    destinationFull TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    utrReference TEXT NOT NULL DEFAULT '',
    adminNote TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    processedAt TEXT,
    FOREIGN KEY (userId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS fraud_alerts (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    eventType TEXT NOT NULL,
    severity TEXT NOT NULL,
    details TEXT NOT NULL,
    ipAddress TEXT NOT NULL DEFAULT '',
    resolved INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS quiz_challenges (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    prompt TEXT NOT NULL,
    expectedAnswer INTEGER NOT NULL,
    optionsJson TEXT NOT NULL,
    answered INTEGER NOT NULL DEFAULT 0,
    isCorrect INTEGER NOT NULL DEFAULT 0,
    expiresAtMs INTEGER NOT NULL,
    createdAt TEXT NOT NULL,
    FOREIGN KEY (userId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const defaultSettings: Array<[string, string]> = [
  ['minWithdrawalCoins', '500'],
  ['dailyAdLimit', '15'],
  ['cooldownSeconds', '15'],
  ['coinsPerInr', '100'],
  ['admobMode', 'test_ssv'],
  ['admobAppId', ''],
  ['adminEmail', ''],
  ['adminPasswordHash', ''],
];

const insertSettingStmt = db.prepare(
  'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
);
for (const [k, v] of defaultSettings) {
  insertSettingStmt.run(k, v);
}

const campaignCountRow = db
  .prepare('SELECT COUNT(*) as count FROM ad_campaigns')
  .get() as { count: number };

if (campaignCountRow.count === 0) {
  const insertCampaign = db.prepare(`
    INSERT INTO ad_campaigns (
      id, adUnitId, network, title, advertiser, category, durationSec, estEcpmInr, estCoinRange, bannerImage, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertCampaign.run(
    'camp_esports_audio',
    'ca-app-pub-3940256099942544/5224354917',
    'Google AdMob',
    'Pro Wireless Audio Launch',
    'VoltGear Acoustics',
    'Gaming Hardware',
    15,
    380.0,
    '12 – 28 Coins (Variable)',
    '/src/assets/images/ad_campaign_tech_1797228396090.jpg',
    1
  );

  insertCampaign.run(
    'camp_fintech_card',
    'ca-app-pub-3940256099942544/5224354917',
    'Google AdMob',
    'Obsidian Metal Card Spotlight',
    'AuraPay India',
    'FinTech',
    18,
    460.0,
    '16 – 34 Coins (Variable)',
    '/src/assets/images/ad_campaign_fintech_1797228395864.jpg',
    1
  );

  insertCampaign.run(
    'camp_vault_arena',
    'ca-app-pub-3940256099942544/5224354917',
    'Google AdMob',
    'Arena Season Pass Trailer',
    'Apex Mobile Studios',
    'Esports',
    20,
    410.0,
    '14 – 30 Coins (Variable)',
    '/src/assets/images/hero_vault_arena_1797228394858.jpg',
    1
  );

  insertCampaign.run(
    'camp_cloud_backup',
    'ca-app-pub-3940256099942544/5224354917',
    'Google AdMob',
    'Encrypted Mobile Cloud Vault',
    'ShieldSync',
    'Security App',
    15,
    320.0,
    '10 – 22 Coins (Variable)',
    '/src/assets/images/ad_campaign_tech_1797228396090.jpg',
    1
  );
}

export function getSetting(key: string, fallback = ''): string {
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

export function getPlatformSettings() {
  return {
    minWithdrawalCoins: Math.max(100, Number(getSetting('minWithdrawalCoins', '500')) || 500),
    dailyAdLimit: Math.max(1, Number(getSetting('dailyAdLimit', '15')) || 15),
    cooldownSeconds: Math.max(5, Number(getSetting('cooldownSeconds', '15')) || 15),
    coinsPerInr: Math.max(10, Number(getSetting('coinsPerInr', '100')) || 100),
    admobMode: getSetting('admobMode', 'test_ssv'),
    admobAppId: getSetting('admobAppId', ''),
  };
}
