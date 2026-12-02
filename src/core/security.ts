import crypto from 'node:crypto';
import type { PlanTier, WorkspaceRole } from '../types/domain';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export interface PlanEntitlements {
  tier: PlanTier;
  label: string;
  monthlyPriceBdt: number;
  aiCreditsLimit: number;
  maxProfiles: number;
  maxSeats: number;
  exportDocx: boolean;
  auditLogs: boolean;
}

export const PLAN_CATALOG: Record<PlanTier, PlanEntitlements> = {
  FREE: {
    tier: 'FREE',
    label: 'Free Evaluation',
    monthlyPriceBdt: 0,
    aiCreditsLimit: 10,
    maxProfiles: 1,
    maxSeats: 2,
    exportDocx: true,
    auditLogs: false,
  },
  STARTER: {
    tier: 'STARTER',
    label: 'Starter SME',
    monthlyPriceBdt: 2500,
    aiCreditsLimit: 40,
    maxProfiles: 1,
    maxSeats: 3,
    exportDocx: true,
    auditLogs: true,
  },
  PROFESSIONAL: {
    tier: 'PROFESSIONAL',
    label: 'Professional Contractor',
    monthlyPriceBdt: 7500,
    aiCreditsLimit: 150,
    maxProfiles: 3,
    maxSeats: 8,
    exportDocx: true,
    auditLogs: true,
  },
  BUSINESS: {
    tier: 'BUSINESS',
    label: 'Business Consultancy',
    monthlyPriceBdt: 18000,
    aiCreditsLimit: 500,
    maxProfiles: 15,
    maxSeats: 20,
    exportDocx: true,
    auditLogs: true,
  },
  ENTERPRISE: {
    tier: 'ENTERPRISE',
    label: 'Enterprise & Agencies',
    monthlyPriceBdt: 45000,
    aiCreditsLimit: 2500,
    maxProfiles: 100,
    maxSeats: 100,
    exportDocx: true,
    auditLogs: true,
  },
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface AuthTokenPayload {
  userId: string;
  tenantId: string;
  email: string;
  exp: number;
}

export function signAuthToken(payload: Omit<AuthTokenPayload, 'exp'>, ttlSeconds = 60 * 60 * 24): string {
  const fullPayload: AuthTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!parsed.userId || !parsed.tenantId || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type PermissionAction =
  | 'READ_WORKSPACE'
  | 'READ_RESTRICTED_DOCS'
  | 'WRITE_TENDERS'
  | 'RUN_AI'
  | 'EDIT_BOQ'
  | 'EDIT_BID'
  | 'APPROVE_COMPLIANCE_OR_BID'
  | 'MANAGE_TEAM_OR_BILLING';

const ROLE_PERMISSIONS: Record<WorkspaceRole, Set<PermissionAction>> = {
  OWNER: new Set([
    'READ_WORKSPACE',
    'READ_RESTRICTED_DOCS',
    'WRITE_TENDERS',
    'RUN_AI',
    'EDIT_BOQ',
    'EDIT_BID',
    'APPROVE_COMPLIANCE_OR_BID',
    'MANAGE_TEAM_OR_BILLING',
  ]),
  ADMIN: new Set([
    'READ_WORKSPACE',
    'READ_RESTRICTED_DOCS',
    'WRITE_TENDERS',
    'RUN_AI',
    'EDIT_BOQ',
    'EDIT_BID',
    'APPROVE_COMPLIANCE_OR_BID',
    'MANAGE_TEAM_OR_BILLING',
  ]),
  BID_MANAGER: new Set([
    'READ_WORKSPACE',
    'READ_RESTRICTED_DOCS',
    'WRITE_TENDERS',
    'RUN_AI',
    'EDIT_BOQ',
    'EDIT_BID',
    'APPROVE_COMPLIANCE_OR_BID',
  ]),
  ESTIMATOR: new Set(['READ_WORKSPACE', 'EDIT_BOQ']),
  REVIEWER: new Set(['READ_WORKSPACE', 'READ_RESTRICTED_DOCS', 'APPROVE_COMPLIANCE_OR_BID']),
  VIEWER: new Set(['READ_WORKSPACE']),
};

export function hasPermission(role: WorkspaceRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function isValidResourceId(id: string): boolean {
  return typeof id === 'string' && id.length >= 3 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}
