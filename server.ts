import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import { db, getPlatformSettings, getSetting, setSetting } from './server/db.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
  status: 'active' | 'flagged' | 'suspended';
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(payload: { uid: string; role: 'user' | 'admin' }): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): { uid: string; role: 'user' | 'admin'; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      uid?: string;
      role?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return {
      uid: parsed.uid,
      role: parsed.role === 'admin' ? 'admin' : 'user',
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function maskUpi(upi: string): string {
  const [handle, domain] = upi.split('@');
  if (!handle || !domain) return '****';
  const visible = handle.slice(0, Math.min(2, handle.length));
  return `${visible}***@${domain}`;
}

function maskBank(holder: string, account: string, ifsc: string): string {
  const tail = account.slice(-4);
  return `${holder.split(' ')[0] || 'Acct'} · ****${tail} (${ifsc})`;
}

function settleEligiblePendingRewards(userId: string): void {
  const user = db
    .prepare('SELECT id, riskScore, status FROM users WHERE id = ?')
    .get(userId) as { id: string; riskScore: number; status: string } | undefined;
  if (!user || user.status === 'suspended' || user.riskScore >= 50) return;

  const cutoffMs = Date.now() - 8000;
  const pendingRows = db
    .prepare(
      `SELECT id, coinsCredited, userShareInr FROM revenue_ledger
       WHERE userId = ? AND status = 'pending' AND settledAtMs IS NOT NULL AND settledAtMs <= ?`
    )
    .all(userId, cutoffMs) as Array<{ id: string; coinsCredited: number; userShareInr: number }>;

  if (pendingRows.length === 0) return;

  db.exec('BEGIN IMMEDIATE;');
  try {
    let coinsToRelease = 0;
    let inrToRelease = 0;
    const markVerified = db.prepare(
      `UPDATE revenue_ledger SET status = 'verified' WHERE id = ? AND status = 'pending'`
    );
    for (const row of pendingRows) {
      const res = markVerified.run(row.id);
      if (res.changes > 0) {
        coinsToRelease += row.coinsCredited;
        inrToRelease += row.userShareInr;
      }
    }
    if (coinsToRelease > 0) {
      db.prepare(
        `UPDATE users
         SET pendingCoins = MAX(0, pendingCoins - ?),
             availableCoins = availableCoins + ?,
             totalEarnedCoins = totalEarnedCoins + ?,
             totalEarnedInr = ROUND(totalEarnedInr + ?, 4)
         WHERE id = ?`
      ).run(coinsToRelease, coinsToRelease, coinsToRelease, inrToRelease, userId);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function recordFraudAlert(
  userId: string,
  eventType: string,
  severity: 'low' | 'medium' | 'high',
  details: string,
  ipAddress: string,
  riskIncrement: number
): void {
  const alertId = `frd_${crypto.randomBytes(8).toString('hex')}`;
  db.prepare(
    `INSERT INTO fraud_alerts (id, userId, eventType, severity, details, ipAddress, resolved, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(alertId, userId, eventType, severity, details, ipAddress, new Date().toISOString());

  db.prepare(
    `UPDATE users
     SET riskScore = MIN(100, riskScore + ?),
         status = CASE
           WHEN riskScore + ? >= 85 THEN 'suspended'
           WHEN riskScore + ? >= 45 AND status = 'active' THEN 'flagged'
           ELSE status
         END
     WHERE id = ?`
  ).run(riskIncrement, riskIncrement, riskIncrement, userId);
}

function formatUserProfile(userRow: Record<string, unknown>) {
  const settings = getPlatformSettings();
  const today = todayKey();
  const adsWatchedToday =
    userRow.lastAdDate === today ? Number(userRow.adsWatchedToday || 0) : 0;
  const lastCompleted = Number(userRow.lastAdCompletedAt || 0);
  const elapsedSec = Math.floor((Date.now() - lastCompleted) / 1000);
  const cooldownRemainingSec =
    lastCompleted > 0 && elapsedSec < settings.cooldownSeconds
      ? settings.cooldownSeconds - elapsedSec
      : 0;

  return {
    id: String(userRow.id),
    fullName: String(userRow.fullName),
    email: String(userRow.email),
    mobile: String(userRow.mobile),
    role: userRow.role === 'admin' ? 'admin' : 'user',
    status: (userRow.status as 'active' | 'flagged' | 'suspended') || 'active',
    availableCoins: Number(userRow.availableCoins || 0),
    pendingCoins: Number(userRow.pendingCoins || 0),
    totalEarnedCoins: Number(userRow.totalEarnedCoins || 0),
    totalEarnedInr: round2(Number(userRow.totalEarnedInr || 0)),
    riskScore: Number(userRow.riskScore || 0),
    upiId: String(userRow.upiId || ''),
    bankHolder: String(userRow.bankHolder || ''),
    bankAccount: String(userRow.bankAccount || ''),
    bankIfsc: String(userRow.bankIfsc || ''),
    adsWatchedToday,
    dailyAdLimit: settings.dailyAdLimit,
    cooldownRemainingSec,
    createdAt: String(userRow.createdAt),
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const verified = verifyToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  const row = db
    .prepare('SELECT id, email, role, status FROM users WHERE id = ?')
    .get(verified.uid) as { id: string; email: string; role: 'user' | 'admin'; status: 'active' | 'flagged' | 'suspended' } | undefined;

  if (!row) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (row.status === 'suspended') {
    res.status(403).json({ error: 'Account suspended pending fraud review.' });
    return;
  }
  req.user = row;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges required.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const appOrigin = process.env.APP_URL ? process.env.APP_URL.replace(/\/+$/, '') : '';
    const allowedOrigins = new Set([
      'https://localhost',
      'http://localhost',
      'capacitor://localhost',
      ...(appOrigin ? [appOrigin] : []),
    ]);
    if (origin && (allowedOrigins.has(origin) || origin.endsWith('.run.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/public/summary', (_req, res) => {
    const settings = getPlatformSettings();
    const stats = db
      .prepare(
        `SELECT
           COUNT(*) as verifiedCount,
           COALESCE(SUM(netRevenueInr), 0) as totalNetInr,
           COALESCE(SUM(userShareInr), 0) as totalUserInr,
           COALESCE(SUM(ownerShareInr), 0) as totalOwnerInr
         FROM revenue_ledger WHERE status != 'revoked'`
      )
      .get() as {
      verifiedCount: number;
      totalNetInr: number;
      totalUserInr: number;
      totalOwnerInr: number;
    };
    const campaigns = db
      .prepare('SELECT * FROM ad_campaigns WHERE active = 1')
      .all() as Array<Record<string, unknown>>;

    res.json({
      settings,
      transparency: {
        totalVerifiedImpressions: Number(stats.verifiedCount || 0),
        totalNetRevenueInr: round2(Number(stats.totalNetInr || 0)),
        userSharePoolInr: round2(Number(stats.totalUserInr || 0)),
        ownerSharePoolInr: round2(Number(stats.totalOwnerInr || 0)),
      },
      campaigns: campaigns.map((c) => ({
        ...c,
        active: Boolean(c.active),
      })),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const mobileRaw = typeof body.mobile === 'string' ? body.mobile.replace(/\D/g, '') : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Enter your full name (2–80 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (mobileRaw.length < 10 || mobileRaw.length > 15) {
      res.status(400).json({ error: 'Enter a valid 10-to-15 digit mobile number.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE email = ? OR mobile = ?')
      .get(email, mobileRaw);
    if (existing) {
      res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
      return;
    }

    const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users (
        id, fullName, email, mobile, passwordHash, role, status, createdAt
      ) VALUES (?, ?, ?, ?, ?, 'user', 'active', ?)`
    ).run(id, fullName, email, mobileRaw, passwordHash, nowIso);

    const userRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(id) as Record<string, unknown>;
    const token = signToken({ uid: id, role: 'user' });
    res.status(201).json({ token, user: formatUserProfile(userRow) });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const identifier =
      typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email or mobile number and password are required.' });
      return;
    }

    const mobileDigits = identifier.replace(/\D/g, '');
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ? OR (mobile = ? AND length(?) >= 10)')
      .get(identifier, mobileDigits, mobileDigits) as Record<string, unknown> | undefined;

    if (!userRow || !verifyPassword(password, String(userRow.passwordHash))) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (userRow.status === 'suspended') {
      res.status(403).json({ error: 'Account suspended due to policy or fraud violation.' });
      return;
    }

    settleEligiblePendingRewards(String(userRow.id));
    const refreshed = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(String(userRow.id)) as Record<string, unknown>;
    const role = refreshed.role === 'admin' ? 'admin' : 'user';
    const token = signToken({ uid: String(refreshed.id), role });
    res.json({ token, user: formatUserProfile(refreshed) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    settleEligiblePendingRewards(req.user!.id);
    const userRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    res.json({ user: formatUserProfile(userRow) });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const upiId = typeof body.upiId === 'string' ? body.upiId.trim() : '';
    const bankHolder = typeof body.bankHolder === 'string' ? body.bankHolder.trim() : '';
    const bankAccount =
      typeof body.bankAccount === 'string' ? body.bankAccount.replace(/\s+/g, '') : '';
    const bankIfsc =
      typeof body.bankIfsc === 'string' ? body.bankIfsc.trim().toUpperCase() : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Full name must be 2–80 characters.' });
      return;
    }
    if (upiId && !/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,32}$/.test(upiId)) {
      res.status(400).json({ error: 'Invalid UPI ID format (e.g. name@okaxis).' });
      return;
    }
    if (bankAccount && !/^\d{9,18}$/.test(bankAccount)) {
      res.status(400).json({ error: 'Bank account number must be 9–18 digits.' });
      return;
    }
    if (bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc)) {
      res.status(400).json({ error: 'Invalid IFSC code (e.g. HDFC0001234).' });
      return;
    }

    db.prepare(
      `UPDATE users
       SET fullName = ?, upiId = ?, bankHolder = ?, bankAccount = ?, bankIfsc = ?
       WHERE id = ?`
    ).run(fullName, upiId, bankHolder, bankAccount, bankIfsc, req.user!.id);

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    res.json({ user: formatUserProfile(updated) });
  });

  app.get('/api/ads/campaigns', requireAuth, (req: AuthedRequest, res) => {
    settleEligiblePendingRewards(req.user!.id);
    const settings = getPlatformSettings();
    const userRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    const campaigns = db
      .prepare('SELECT * FROM ad_campaigns WHERE active = 1')
      .all() as Array<Record<string, unknown>>;

    res.json({
      user: formatUserProfile(userRow),
      settings,
      campaigns: campaigns.map((c) => ({
        ...c,
        active: Boolean(c.active),
      })),
    });
  });

  app.post('/api/ads/start', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const campaignId = typeof body.campaignId === 'string' ? body.campaignId.trim() : '';
    const deviceFingerprint =
      typeof body.deviceFingerprint === 'string' ? body.deviceFingerprint.slice(0, 128) : 'web-mobile';

    const campaign = db
      .prepare('SELECT * FROM ad_campaigns WHERE id = ? AND active = 1')
      .get(campaignId) as Record<string, unknown> | undefined;
    if (!campaign) {
      res.status(404).json({ error: 'Rewarded ad placement is unavailable.' });
      return;
    }

    const settings = getPlatformSettings();
    const user = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    const today = todayKey();
    const watchedToday = user.lastAdDate === today ? Number(user.adsWatchedToday || 0) : 0;

    if (watchedToday >= settings.dailyAdLimit) {
      res.status(429).json({
        error: `Daily limit of ${settings.dailyAdLimit} rewarded ads reached. Come back tomorrow.`,
      });
      return;
    }

    const nowMs = Date.now();
    const lastCompleted = Number(user.lastAdCompletedAt || 0);
    if (lastCompleted > 0 && nowMs - lastCompleted < settings.cooldownSeconds * 1000) {
      const waitSec = Math.ceil(
        (settings.cooldownSeconds * 1000 - (nowMs - lastCompleted)) / 1000
      );
      recordFraudAlert(
        req.user!.id,
        'COOLDOWN_BYPASS_ATTEMPT',
        'medium',
        `User attempted to start an ad ${waitSec}s before cooldown elapsed.`,
        req.ip || '',
        12
      );
      res.status(429).json({
        error: `Please wait ${waitSec}s before watching the next rewarded ad.`,
      });
      return;
    }

    const activeSession = db
      .prepare(
        `SELECT id, startedAtMs FROM ad_sessions
         WHERE userId = ? AND status = 'started' AND startedAtMs > ?`
      )
      .get(req.user!.id, nowMs - 120000) as { id: string; startedAtMs: number } | undefined;

    if (activeSession) {
      db.prepare(`UPDATE ad_sessions SET status = 'rejected' WHERE id = ?`).run(activeSession.id);
      recordFraudAlert(
        req.user!.id,
        'CONCURRENT_SESSION_ABUSE',
        'medium',
        `Parallel ad session detected (${activeSession.id} replaced).`,
        req.ip || '',
        15
      );
    }

    const sessionId = `adsess_${crypto.randomBytes(10).toString('hex')}`;
    const nonce = crypto.randomBytes(24).toString('hex');
    const deviceHash = crypto
      .createHash('sha256')
      .update(`${req.user!.id}:${deviceFingerprint}`)
      .digest('hex')
      .slice(0, 24);
    const minDurationSec = Number(campaign.durationSec || 15);

    db.prepare(
      `INSERT INTO ad_sessions (
        id, userId, campaignId, nonce, deviceHash, minDurationSec, startedAtMs, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'started')`
    ).run(sessionId, req.user!.id, campaignId, nonce, deviceHash, minDurationSec, nowMs);

    res.json({
      sessionId,
      nonce,
      minDurationSec,
      startedAtMs: nowMs,
      campaign: {
        ...campaign,
        active: Boolean(campaign.active),
      },
    });
  });

  app.post('/api/ads/complete', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : '';
    const clickedAd = Boolean(body.clickedAd);
    const visibilityInterrupted = Boolean(body.visibilityInterrupted);

    if (!sessionId || !nonce) {
      res.status(400).json({ error: 'Missing ad verification token.' });
      return;
    }

    const session = db
      .prepare('SELECT * FROM ad_sessions WHERE id = ? AND userId = ?')
      .get(sessionId, req.user!.id) as Record<string, unknown> | undefined;

    if (!session) {
      recordFraudAlert(
        req.user!.id,
        'FORGED_AD_SESSION',
        'high',
        `Unknown ad session ID submitted: ${sessionId}`,
        req.ip || '',
        30
      );
      res.status(404).json({ error: 'Verification session not found.' });
      return;
    }

    if (session.status !== 'started') {
      recordFraudAlert(
        req.user!.id,
        'DUPLICATE_REWARD_REPLAY',
        'high',
        `Replay attempt on already closed ad session ${sessionId}.`,
        req.ip || '',
        25
      );
      res.status(409).json({ error: 'Reward already processed or expired for this session.' });
      return;
    }

    if (!safeEqualStrings(nonce, String(session.nonce))) {
      db.prepare(`UPDATE ad_sessions SET status = 'rejected' WHERE id = ?`).run(sessionId);
      recordFraudAlert(
        req.user!.id,
        'INVALID_NONCE_SPOOF',
        'high',
        `Cryptographic nonce mismatch on session ${sessionId}.`,
        req.ip || '',
        30
      );
      res.status(403).json({ error: 'Invalid verification signature.' });
      return;
    }

    const nowMs = Date.now();
    const minDurationMs = Number(session.minDurationSec) * 1000;
    const elapsedMs = nowMs - Number(session.startedAtMs);

    if (elapsedMs < minDurationMs - 500) {
      db.prepare(
        `UPDATE ad_sessions SET status = 'rejected', completedAtMs = ? WHERE id = ?`
      ).run(nowMs, sessionId);
      recordFraudAlert(
        req.user!.id,
        'EARLY_COMPLETION_BOT',
        'high',
        `Ad claim submitted after ${Math.round(elapsedMs / 1000)}s (required ${session.minDurationSec}s).`,
        req.ip || '',
        25
      );
      res.status(400).json({
        error: 'Incomplete ad view detected. Rewards require full video completion.',
      });
      return;
    }

    if (visibilityInterrupted) {
      db.prepare(
        `UPDATE ad_sessions SET status = 'rejected', completedAtMs = ? WHERE id = ?`
      ).run(nowMs, sessionId);
      res.status(400).json({
        error: 'Ad playback was backgrounded before completion. Keep the ad visible to earn.',
      });
      return;
    }

    const campaign = db
      .prepare('SELECT * FROM ad_campaigns WHERE id = ?')
      .get(String(session.campaignId)) as Record<string, unknown>;
    const settings = getPlatformSettings();

    // Variable dynamic net ad revenue (never promises fixed reward per ad)
    const varianceFactor = 0.72 + crypto.randomInt(0, 560) / 1000; // 0.72 to 1.28
    const grossRevenueInr = round4((Number(campaign.estEcpmInr) * varianceFactor) / 1000);
    const netRevenueInr = round4(grossRevenueInr * 0.85);
    const userShareInr = round4(netRevenueInr * 0.5);
    const ownerShareInr = round4(netRevenueInr - userShareInr);
    const coinsAwarded = Math.max(1, Math.round(userShareInr * settings.coinsPerInr));

    const today = todayKey();
    const ledgerId = `led_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      const claimRes = db
        .prepare(
          `UPDATE ad_sessions
           SET status = 'pending_review',
               completedAtMs = ?,
               clickedAd = ?,
               grossRevenueInr = ?,
               netRevenueInr = ?,
               userShareInr = ?,
               ownerShareInr = ?,
               coinsAwarded = ?
           WHERE id = ? AND status = 'started'`
        )
        .run(
          nowMs,
          clickedAd ? 1 : 0,
          grossRevenueInr,
          netRevenueInr,
          userShareInr,
          ownerShareInr,
          coinsAwarded,
          sessionId
        );

      if (claimRes.changes === 0) {
        db.exec('ROLLBACK;');
        res.status(409).json({ error: 'Duplicate claim blocked.' });
        return;
      }

      db.prepare(
        `INSERT INTO revenue_ledger (
          id, userId, sessionId, adUnitId, advertiser, grossRevenueInr, netRevenueInr,
          userShareInr, ownerShareInr, coinsCredited, status, createdAt, settledAtMs
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      ).run(
        ledgerId,
        req.user!.id,
        sessionId,
        String(campaign.adUnitId),
        String(campaign.advertiser),
        grossRevenueInr,
        netRevenueInr,
        userShareInr,
        ownerShareInr,
        coinsAwarded,
        nowIso,
        nowMs
      );

      db.prepare(
        `UPDATE users
         SET pendingCoins = pendingCoins + ?,
             adsWatchedToday = CASE WHEN lastAdDate = ? THEN adsWatchedToday + 1 ELSE 1 END,
             lastAdDate = ?,
             lastAdCompletedAt = ?
         WHERE id = ?`
      ).run(coinsAwarded, today, today, nowMs, req.user!.id);

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({
      status: 'pending',
      coinsAwarded,
      grossRevenueInr,
      netRevenueInr,
      userShareInr,
      ownerShareInr,
      adUnitId: String(campaign.adUnitId),
      message: clickedAd
        ? 'Ad view verified. Note: Ad clicks never grant extra coins—reward reflects your 50% share of completed view net revenue.'
        : 'Rewarded view verified! Coins entered SSV confirmation and clear to your Available Balance shortly.',
    });
  });

  app.post('/api/quiz/next', requireAuth, (req: AuthedRequest, res) => {
    const opIndex = crypto.randomInt(0, 4);
    let a = 0;
    let b = 0;
    let expectedAnswer = 0;
    let prompt = '';

    if (opIndex === 0) {
      a = crypto.randomInt(2, 50);
      b = crypto.randomInt(2, 50);
      expectedAnswer = a + b;
      prompt = `${a} + ${b} = ?`;
    } else if (opIndex === 1) {
      b = crypto.randomInt(2, 35);
      a = b + crypto.randomInt(3, 50);
      expectedAnswer = a - b;
      prompt = `${a} - ${b} = ?`;
    } else if (opIndex === 2) {
      a = crypto.randomInt(2, 14);
      b = crypto.randomInt(2, 12);
      expectedAnswer = a * b;
      prompt = `${a} × ${b} = ?`;
    } else {
      b = crypto.randomInt(2, 12);
      expectedAnswer = crypto.randomInt(2, 15);
      a = b * expectedAnswer;
      prompt = `${a} ÷ ${b} = ?`;
    }

    const optionSet = new Set<number>([expectedAnswer]);
    while (optionSet.size < 4) {
      const delta = crypto.randomInt(-8, 9);
      if (delta === 0) continue;
      const candidate = expectedAnswer + delta;
      if (candidate >= 0) {
        optionSet.add(candidate);
      }
    }
    const options = Array.from(optionSet);
    for (let i = options.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = options[i];
      options[i] = options[j];
      options[j] = tmp;
    }

    const questionId = `quiz_${crypto.randomBytes(8).toString('hex')}`;
    const expiresAtMs = Date.now() + 1000 * 60 * 5;
    db.prepare(
      `INSERT INTO quiz_challenges (id, userId, prompt, expectedAnswer, optionsJson, answered, isCorrect, expiresAtMs, createdAt)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      questionId,
      req.user!.id,
      prompt,
      expectedAnswer,
      JSON.stringify(options),
      expiresAtMs,
      new Date().toISOString()
    );

    const stats = db
      .prepare(
        `SELECT
           COUNT(*) as totalAttempts,
           SUM(CASE WHEN isCorrect = 1 THEN 1 ELSE 0 END) as correctCount
         FROM quiz_challenges
         WHERE userId = ? AND answered = 1`
      )
      .get(req.user!.id) as { totalAttempts: number; correctCount: number };

    res.json({
      questionId,
      prompt,
      options,
      stats: {
        correctCount: Number(stats.correctCount || 0),
        totalAttempts: Number(stats.totalAttempts || 0),
      },
    });
  });

  app.post('/api/quiz/submit', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
    const selectedOption = Number(body.selectedOption);

    if (!questionId || !Number.isFinite(selectedOption)) {
      res.status(400).json({ error: 'Invalid quiz submission.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM quiz_challenges WHERE id = ? AND userId = ?')
      .get(questionId, req.user!.id) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Quiz question not found.' });
      return;
    }
    if (Number(row.answered) === 1) {
      res.status(409).json({ error: 'This question was already answered. Load a new question.' });
      return;
    }
    if (Date.now() > Number(row.expiresAtMs)) {
      res.status(410).json({ error: 'Question expired. Load a new question.' });
      return;
    }

    const expectedAnswer = Number(row.expectedAnswer);
    const correct = selectedOption === expectedAnswer;

    const updateRes = db
      .prepare(
        `UPDATE quiz_challenges SET answered = 1, isCorrect = ? WHERE id = ? AND userId = ? AND answered = 0`
      )
      .run(correct ? 1 : 0, questionId, req.user!.id);

    if (updateRes.changes === 0) {
      res.status(409).json({ error: 'Duplicate quiz submission blocked.' });
      return;
    }

    const settings = getPlatformSettings();
    const userRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    const profile = formatUserProfile(userRow);
    const dailyLimitReached = profile.adsWatchedToday >= settings.dailyAdLimit;
    const cooldownRemainingSec = profile.cooldownRemainingSec;

    const stats = db
      .prepare(
        `SELECT
           COUNT(*) as totalAttempts,
           SUM(CASE WHEN isCorrect = 1 THEN 1 ELSE 0 END) as correctCount
         FROM quiz_challenges
         WHERE userId = ? AND answered = 1`
      )
      .get(req.user!.id) as { totalAttempts: number; correctCount: number };

    let canTriggerAd = false;
    let message = '';

    if (!correct) {
      message = `Wrong answer! Correct answer was ${expectedAnswer}. No ad triggered—try the next question.`;
    } else if (dailyLimitReached) {
      message = `Correct (${expectedAnswer})! However, your daily limit of ${settings.dailyAdLimit} rewarded ads is reached for today.`;
    } else if (cooldownRemainingSec > 0) {
      message = `Correct (${expectedAnswer})! Anti-bot cooldown finishes in ${cooldownRemainingSec}s before launching the ad.`;
    } else {
      canTriggerAd = true;
      message = `Correct (${expectedAnswer})! Launching your eligible rewarded ad now.`;
    }

    res.json({
      correct,
      expectedAnswer,
      canTriggerAd,
      cooldownRemainingSec,
      dailyLimitReached,
      message,
      stats: {
        correctCount: Number(stats.correctCount || 0),
        totalAttempts: Number(stats.totalAttempts || 0),
      },
    });
  });

  app.get('/api/wallet', requireAuth, (req: AuthedRequest, res) => {
    settleEligiblePendingRewards(req.user!.id);
    const userRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    const ledger = db
      .prepare(
        `SELECT id, userId, adUnitId, advertiser, grossRevenueInr, netRevenueInr,
                userShareInr, ownerShareInr, coinsCredited, status, createdAt
         FROM revenue_ledger
         WHERE userId = ?
         ORDER BY createdAt DESC
         LIMIT 50`
      )
      .all(req.user!.id);

    const withdrawals = db
      .prepare(
        `SELECT id, userId, method, coinsAmount, inrAmount, destinationMasked,
                status, utrReference, adminNote, createdAt, processedAt
         FROM withdrawals
         WHERE userId = ?
         ORDER BY createdAt DESC
         LIMIT 50`
      )
      .all(req.user!.id);

    res.json({
      user: formatUserProfile(userRow),
      settings: getPlatformSettings(),
      ledger,
      withdrawals,
    });
  });

  app.post('/api/withdrawals', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const rawMethod = typeof body.method === 'string' ? body.method : '';
    const method =
      rawMethod === 'bank' ||
      rawMethod === 'upi' ||
      rawMethod === 'google_play' ||
      rawMethod === 'flipkart'
        ? rawMethod
        : null;
    const coinsAmount = Math.floor(Number(body.coinsAmount || 0));

    if (!method) {
      res.status(400).json({
        error: 'Choose UPI, Bank Account, Google Play Redeem Code, or Flipkart Gift Card.',
      });
      return;
    }
    if (!Number.isFinite(coinsAmount) || coinsAmount <= 0) {
      res.status(400).json({ error: 'Enter a valid coin amount.' });
      return;
    }

    settleEligiblePendingRewards(req.user!.id);
    const settings = getPlatformSettings();

    if (coinsAmount < settings.minWithdrawalCoins) {
      res.status(400).json({
        error: `Minimum withdrawal limit is ${settings.minWithdrawalCoins} Coins (₹${(
          settings.minWithdrawalCoins / settings.coinsPerInr
        ).toFixed(2)}).`,
      });
      return;
    }

    let destinationMasked = '';
    let destinationFull = '';

    if (method === 'upi') {
      const upiId = typeof body.upiId === 'string' ? body.upiId.trim() : '';
      if (!/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,32}$/.test(upiId)) {
        res.status(400).json({ error: 'Enter a valid UPI ID (e.g. username@okaxis).' });
        return;
      }
      destinationMasked = maskUpi(upiId);
      destinationFull = upiId;
    } else if (method === 'bank') {
      const bankHolder = typeof body.bankHolder === 'string' ? body.bankHolder.trim() : '';
      const bankAccount =
        typeof body.bankAccount === 'string' ? body.bankAccount.replace(/\s+/g, '') : '';
      const bankIfsc =
        typeof body.bankIfsc === 'string' ? body.bankIfsc.trim().toUpperCase() : '';

      if (bankHolder.length < 2 || bankHolder.length > 80) {
        res.status(400).json({ error: 'Enter account holder name.' });
        return;
      }
      if (!/^\d{9,18}$/.test(bankAccount)) {
        res.status(400).json({ error: 'Bank account number must be 9–18 digits.' });
        return;
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc)) {
        res.status(400).json({ error: 'Enter a valid 11-character IFSC code.' });
        return;
      }
      destinationMasked = maskBank(bankHolder, bankAccount, bankIfsc);
      destinationFull = `${bankHolder} | Acct ${bankAccount} | IFSC ${bankIfsc}`;
    } else {
      const deliveryEmail =
        typeof body.deliveryEmail === 'string'
          ? body.deliveryEmail.trim().toLowerCase()
          : req.user!.email;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(deliveryEmail) || deliveryEmail.length > 120) {
        res.status(400).json({ error: 'Enter a valid delivery email address for your gift code.' });
        return;
      }
      const brandLabel = method === 'google_play' ? 'Google Play Code' : 'Flipkart Gift Card';
      destinationMasked = `${brandLabel} · ${maskUpi(deliveryEmail)}`;
      destinationFull = `${brandLabel} → ${deliveryEmail}`;
    }

    const inrAmount = round2(coinsAmount / settings.coinsPerInr);
    const withdrawalId = `wdr_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      const user = db
        .prepare('SELECT availableCoins, status FROM users WHERE id = ?')
        .get(req.user!.id) as { availableCoins: number; status: string } | undefined;

      if (!user || user.status === 'suspended') {
        db.exec('ROLLBACK;');
        res.status(403).json({ error: 'Account unavailable for withdrawals.' });
        return;
      }
      if (user.availableCoins < coinsAmount) {
        db.exec('ROLLBACK;');
        res.status(400).json({ error: 'Insufficient available coins.' });
        return;
      }

      db.prepare('UPDATE users SET availableCoins = availableCoins - ? WHERE id = ?').run(
        coinsAmount,
        req.user!.id
      );

      db.prepare(
        `INSERT INTO withdrawals (
          id, userId, method, coinsAmount, inrAmount, destinationMasked, destinationFull, status, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      ).run(
        withdrawalId,
        req.user!.id,
        method,
        coinsAmount,
        inrAmount,
        destinationMasked,
        destinationFull,
        nowIso
      );

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updatedUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;

    res.status(201).json({
      withdrawalId,
      user: formatUserProfile(updatedUser),
      message: `Withdrawal request of ₹${inrAmount.toFixed(2)} (${coinsAmount} Coins) submitted for admin verification.`,
    });
  });

  // Admin setup & auth routes
  app.get('/api/admin/status', (_req, res) => {
    const envPasscodeConfigured = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
    );
    const storedHash = getSetting('adminPasswordHash', '');
    const adminRow = db
      .prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`)
      .get() as { count: number };

    res.json({
      envPasscodeConfigured,
      isClaimed: envPasscodeConfigured || Boolean(storedHash) || adminRow.count > 0,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    const existingHash = getSetting('adminPasswordHash', '');
    const adminCount = (
      db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`).get() as {
        count: number;
      }
    ).count;

    if (envPasscode || existingHash || adminCount > 0) {
      res.status(403).json({ error: 'Admin access has already been configured.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : 'App Owner';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const mobile =
      typeof body.mobile === 'string' && body.mobile.replace(/\D/g, '').length >= 10
        ? body.mobile.replace(/\D/g, '')
        : '9999999999';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid admin email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }

    const hashed = hashPassword(password);
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      const existingUser = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(email) as { id: string } | undefined;

      let adminId: string;
      if (existingUser) {
        adminId = existingUser.id;
        db.prepare(`UPDATE users SET role = 'admin', passwordHash = ? WHERE id = ?`).run(
          hashed,
          adminId
        );
      } else {
        adminId = `adm_${crypto.randomBytes(8).toString('hex')}`;
        db.prepare(
          `INSERT INTO users (id, fullName, email, mobile, passwordHash, role, status, createdAt)
           VALUES (?, ?, ?, ?, ?, 'admin', 'active', ?)`
        ).run(adminId, fullName || 'App Owner', email, mobile, hashed, nowIso);
      }

      setSetting('adminEmail', email);
      setSetting('adminPasswordHash', hashed);
      db.exec('COMMIT;');

      const adminRow = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(adminId) as Record<string, unknown>;
      const token = signToken({ uid: adminId, role: 'admin' });
      res.status(201).json({ token, user: formatUserProfile(adminRow) });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  });

  app.post('/api/admin/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Admin credentials are required.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    if (envPasscode) {
      if (!safeEqualStrings(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      const targetEmail = email || getSetting('adminEmail', 'admin@moneyearning.local') || 'admin@moneyearning.local';
      let adminRow = db
        .prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`)
        .get() as Record<string, unknown> | undefined;

      if (!adminRow) {
        const adminId = `adm_${crypto.randomBytes(8).toString('hex')}`;
        db.prepare(
          `INSERT INTO users (id, fullName, email, mobile, passwordHash, role, status, createdAt)
           VALUES (?, 'App Owner', ?, '9000000000', ?, 'admin', 'active', ?)`
        ).run(adminId, targetEmail, hashPassword(envPasscode), new Date().toISOString());
        adminRow = db
          .prepare('SELECT * FROM users WHERE id = ?')
          .get(adminId) as Record<string, unknown>;
      }
      const token = signToken({ uid: String(adminRow.id), role: 'admin' });
      res.json({ token, user: formatUserProfile(adminRow) });
      return;
    }

    const storedHash = getSetting('adminPasswordHash', '');
    const adminRow = email
      ? (db
          .prepare(`SELECT * FROM users WHERE email = ? AND role = 'admin'`)
          .get(email) as Record<string, unknown> | undefined)
      : (db
          .prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`)
          .get() as Record<string, unknown> | undefined);

    const validAgainstRow = adminRow && verifyPassword(password, String(adminRow.passwordHash));
    const validAgainstSetting = storedHash && verifyPassword(password, storedHash);

    if (!adminRow || (!validAgainstRow && !validAgainstSetting)) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    const token = signToken({ uid: String(adminRow.id), role: 'admin' });
    res.json({ token, user: formatUserProfile(adminRow) });
  });

  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const settings = getPlatformSettings();

    const userStats = db
      .prepare(
        `SELECT
           COUNT(*) as totalUsers,
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as activeUsers,
           SUM(CASE WHEN status != 'active' THEN 1 ELSE 0 END) as flaggedUsers
         FROM users WHERE role != 'admin'`
      )
      .get() as { totalUsers: number; activeUsers: number; flaggedUsers: number };

    const revStats = db
      .prepare(
        `SELECT
           COUNT(*) as totalVerifiedAds,
           COALESCE(SUM(grossRevenueInr), 0) as totalGross,
           COALESCE(SUM(netRevenueInr), 0) as totalNet,
           COALESCE(SUM(userShareInr), 0) as userPool,
           COALESCE(SUM(ownerShareInr), 0) as ownerShare
         FROM revenue_ledger WHERE status != 'revoked'`
      )
      .get() as {
      totalVerifiedAds: number;
      totalGross: number;
      totalNet: number;
      userPool: number;
      ownerShare: number;
    };

    const wdrStats = db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pendingCount,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN inrAmount ELSE 0 END), 0) as pendingInr,
           COALESCE(SUM(CASE WHEN status = 'approved' THEN inrAmount ELSE 0 END), 0) as approvedInr
         FROM withdrawals`
      )
      .get() as { pendingCount: number; pendingInr: number; approvedInr: number };

    const fraudCount = (
      db.prepare(`SELECT COUNT(*) as count FROM fraud_alerts WHERE resolved = 0`).get() as {
        count: number;
      }
    ).count;

    const users = db
      .prepare(
        `SELECT id, fullName, email, mobile, role, status, availableCoins, pendingCoins,
                totalEarnedCoins, totalEarnedInr, riskScore, adsWatchedToday, createdAt
         FROM users
         ORDER BY createdAt DESC
         LIMIT 100`
      )
      .all();

    const withdrawals = db
      .prepare(
        `SELECT w.*, u.fullName as userName, u.email as userEmail, u.mobile as userMobile
         FROM withdrawals w
         LEFT JOIN users u ON u.id = w.userId
         ORDER BY w.createdAt DESC
         LIMIT 100`
      )
      .all();

    const fraudAlerts = db
      .prepare(
        `SELECT f.*, u.email as userEmail, u.fullName as userName
         FROM fraud_alerts f
         LEFT JOIN users u ON u.id = f.userId
         ORDER BY f.createdAt DESC
         LIMIT 100`
      )
      .all() as Array<Record<string, unknown>>;

    const recentLedger = db
      .prepare(
        `SELECT r.*, u.fullName as userName
         FROM revenue_ledger r
         LEFT JOIN users u ON u.id = r.userId
         ORDER BY r.createdAt DESC
         LIMIT 50`
      )
      .all();

    const campaigns = db
      .prepare('SELECT * FROM ad_campaigns')
      .all() as Array<Record<string, unknown>>;

    res.json({
      metrics: {
        totalUsers: Number(userStats.totalUsers || 0),
        activeUsers: Number(userStats.activeUsers || 0),
        flaggedUsers: Number(userStats.flaggedUsers || 0),
        totalVerifiedAds: Number(revStats.totalVerifiedAds || 0),
        totalGrossRevenueInr: round2(Number(revStats.totalGross || 0)),
        totalNetRevenueInr: round2(Number(revStats.totalNet || 0)),
        userPoolInr: round2(Number(revStats.userPool || 0)),
        ownerShareInr: round2(Number(revStats.ownerShare || 0)),
        pendingWithdrawalsCount: Number(wdrStats.pendingCount || 0),
        pendingWithdrawalsInr: round2(Number(wdrStats.pendingInr || 0)),
        approvedWithdrawalsInr: round2(Number(wdrStats.approvedInr || 0)),
        unresolvedFraudCount: Number(fraudCount || 0),
      },
      settings,
      users,
      withdrawals,
      fraudAlerts: fraudAlerts.map((f) => ({ ...f, resolved: Boolean(f.resolved) })),
      recentLedger,
      campaigns: campaigns.map((c) => ({ ...c, active: Boolean(c.active) })),
    });
  });

  app.patch('/api/admin/settings', requireAuth, requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const minWithdrawalCoins = Math.floor(Number(body.minWithdrawalCoins));
    const dailyAdLimit = Math.floor(Number(body.dailyAdLimit));
    const cooldownSeconds = Math.floor(Number(body.cooldownSeconds));

    if (!Number.isFinite(minWithdrawalCoins) || minWithdrawalCoins < 100 || minWithdrawalCoins > 100000) {
      res.status(400).json({ error: 'Minimum withdrawal limit must be between 100 and 100,000 Coins.' });
      return;
    }
    if (!Number.isFinite(dailyAdLimit) || dailyAdLimit < 1 || dailyAdLimit > 100) {
      res.status(400).json({ error: 'Daily ad limit must be between 1 and 100.' });
      return;
    }
    if (!Number.isFinite(cooldownSeconds) || cooldownSeconds < 5 || cooldownSeconds > 300) {
      res.status(400).json({ error: 'Cooldown must be between 5 and 300 seconds.' });
      return;
    }

    setSetting('minWithdrawalCoins', String(minWithdrawalCoins));
    setSetting('dailyAdLimit', String(dailyAdLimit));
    setSetting('cooldownSeconds', String(cooldownSeconds));
    res.json({ settings: getPlatformSettings() });
  });

  app.patch('/api/admin/admob', requireAuth, requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const admobAppId = typeof body.admobAppId === 'string' ? body.admobAppId.trim() : '';
    const rewardedAdUnitId =
      typeof body.rewardedAdUnitId === 'string' ? body.rewardedAdUnitId.trim() : '';
    const admobMode = body.admobMode === 'live_ssv' ? 'live_ssv' : 'test_ssv';

    if (admobAppId && !/^ca-app-pub-\d{16}~\d{10}$/.test(admobAppId)) {
      res.status(400).json({
        error: 'Invalid AdMob App ID format. Expected ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY',
      });
      return;
    }
    if (!/^ca-app-pub-\d{16}\/\d{10}$/.test(rewardedAdUnitId)) {
      res.status(400).json({
        error:
          'Invalid AdMob Rewarded Ad Unit ID format. Expected ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY',
      });
      return;
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      setSetting('admobAppId', admobAppId);
      setSetting('admobMode', admobMode);
      db.prepare('UPDATE ad_campaigns SET adUnitId = ?').run(rewardedAdUnitId);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({
      settings: getPlatformSettings(),
      rewardedAdUnitId,
      message: 'AdMob Unit ID and App ID updated across all rewarded ad placements.',
    });
  });

  app.post('/api/admin/withdrawals/:id/process', requireAuth, requireAdmin, (req, res) => {
    const withdrawalId = req.params.id;
    const body = req.body as Record<string, unknown>;
    const action = body.action === 'approve' ? 'approve' : body.action === 'reject' ? 'reject' : null;
    const utrReference =
      typeof body.utrReference === 'string' ? body.utrReference.trim().slice(0, 64) : '';
    const adminNote =
      typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 200) : '';

    if (!action) {
      res.status(400).json({ error: 'Action must be approve or reject.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      const row = db
        .prepare('SELECT * FROM withdrawals WHERE id = ?')
        .get(withdrawalId) as Record<string, unknown> | undefined;

      if (!row) {
        db.exec('ROLLBACK;');
        res.status(404).json({ error: 'Withdrawal request not found.' });
        return;
      }
      if (row.status !== 'pending') {
        db.exec('ROLLBACK;');
        res.status(409).json({ error: 'Withdrawal request already processed.' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (action === 'approve') {
        const isVoucher = row.method === 'google_play' || row.method === 'flipkart';
        if (isVoucher && utrReference.length < 6) {
          db.exec('ROLLBACK;');
          res.status(400).json({
            error: 'Enter the Google Play / Flipkart redeem code (min 6 characters) to approve.',
          });
          return;
        }
        db.prepare(
          `UPDATE withdrawals
           SET status = 'approved', utrReference = ?, adminNote = ?, processedAt = ?
           WHERE id = ?`
        ).run(utrReference || `UTR${Date.now().toString().slice(-8)}`, adminNote, nowIso, withdrawalId);
      } else {
        db.prepare(
          `UPDATE withdrawals
           SET status = 'rejected', adminNote = ?, processedAt = ?
           WHERE id = ?`
        ).run(adminNote || 'Rejected during verification', nowIso, withdrawalId);
        db.prepare('UPDATE users SET availableCoins = availableCoins + ? WHERE id = ?').run(
          Number(row.coinsAmount),
          String(row.userId)
        );
      }
      db.exec('COMMIT;');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  });

  app.post('/api/admin/users/:id/status', requireAuth, requireAdmin, (req, res) => {
    const userId = req.params.id;
    const body = req.body as Record<string, unknown>;
    const status =
      body.status === 'active' || body.status === 'flagged' || body.status === 'suspended'
        ? body.status
        : null;
    if (!status) {
      res.status(400).json({ error: 'Invalid user status.' });
      return;
    }
    const target = db
      .prepare('SELECT role FROM users WHERE id = ?')
      .get(userId) as { role: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'admin') {
      res.status(400).json({ error: 'Cannot change status of an admin account.' });
      return;
    }
    if (body.resetRisk) {
      db.prepare('UPDATE users SET status = ?, riskScore = 0 WHERE id = ?').run(status, userId);
    } else {
      db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, userId);
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/fraud/:id/resolve', requireAuth, requireAdmin, (req, res) => {
    db.prepare('UPDATE fraud_alerts SET resolved = 1 WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/ssv/settle', requireAuth, requireAdmin, (_req, res) => {
    const pending = db
      .prepare(
        `SELECT id, userId, coinsCredited, userShareInr FROM revenue_ledger WHERE status = 'pending'`
      )
      .all() as Array<{ id: string; userId: string; coinsCredited: number; userShareInr: number }>;

    db.exec('BEGIN IMMEDIATE;');
    try {
      const mark = db.prepare(`UPDATE revenue_ledger SET status = 'verified' WHERE id = ?`);
      const credit = db.prepare(
        `UPDATE users
         SET pendingCoins = MAX(0, pendingCoins - ?),
             availableCoins = availableCoins + ?,
             totalEarnedCoins = totalEarnedCoins + ?,
             totalEarnedInr = ROUND(totalEarnedInr + ?, 4)
         WHERE id = ?`
      );
      for (const row of pending) {
        mark.run(row.id);
        credit.run(row.coinsCredited, row.coinsCredited, row.coinsCredited, row.userShareInr, row.userId);
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
    res.json({ settledCount: pending.length });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Money Earning App server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
