import crypto from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';
import type Database from 'better-sqlite3';
import type {UserRecord, UserRole} from './types.ts';

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface AuthPayload {
  userId: number;
  username: string;
  role: UserRole;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserRecord;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function verifyEnvPasscode(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSCODE?.trim();
  if (!configured) return false;
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isEnvPasscodeActive(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE?.trim());
}

export function signAuthToken(payload: Omit<AuthPayload, 'exp'>): string {
  const full: AuthPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): AuthPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthPayload;
    if (!parsed || typeof parsed.userId !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function createAuthMiddleware(db: Database.Database) {
  const resolveUserFromReq = (req: Request): UserRecord | null => {
    const token = extractBearerToken(req);
    if (!token) return null;
    const payload = verifyAuthToken(token);
    if (!payload) return null;
    if (payload.userId === 0 && isEnvPasscodeActive()) {
      return {
        id: 0,
        username: 'env-admin',
        display_name: 'Administrator',
        email: 'admin@qalampress.local',
        role: 'admin',
        created_at: new Date().toISOString(),
      };
    }
    const row = db
      .prepare('SELECT id, username, display_name, email, role, created_at FROM users WHERE id = ?')
      .get(payload.userId) as UserRecord | undefined;
    return row ?? null;
  };

  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = resolveUserFromReq(req);
    if (!user) {
      res.status(401).json({error: 'Authentication required'});
      return;
    }
    req.authUser = user;
    next();
  };

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = resolveUserFromReq(req);
    if (!user) {
      res.status(401).json({error: 'Authentication required'});
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({error: 'Administrator privileges required'});
      return;
    }
    req.authUser = user;
    next();
  };

  return {resolveUserFromReq, requireAuth, requireAdmin};
}
