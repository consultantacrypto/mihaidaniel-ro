import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { parseCustomerEmail } from './checkout-email';
import {
  recoveryListUnsubscribeHeaders,
  renderRecoveryEmail,
  type RecoveryLocale,
} from './recovery-copy';

export const RECOVERY_DELAY_MS = 24 * 60 * 60 * 1000;
export const RECOVERY_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const JOB_TTL_SECONDS = 30 * 24 * 60 * 60;
const MARKER_TTL_SECONDS = 31 * 24 * 60 * 60;
const DUE_KEY = 'recovery:v1:due';

export class RecoveryStoreError extends Error {
  constructor() {
    super('Recovery store request failed');
    this.name = 'RecoveryStoreError';
  }
}

export type RecoveryJob = {
  sessionId: string;
  email: string;
  locale: RecoveryLocale;
  recoveryUrl: string;
  checkoutStartedAt: string;
  dueAt: string;
  recoveryExpiresAt: string;
  dryRunLogged?: boolean;
};

export type RecoveryOutbound = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
};

export type RecoveryAction = 'skip' | 'send' | 'dry-run';

type RecoveryLog = (event: string, fields: Record<string, string>) => void;

export type RecoveryJournal = {
  enqueue(job: RecoveryJob): Promise<'queued' | 'duplicate'>;
  listDue(nowIso: string): Promise<RecoveryJob[]>;
  save(job: RecoveryJob): Promise<void>;
  remove(sessionId: string): Promise<void>;
  lastSentAt(email: string): Promise<string | null>;
  markSent(email: string, atIso: string): Promise<void>;
  isUnsubscribed(email: string): Promise<boolean>;
  unsubscribe(email: string): Promise<void>;
  paidAt(email: string): Promise<string | null>;
  markPaid(email: string, atIso: string): Promise<void>;
};

export type ExpiredCheckoutSession = {
  id?: string | null;
  metadata?: Record<string, string> | null;
  customer_email?: string | null;
  customer_details?: { email?: string | null } | null;
  created?: number | null;
  expires_at?: number | null;
  payment_status?: string | null;
  after_expiration?: {
    recovery?: {
      url?: string | null;
      expires_at?: number | null;
    } | null;
  } | null;
};

/** Sending stays off unless this flag is exactly "true". */
export function isRecoveryEmailEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.RECOVERY_EMAIL_ENABLED === 'true';
}

export function normalizeRecoveryEmail(value: unknown): string | null {
  const parsed = parseCustomerEmail(value);
  return parsed ? parsed.toLowerCase() : null;
}

/** First character of the local part, then the domain. The full address is never logged. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

function emailHash(email: string): string {
  const normalized = normalizeRecoveryEmail(email) ?? email.trim().toLowerCase();
  return createHash('sha256').update(normalized).digest('hex');
}

function base64url(value: Buffer): string {
  return value.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64url(value: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4));
  try {
    return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
  } catch {
    return null;
  }
}

export function signUnsubscribeToken(
  email: string,
  locale: RecoveryLocale,
  secret: string
): string | null {
  const normalized = normalizeRecoveryEmail(email);
  const key = secret.trim();
  if (!normalized || !key) return null;
  const payload = base64url(Buffer.from(JSON.stringify({ e: normalized, l: locale, v: 1 })));
  const sig = base64url(createHmac('sha256', key).update(payload).digest());
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(
  token: string,
  secret: string
): { email: string; locale: RecoveryLocale } | null {
  const key = secret.trim();
  if (!key) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = base64url(createHmac('sha256', key).update(payload).digest());
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  const decoded = fromBase64url(payload);
  if (!decoded) return null;
  let body: { e?: unknown; l?: unknown; v?: unknown };
  try {
    body = JSON.parse(decoded.toString('utf8')) as { e?: unknown; l?: unknown; v?: unknown };
  } catch {
    return null;
  }
  if (body.v !== 1 || (body.l !== 'ro' && body.l !== 'en')) return null;
  const email = normalizeRecoveryEmail(body.e);
  if (!email) return null;
  return { email, locale: body.l };
}

export function normalizeSiteBase(value: string | undefined): string | null {
  const base = value?.trim().replace(/\/$/, '') ?? '';
  if (!/^https:\/\/[^/\s]+$/i.test(base)) return null;
  return base;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function decideRecoveryEmail(input: {
  consent: boolean;
  recoveryUrl?: string | null;
  unsubscribed: boolean;
  lastSentAt?: string | null;
  paidAt?: string | null;
  checkoutStartedAt: string;
  recoveryExpiresAt?: string | null;
  now: string;
  enabled: boolean;
}): RecoveryAction {
  if (!input.consent) return 'skip';
  const recoveryUrl = input.recoveryUrl?.trim();
  if (!recoveryUrl || !isHttpsUrl(recoveryUrl)) return 'skip';
  if (input.unsubscribed) return 'skip';
  const now = Date.parse(input.now);
  if (input.recoveryExpiresAt && now > Date.parse(input.recoveryExpiresAt)) return 'skip';
  if (input.lastSentAt) {
    const elapsed = now - Date.parse(input.lastSentAt);
    if (Number.isFinite(elapsed) && elapsed < RECOVERY_COOLDOWN_MS) return 'skip';
  }
  if (input.paidAt && Date.parse(input.paidAt) >= Date.parse(input.checkoutStartedAt)) return 'skip';
  return input.enabled ? 'send' : 'dry-run';
}

export function recoveryJobFromSession(
  session: ExpiredCheckoutSession,
  now = new Date()
): RecoveryJob | null {
  if (session.metadata?.type !== 'consultancy') return null;
  if (session.metadata.recovery_consent !== 'true') return null;
  const email = normalizeRecoveryEmail(
    session.customer_details?.email || session.customer_email || session.metadata.customer_email
  );
  const recoveryUrl = session.after_expiration?.recovery?.url?.trim();
  const sessionId = session.id?.trim();
  if (!email || !recoveryUrl || !isHttpsUrl(recoveryUrl) || !sessionId) return null;
  const expiredMs = (session.expires_at ?? Math.floor(now.getTime() / 1000)) * 1000;
  const createdMs = session.created ? session.created * 1000 : expiredMs;
  const recoveryExpiresMs = session.after_expiration?.recovery?.expires_at
    ? session.after_expiration.recovery.expires_at * 1000
    : expiredMs + RECOVERY_COOLDOWN_MS;
  return {
    sessionId,
    email,
    locale: session.metadata.locale === 'en' ? 'en' : 'ro',
    recoveryUrl,
    checkoutStartedAt: new Date(createdMs).toISOString(),
    dueAt: new Date(expiredMs + RECOVERY_DELAY_MS).toISOString(),
    recoveryExpiresAt: new Date(recoveryExpiresMs).toISOString(),
  };
}

export function memoryRecoveryJournal(): RecoveryJournal {
  const jobs = new Map<string, RecoveryJob>();
  const sent = new Map<string, string>();
  const unsub = new Set<string>();
  const paid = new Map<string, string>();
  const key = (email: string) => emailHash(email);

  return {
    async enqueue(job) {
      if (jobs.has(job.sessionId)) return 'duplicate';
      jobs.set(job.sessionId, job);
      unsub.delete(key(job.email));
      return 'queued';
    },
    async listDue(nowIso) {
      const now = Date.parse(nowIso);
      return [...jobs.values()]
        .filter((job) => Date.parse(job.dueAt) <= now)
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    },
    async save(job) {
      jobs.set(job.sessionId, job);
    },
    async remove(sessionId) {
      jobs.delete(sessionId);
    },
    async lastSentAt(email) {
      return sent.get(key(email)) ?? null;
    },
    async markSent(email, atIso) {
      sent.set(key(email), atIso);
    },
    async isUnsubscribed(email) {
      return unsub.has(key(email));
    },
    async unsubscribe(email) {
      unsub.add(key(email));
    },
    async paidAt(email) {
      return paid.get(key(email)) ?? null;
    },
    async markPaid(email, atIso) {
      const id = key(email);
      const previous = paid.get(id);
      if (!previous || Date.parse(atIso) > Date.parse(previous)) paid.set(id, atIso);
    },
  };
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function kvCredentials(env: Record<string, string | undefined>): { url: string; token: string } | null {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').trim().replace(/\/$/, '');
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token || !/^https:\/\//i.test(url)) return null;
  return { url, token };
}

async function redisCommand(
  credentials: { url: string; token: string },
  command: string[],
  fetchImpl: FetchLike
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(credentials.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credentials.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    throw new RecoveryStoreError();
  }
  if (!response.ok) throw new RecoveryStoreError();
  const payload = (await response.json()) as { result?: unknown; error?: string };
  if (payload.error) throw new RecoveryStoreError();
  return payload.result ?? null;
}

function parseJob(raw: string): RecoveryJob | null {
  try {
    const value = JSON.parse(raw) as Partial<RecoveryJob>;
    if (!value.sessionId || !value.email || !value.recoveryUrl) return null;
    if (value.locale !== 'ro' && value.locale !== 'en') return null;
    if (!value.checkoutStartedAt || !value.dueAt || !value.recoveryExpiresAt) return null;
    return {
      sessionId: value.sessionId,
      email: value.email,
      locale: value.locale,
      recoveryUrl: value.recoveryUrl,
      checkoutStartedAt: value.checkoutStartedAt,
      dueAt: value.dueAt,
      recoveryExpiresAt: value.recoveryExpiresAt,
      ...(value.dryRunLogged ? { dryRunLogged: true } : {}),
    };
  } catch {
    return null;
  }
}

export function redisRecoveryJournal(
  credentials: { url: string; token: string },
  fetchImpl: FetchLike
): RecoveryJournal {
  const call = (command: string[]) => redisCommand(credentials, command, fetchImpl);
  const jobKey = (sessionId: string) => `recovery:v1:job:${sessionId}`;
  return {
    async enqueue(job) {
      const created = await call([
        'SET',
        jobKey(job.sessionId),
        JSON.stringify(job),
        'NX',
        'EX',
        String(JOB_TTL_SECONDS),
      ]);
      if (created !== 'OK') return 'duplicate';
      await call(['ZADD', DUE_KEY, String(Date.parse(job.dueAt)), job.sessionId]);
      await call(['DEL', `recovery:v1:unsub:${emailHash(job.email)}`]);
      return 'queued';
    },
    async listDue(nowIso) {
      const ids = await call(['ZRANGEBYSCORE', DUE_KEY, '-inf', String(Date.parse(nowIso))]);
      if (!Array.isArray(ids)) return [];
      const jobs: RecoveryJob[] = [];
      for (const id of ids) {
        if (typeof id !== 'string') continue;
        const raw = await call(['GET', jobKey(id)]);
        const job = typeof raw === 'string' ? parseJob(raw) : null;
        if (!job) {
          await call(['ZREM', DUE_KEY, id]);
          continue;
        }
        jobs.push(job);
      }
      return jobs;
    },
    async save(job) {
      await call(['SET', jobKey(job.sessionId), JSON.stringify(job), 'EX', String(JOB_TTL_SECONDS)]);
    },
    async remove(sessionId) {
      await call(['DEL', jobKey(sessionId)]);
      await call(['ZREM', DUE_KEY, sessionId]);
    },
    async lastSentAt(email) {
      const value = await call(['GET', `recovery:v1:sent:${emailHash(email)}`]);
      return typeof value === 'string' ? value : null;
    },
    async markSent(email, atIso) {
      await call(['SET', `recovery:v1:sent:${emailHash(email)}`, atIso, 'EX', String(MARKER_TTL_SECONDS)]);
    },
    async isUnsubscribed(email) {
      const value = await call(['GET', `recovery:v1:unsub:${emailHash(email)}`]);
      return value === '1';
    },
    async unsubscribe(email) {
      await call(['SET', `recovery:v1:unsub:${emailHash(email)}`, '1']);
    },
    async paidAt(email) {
      const value = await call(['GET', `recovery:v1:paid:${emailHash(email)}`]);
      return typeof value === 'string' ? value : null;
    },
    async markPaid(email, atIso) {
      const key = `recovery:v1:paid:${emailHash(email)}`;
      const previous = await call(['GET', key]);
      if (typeof previous === 'string' && Date.parse(previous) >= Date.parse(atIso)) return;
      await call(['SET', key, atIso, 'EX', String(MARKER_TTL_SECONDS)]);
    },
  };
}

export function createRecoveryJournal(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: FetchLike = fetch
): RecoveryJournal | null {
  const credentials = kvCredentials(env);
  if (!credentials) return null;
  return redisRecoveryJournal(credentials, fetchImpl);
}

export async function scheduleRecoveryEmail(
  session: ExpiredCheckoutSession,
  journal: RecoveryJournal,
  options: { enabled: boolean; now?: Date; log: RecoveryLog }
): Promise<'ignored' | 'queued' | 'duplicate'> {
  const job = recoveryJobFromSession(session, options.now ?? new Date());
  if (!job) return 'ignored';
  if (!options.enabled) {
    job.dryRunLogged = true;
    options.log('dry-run', {
      email: maskEmail(job.email),
      sessionId: job.sessionId,
      locale: job.locale,
    });
  }
  return journal.enqueue(job);
}

export async function recordConsultancyPayment(
  session: ExpiredCheckoutSession,
  journal: RecoveryJournal,
  at = new Date()
): Promise<boolean> {
  if (session.metadata?.type !== 'consultancy') return false;
  if (session.payment_status && session.payment_status !== 'paid') return false;
  const email = normalizeRecoveryEmail(
    session.customer_details?.email || session.customer_email || session.metadata.customer_email
  );
  if (!email) return false;
  await journal.markPaid(email, at.toISOString());
  return true;
}

export async function deliverRecoveryJob(input: {
  job: RecoveryJob;
  journal: RecoveryJournal;
  now: Date;
  enabled: boolean;
  secret: string | undefined;
  baseUrl: string | undefined;
  send: (message: RecoveryOutbound) => Promise<void>;
  log: RecoveryLog;
}): Promise<RecoveryAction | 'retry'> {
  const nowIso = input.now.toISOString();
  const [unsubscribed, lastSentAt, paidAt] = await Promise.all([
    input.journal.isUnsubscribed(input.job.email),
    input.journal.lastSentAt(input.job.email),
    input.journal.paidAt(input.job.email),
  ]);
  const action = decideRecoveryEmail({
    consent: true,
    recoveryUrl: input.job.recoveryUrl,
    unsubscribed,
    lastSentAt,
    paidAt,
    checkoutStartedAt: input.job.checkoutStartedAt,
    recoveryExpiresAt: input.job.recoveryExpiresAt,
    now: nowIso,
    enabled: input.enabled,
  });
  const masked = maskEmail(input.job.email);
  const fields = { email: masked, sessionId: input.job.sessionId, locale: input.job.locale };

  if (action === 'skip') {
    input.log('skip', fields);
    await input.journal.remove(input.job.sessionId);
    return 'skip';
  }
  if (action === 'dry-run') {
    if (!input.job.dryRunLogged) {
      input.log('dry-run', fields);
      await input.journal.save({ ...input.job, dryRunLogged: true });
    }
    return 'dry-run';
  }

  const secret = input.secret?.trim() ?? '';
  const base = normalizeSiteBase(input.baseUrl);
  const token = secret ? signUnsubscribeToken(input.job.email, input.job.locale, secret) : null;
  if (!token || !base) {
    input.log('retry', fields);
    return 'retry';
  }
  const unsubscribeUrl = `${base}/api/recovery-email/unsubscribe?token=${encodeURIComponent(token)}`;
  const rendered = renderRecoveryEmail(input.job.locale, input.job.recoveryUrl, unsubscribeUrl);
  try {
    await input.send({
      to: input.job.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      headers: recoveryListUnsubscribeHeaders(unsubscribeUrl),
    });
  } catch {
    input.log('retry', fields);
    return 'retry';
  }
  await input.journal.markSent(input.job.email, nowIso);
  await input.journal.remove(input.job.sessionId);
  input.log('sent', fields);
  return 'send';
}

export async function runDueRecoveryEmails(input: {
  journal: RecoveryJournal;
  now: Date;
  enabled: boolean;
  secret: string | undefined;
  baseUrl: string | undefined;
  send: (message: RecoveryOutbound) => Promise<void>;
  log: RecoveryLog;
  limit?: number;
}): Promise<{ sent: number; dryRun: number; skipped: number; retry: number }> {
  const due = await input.journal.listDue(input.now.toISOString());
  const counts = { sent: 0, dryRun: 0, skipped: 0, retry: 0 };
  for (const job of due.slice(0, input.limit ?? 50)) {
    const result = await deliverRecoveryJob({ ...input, job });
    if (result === 'send') counts.sent += 1;
    else if (result === 'dry-run') counts.dryRun += 1;
    else if (result === 'skip') counts.skipped += 1;
    else counts.retry += 1;
  }
  return counts;
}
