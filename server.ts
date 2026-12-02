import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { computeBOQSummary } from './src/core/boqEngine';
import { evaluateComplianceMatrix } from './src/core/complianceEngine';
import {
  MAX_UPLOAD_BYTES,
  parseDocumentToPages,
  validateUploadedFile,
} from './src/core/documentParser';
import {
  hasPermission,
  hashPassword,
  isValidResourceId,
  PLAN_CATALOG,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
  type PermissionAction,
} from './src/core/security';
import type {
  BOQAssumptions,
  BOQLineItem,
  BidSection,
  CompanyDocument,
  CompanyProfile,
  ExtractedRequirement,
  PlanTier,
  Tender,
  WorkspaceRole,
} from './src/types/domain';
import { analyzeTenderDocumentsWithAI, generateBidDraftWithAI } from './server/ai';
import { db, UPLOAD_DIR, writeAuditLog } from './server/db';
import { ensureSeedData } from './server/seed';

const SESSION_COOKIE_NAME = 'tenderpilot_sid';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const https = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    partitioned: https,
    path: '/',
    maxAge: 1000 * 60 * 60 * 24, // 24 hours
  });
}

function clearSessionCookie(req: Request, res: Response) {
  const https = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    partitioned: https,
    path: '/',
  });
}

function resolveSafeUploadPath(tenantId: string, safeName: string): string {
  const cleanTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanName = path.basename(safeName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const tenantDir = path.resolve(UPLOAD_DIR, cleanTenant);
  if (!tenantDir.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  if (!fs.existsSync(tenantDir)) {
    fs.mkdirSync(tenantDir, { recursive: true });
  }
  const fullPath = path.resolve(tenantDir, cleanName);
  if (!fullPath.startsWith(tenantDir + path.sep)) {
    throw new Error('Path traversal blocked');
  }
  return fullPath;
}

interface AuthContext {
  userId: string;
  tenantId: string;
  email: string;
  fullName: string;
  role: WorkspaceRole;
  isSuperAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      authCtx?: AuthContext;
    }
  }
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
    }
    bucket.count += 1;
    return next();
  };
}

function resolveRequestAuth(req: Request): {
  status: number;
  error?: string;
  usedCookie: boolean;
  authCtx?: AuthContext;
} {
  const authHeader = req.headers.authorization;
  let token = '';
  let usedCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      usedCookie = true;
    }
  }

  if (!token) {
    return { status: 401, error: 'Authentication required', usedCookie };
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    return { status: 401, error: 'Invalid or expired session token', usedCookie };
  }

  const row = db
    .prepare(
      `SELECT u.id as user_id, u.email, u.full_name, u.is_super_admin, m.tenant_id, m.role
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       WHERE u.id = ? AND m.tenant_id = ?`
    )
    .get(payload.userId, payload.tenantId) as
    | {
        user_id: string;
        email: string;
        full_name: string;
        is_super_admin: number;
        tenant_id: string;
        role: WorkspaceRole;
      }
    | undefined;

  if (!row) {
    return { status: 403, error: 'Workspace membership revoked or invalid', usedCookie };
  }

  return {
    status: 200,
    usedCookie,
    authCtx: {
      userId: row.user_id,
      tenantId: row.tenant_id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      isSuperAdmin: row.is_super_admin === 1,
    },
  };
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const resolved = resolveRequestAuth(req);
  if (resolved.status !== 200 || !resolved.authCtx) {
    return res.status(resolved.status).json({ error: resolved.error || 'Authentication required' });
  }

  // CSRF check on cookie-authenticated mutations
  if (resolved.usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'TenderPilot-SPA';
    const origin = req.headers.origin;
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    let originOk = false;
    if (origin && expectedHost) {
      try {
        originOk = new URL(origin).host === expectedHost;
      } catch {
        originOk = false;
      }
    }
    if (!hasCustomHeader && !originOk) {
      return res.status(403).json({ error: 'CSRF validation failed for session cookie mutation' });
    }
  }

  req.authCtx = resolved.authCtx;
  return next();
}

function requirePerm(action: PermissionAction) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authCtx || !hasPermission(req.authCtx.role, action)) {
      return res.status(403).json({
        error: `Insufficient role permission (${req.authCtx?.role ?? 'NONE'}) for ${action}`,
      });
    }
    return next();
  };
}

function mapProfileRow(row: Record<string, unknown>): CompanyProfile {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    companyName: String(row.company_name),
    businessCategory: String(row.business_category ?? 'Civil & Infrastructure'),
    registrationType: String(row.registration_type),
    eGpId: String(row.egp_id),
    tinNumber: String(row.tin_number),
    vatBinNumber: String(row.vat_bin_number),
    tradeLicenseNo: String(row.trade_license_no),
    address: String(row.address),
    contactEmail: String(row.contact_email ?? ''),
    contactPhone: String(row.contact_phone ?? ''),
    yearsExperience: Number(row.years_experience ?? 5),
    avgAnnualTurnoverBdt: Number(row.avg_annual_turnover_bdt),
    liquidAssetsBdt: Number(row.liquid_assets_bdt),
    creditLineBdt: Number(row.credit_line_bdt),
    experiences: safeJsonParse(String(row.experiences_json), []),
    personnel: safeJsonParse(String(row.personnel_json), []),
    equipment: safeJsonParse(String(row.equipment_json), []),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDocRow(row: Record<string, unknown>, maskRestricted: boolean): CompanyDocument {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    profileId: String(row.profile_id),
    title: String(row.title),
    category: row.category as CompanyDocument['category'],
    documentNumber: maskRestricted && row.sensitivity === 'RESTRICTED' ? 'RESTRICTED (Role Masked)' : String(row.document_number),
    issuingAuthority: String(row.issuing_authority),
    issueDate: String(row.issue_date),
    expiryDate: row.expiry_date ? String(row.expiry_date) : null,
    sensitivity: row.sensitivity as 'STANDARD' | 'RESTRICTED',
    verified: Number(row.verified) === 1,
    fileName: maskRestricted && row.sensitivity === 'RESTRICTED' ? 'restricted_document.pdf' : String(row.file_name),
    notes: maskRestricted && row.sensitivity === 'RESTRICTED' ? 'Access restricted to OWNER, ADMIN, BID_MANAGER, or REVIEWER.' : String(row.notes),
    createdAt: String(row.created_at),
  };
}

function mapTenderRow(row: Record<string, unknown>): Tender {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    tenderRef: String(row.tender_ref),
    sourceType: row.source_type as Tender['sourceType'],
    sourceNote: String(row.source_note),
    title: String(row.title),
    procuringEntity: String(row.procuring_entity),
    ministryOrAgency: String(row.ministry_or_agency),
    category: row.category as Tender['category'],
    procurementMethod: String(row.procurement_method),
    district: String(row.district),
    estimatedValueBdt: row.estimated_value_bdt !== null ? Number(row.estimated_value_bdt) : null,
    tenderSecurityBdt: row.tender_security_bdt !== null ? Number(row.tender_security_bdt) : null,
    performanceSecurityPct: row.performance_security_pct !== null ? Number(row.performance_security_pct) : null,
    publicationDate: String(row.publication_date),
    submissionDeadline: String(row.submission_deadline),
    status: row.status as Tender['status'],
    watchlisted: Number(row.watchlisted) === 1,
    bidNoBidScore: row.bid_no_bid_score !== null ? Number(row.bid_no_bid_score) : null,
    bidNoBidRationale: String(row.bid_no_bid_rationale),
    summary: String(row.summary),
    analysisMetadata: row.analysis_metadata_json
      ? safeJsonParse<Record<string, string | number | null>>(String(row.analysis_metadata_json), {})
      : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function createApp() {
  ensureSeedData();

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 5 },
  });

  app.get('/api/health', (_req, res) => {
    const row = db.prepare('SELECT COUNT(*) as c FROM tenants').get() as { c: number };
    res.json({ ok: true, tenantsCount: row.c, timestamp: new Date().toISOString() });
  });

  // --- AUTH ROUTES ---
  app.post('/api/auth/register', rateLimit(20, 60_000), (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const fullName = String(req.body?.fullName ?? '').trim();
    const organizationName = String(req.body?.organizationName ?? '').trim();

    if (!email || !email.includes('@') || password.length < 8 || !fullName || !organizationName) {
      return res.status(400).json({
        error: 'Valid email, full name, organization name, and password (min 8 chars) are required.',
      });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const now = new Date().toISOString();
    const userId = genId('usr');
    const tenantId = genId('tnt');
    const slug = `${organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${crypto.randomBytes(2).toString('hex')}`;
    const isAdminEmail = email === (process.env.PLATFORM_ADMIN_EMAIL || 'islamrokibul303101@gmail.com').toLowerCase();
    const passHash = hashPassword(password);

    db.prepare(
      `INSERT INTO tenants (id, name, slug, plan, ai_credits_limit, ai_credits_used, max_profiles, max_seats, onboarding_completed, created_at)
       VALUES (?, ?, ?, 'FREE', 10, 0, 1, 2, 0, ?)`
    ).run(tenantId, organizationName, slug, now);

    db.prepare(
      `INSERT INTO users (id, email, full_name, password_hash, is_super_admin, language, created_at)
       VALUES (?, ?, ?, ?, ?, 'en', ?)`
    ).run(userId, email, fullName, passHash, isAdminEmail ? 1 : 0, now);

    db.prepare(
      `INSERT INTO memberships (id, tenant_id, user_id, role, created_at) VALUES (?, ?, ?, 'OWNER', ?)`
    ).run(genId('mem'), tenantId, userId, now);

    // Default starter profile
    db.prepare(
      `INSERT INTO company_profiles (id, tenant_id, company_name, registration_type, created_at, updated_at)
       VALUES (?, ?, ?, 'Contractor / Supplier', ?, ?)`
    ).run(genId('prof'), tenantId, organizationName, now, now);

    writeAuditLog({
      id: genId('aud'),
      tenantId,
      actorUserId: userId,
      actorEmail: email,
      action: 'TENANT_REGISTERED',
      resourceType: 'TENANT',
      resourceId: tenantId,
      details: `Registered organization ${organizationName}`,
    });

    const token = signAuthToken({ userId, tenantId, email });
    setSessionCookie(req, res, token);
    return res.status(201).json({ token, tenantId, userId });
  });

  app.post('/api/auth/login', rateLimit(30, 60_000), (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db
      .prepare('SELECT id, email, full_name, password_hash, is_super_admin FROM users WHERE email = ?')
      .get(email) as
      | { id: string; email: string; full_name: string; password_hash: string; is_super_admin: number }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const membership = db
      .prepare('SELECT tenant_id FROM memberships WHERE user_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(user.id) as { tenant_id: string } | undefined;

    if (!membership) {
      return res.status(403).json({ error: 'No active workspace membership found.' });
    }

    const token = signAuthToken({ userId: user.id, tenantId: membership.tenant_id, email: user.email });
    setSessionCookie(req, res, token);
    writeAuditLog({
      id: genId('aud'),
      tenantId: membership.tenant_id,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'USER_LOGIN',
      resourceType: 'USER',
      resourceId: user.id,
      details: 'Authenticated via password login',
    });

    return res.json({ token, tenantId: membership.tenant_id, userId: user.id });
  });

  app.post('/api/auth/demo', rateLimit(40, 60_000), (req, res) => {
    const user = db
      .prepare('SELECT id, email FROM users WHERE id = ?')
      .get('usr_padma_owner') as { id: string; email: string } | undefined;
    if (!user) {
      return res.status(404).json({ error: 'Demo workspace unavailable' });
    }
    const token = signAuthToken({
      userId: user.id,
      tenantId: 'tenant_padma_demo',
      email: user.email,
    });
    setSessionCookie(req, res, token);
    return res.json({ token, tenantId: 'tenant_padma_demo', userId: user.id });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', rateLimit(10, 60_000), (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'A valid work email address is required.' });
    }

    const user = db
      .prepare('SELECT id, email FROM users WHERE email = ?')
      .get(email) as { id: string; email: string } | undefined;

    if (!user) {
      return res.json({
        ok: true,
        deliveryMode: process.env.SMTP_HOST ? 'EMAIL' : 'LOCAL_DEVELOPMENT',
        message: process.env.SMTP_HOST
          ? 'If an account matches that email, recovery instructions have been queued.'
          : 'No matching account found or SMTP is not configured in this local environment.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

    // Invalidate earlier unused reset tokens for this user
    db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
      now.toISOString(),
      user.id
    );

    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`
    ).run(genId('pwr'), user.id, tokenHash, expiresAt, now.toISOString());

    const membership = db
      .prepare('SELECT tenant_id FROM memberships WHERE user_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(user.id) as { tenant_id: string } | undefined;

    if (membership) {
      writeAuditLog({
        id: genId('aud'),
        tenantId: membership.tenant_id,
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'USER',
        resourceId: user.id,
        details: 'Generated time-limited password recovery token',
      });
    }

    const smtpConfigured = Boolean(process.env.SMTP_HOST);
    return res.json({
      ok: true,
      deliveryMode: smtpConfigured ? 'EMAIL' : 'LOCAL_DEVELOPMENT',
      expiresAt,
      ...(smtpConfigured
        ? {
            message: 'Recovery instructions sent to your work email address.',
          }
        : {
            resetToken: rawToken,
            message:
              'SMTP email delivery is not configured in this workspace runtime. Use this single-use 15-minute recovery token directly below.',
          }),
    });
  });

  app.post('/api/auth/reset-password', rateLimit(10, 60_000), (req, res) => {
    const token = String(req.body?.token ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');

    if (!token || newPassword.length < 8) {
      return res.status(400).json({
        error: 'Valid recovery token and new password (min 8 characters) are required.',
      });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const resetRow = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at
         FROM password_resets
         WHERE token_hash = ?`
      )
      .get(tokenHash) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!resetRow || resetRow.used_at !== null) {
      return res.status(400).json({ error: 'Recovery token is invalid or has already been used.' });
    }

    if (new Date(resetRow.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ error: 'Recovery token has expired. Please request a new one.' });
    }

    const nowIso = new Date().toISOString();
    const nextHash = hashPassword(newPassword);

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, resetRow.user_id);
    db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(nowIso, resetRow.id);

    const userRow = db
      .prepare('SELECT email FROM users WHERE id = ?')
      .get(resetRow.user_id) as { email: string } | undefined;
    const membership = db
      .prepare('SELECT tenant_id FROM memberships WHERE user_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(resetRow.user_id) as { tenant_id: string } | undefined;

    if (userRow && membership) {
      writeAuditLog({
        id: genId('aud'),
        tenantId: membership.tenant_id,
        actorUserId: resetRow.user_id,
        actorEmail: userRow.email,
        action: 'PASSWORD_RESET_COMPLETED',
        resourceType: 'USER',
        resourceId: resetRow.user_id,
        details: 'Completed password reset via single-use recovery token',
      });
    }

    return res.json({ ok: true, message: 'Password updated successfully. You may now sign in.' });
  });

  function buildSessionPayload(ctx: AuthContext) {
    const user = db
      .prepare('SELECT id, email, full_name, is_super_admin, language, created_at FROM users WHERE id = ?')
      .get(ctx.userId) as Record<string, unknown>;
    const tenant = db
      .prepare('SELECT * FROM tenants WHERE id = ?')
      .get(ctx.tenantId) as Record<string, unknown>;
    const memberships = db
      .prepare(
        `SELECT m.id, m.tenant_id, t.name as tenant_name, t.plan, m.role, m.created_at
         FROM memberships m JOIN tenants t ON t.id = m.tenant_id WHERE m.user_id = ?`
      )
      .all(ctx.userId) as Array<Record<string, unknown>>;

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        isSuperAdmin: Number(user.is_super_admin) === 1,
        language: user.language,
        createdAt: user.created_at,
      },
      role: ctx.role,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
        aiCreditsLimit: Number(tenant.ai_credits_limit),
        aiCreditsUsed: Number(tenant.ai_credits_used),
        maxProfiles: Number(tenant.max_profiles),
        maxSeats: Number(tenant.max_seats),
        onboardingCompleted: Number(tenant.onboarding_completed) === 1,
        preferredCategories: safeJsonParse(String(tenant.preferred_categories), []),
        preferredDistricts: safeJsonParse(String(tenant.preferred_districts), []),
        createdAt: tenant.created_at,
      },
      memberships: memberships.map((m) => ({
        id: m.id,
        tenantId: m.tenant_id,
        tenantName: m.tenant_name,
        plan: m.plan,
        role: m.role,
      })),
    };
  }

  app.get('/api/auth/session', (req, res) => {
    const resolved = resolveRequestAuth(req);
    if (resolved.status !== 200 || !resolved.authCtx) {
      return res.json({ authenticated: false });
    }
    return res.json({ authenticated: true, ...buildSessionPayload(resolved.authCtx) });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json(buildSessionPayload(req.authCtx!));
  });

  app.post('/api/tenants/switch', requireAuth, (req, res) => {
    const targetTenantId = String(req.body?.tenantId ?? '');
    if (!isValidResourceId(targetTenantId)) {
      return res.status(400).json({ error: 'Invalid tenant ID' });
    }
    const mem = db
      .prepare('SELECT role FROM memberships WHERE user_id = ? AND tenant_id = ?')
      .get(req.authCtx!.userId, targetTenantId);
    if (!mem) {
      return res.status(403).json({ error: 'Cross-tenant access denied' });
    }
    const token = signAuthToken({
      userId: req.authCtx!.userId,
      tenantId: targetTenantId,
      email: req.authCtx!.email,
    });
    setSessionCookie(req, res, token);
    res.json({ token, tenantId: targetTenantId });
  });

  app.patch('/api/tenants/onboarding', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const ctx = req.authCtx!;
    const categories = Array.isArray(req.body?.preferredCategories) ? req.body.preferredCategories : ['WORKS', 'GOODS'];
    const districts = Array.isArray(req.body?.preferredDistricts) ? req.body.preferredDistricts : ['Dhaka'];
    const language = req.body?.language === 'bn' ? 'bn' : 'en';

    db.prepare(
      `UPDATE tenants SET onboarding_completed = 1, preferred_categories = ?, preferred_districts = ? WHERE id = ?`
    ).run(JSON.stringify(categories), JSON.stringify(districts), ctx.tenantId);

    db.prepare(`UPDATE users SET language = ? WHERE id = ?`).run(language, ctx.userId);
    res.json({ ok: true });
  });

  app.patch('/api/users/preferences', requireAuth, (req, res) => {
    const language = req.body?.language === 'bn' ? 'bn' : 'en';
    const fullName = req.body?.fullName ? String(req.body.fullName).trim().slice(0, 120) : null;
    if (fullName) {
      db.prepare('UPDATE users SET language = ?, full_name = ? WHERE id = ?').run(language, fullName, req.authCtx!.userId);
    } else {
      db.prepare('UPDATE users SET language = ? WHERE id = ?').run(language, req.authCtx!.userId);
    }
    res.json({ ok: true });
  });

  // --- DASHBOARD REAL SUMMARY ---
  app.get('/api/dashboard', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const tid = req.authCtx!.tenantId;
    const recentFiles = db
      .prepare(
        `SELECT tf.id, tf.tender_id, tf.filename, tf.page_count, tf.created_at, t.title as tender_title, t.tender_ref
         FROM tender_files tf
         JOIN tenders t ON t.id = tf.tender_id
         WHERE tf.tenant_id = ?
         ORDER BY tf.created_at DESC
         LIMIT 6`
      )
      .all(tid) as Array<Record<string, unknown>>;

    const missingChecklist = db
      .prepare(
        `SELECT COUNT(*) as c FROM extracted_requirements
         WHERE tenant_id = ? AND (checklist_status = 'MISSING' OR checklist_status = 'NEEDS_REVIEW')`
      )
      .get(tid) as { c: number };

    const missingCompliance = db
      .prepare(
        `SELECT COUNT(*) as c FROM compliance_checks
         WHERE tenant_id = ? AND status IN ('MISSING', 'EXPIRING_SOON')`
      )
      .get(tid) as { c: number };

    const recentActivities = db
      .prepare('SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 8')
      .all(tid) as Array<Record<string, unknown>>;

    res.json({
      recentFiles: recentFiles.map((f) => ({
        id: f.id,
        tenderId: f.tender_id,
        filename: f.filename,
        pageCount: Number(f.page_count),
        tenderTitle: f.tender_title,
        tenderRef: f.tender_ref,
        createdAt: f.created_at,
      })),
      missingRequirementsCount: Math.max(Number(missingChecklist.c), Number(missingCompliance.c)),
      recentActivities: recentActivities.map((a) => ({
        id: a.id,
        action: a.action,
        details: a.details,
        actorEmail: a.actor_email,
        createdAt: a.created_at,
      })),
    });
  });

  // --- TENDER DISCOVERY & LIFECYCLE ---
  app.get('/api/tenders', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const rows = db
      .prepare('SELECT * FROM tenders WHERE tenant_id = ? ORDER BY submission_deadline ASC')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({ tenders: rows.map(mapTenderRow) });
  });

  app.post('/api/tenders', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const ctx = req.authCtx!;
    const title = String(req.body?.title ?? '').trim().slice(0, 240);
    const procuringEntity = String(req.body?.procuringEntity ?? '').trim().slice(0, 200);
    if (!title || !procuringEntity) {
      return res.status(400).json({ error: 'Title and Procuring Entity are required.' });
    }
    const id = genId('tnd');
    const now = new Date().toISOString();
    const deadline = String(req.body?.submissionDeadline || new Date(Date.now() + 14 * 86400_000).toISOString());

    db.prepare(
      `INSERT INTO tenders (id, tenant_id, tender_ref, source_type, source_note, title, procuring_entity, ministry_or_agency, category, procurement_method, district, estimated_value_bdt, tender_security_bdt, performance_security_pct, publication_date, submission_deadline, status, watchlisted, bid_no_bid_score, bid_no_bid_rationale, summary, created_at, updated_at)
       VALUES (?, ?, ?, 'MANUAL_UPLOAD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.tenantId,
      String(req.body?.tenderRef || `e-GP/MANUAL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`),
      String(req.body?.sourceNote || 'Manually entered / uploaded by workspace member.'),
      title,
      procuringEntity,
      String(req.body?.ministryOrAgency || procuringEntity),
      String(req.body?.category || 'WORKS'),
      String(req.body?.procurementMethod || 'OTM (e-GP)'),
      String(req.body?.district || 'Dhaka'),
      req.body?.estimatedValueBdt ? Number(req.body.estimatedValueBdt) : null,
      req.body?.tenderSecurityBdt ? Number(req.body.tenderSecurityBdt) : null,
      req.body?.performanceSecurityPct ? Number(req.body.performanceSecurityPct) : 10,
      now.slice(0, 10),
      deadline,
      String(req.body?.status || 'EVALUATING'),
      req.body?.watchlisted ? 1 : 0,
      req.body?.bidNoBidScore !== undefined ? Number(req.body.bidNoBidScore) : null,
      String(req.body?.bidNoBidRationale || ''),
      String(req.body?.summary || '').slice(0, 2000),
      now,
      now
    );

    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'TENDER_CREATED',
      resourceType: 'TENDER',
      resourceId: id,
      details: `Created tender "${title}"`,
    });

    const row = db.prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?').get(id, ctx.tenantId) as Record<string, unknown>;
    res.status(201).json({ tender: mapTenderRow(row) });
  });

  app.get('/api/tenders/:id', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const row = db
      .prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?')
      .get(tenderId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Tender not found in workspace' });

    const files = db
      .prepare('SELECT * FROM tender_files WHERE tender_id = ? AND tenant_id = ? ORDER BY created_at DESC')
      .all(tenderId, req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    const requirements = db
      .prepare('SELECT * FROM extracted_requirements WHERE tender_id = ? AND tenant_id = ? ORDER BY page_number ASC')
      .all(tenderId, req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    const compliance = db
      .prepare('SELECT * FROM compliance_checks WHERE tender_id = ? AND tenant_id = ?')
      .all(tenderId, req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    const tasks = db
      .prepare('SELECT * FROM tasks WHERE tender_id = ? AND tenant_id = ? ORDER BY due_date ASC')
      .all(tenderId, req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    const notes = db
      .prepare('SELECT * FROM notes WHERE tender_id = ? AND tenant_id = ? ORDER BY created_at DESC')
      .all(tenderId, req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    res.json({
      tender: mapTenderRow(row),
      files: files.map((f) => ({
        id: f.id,
        tenantId: f.tenant_id,
        tenderId: f.tender_id,
        filename: f.filename,
        mimeType: f.mime_type,
        sizeBytes: Number(f.size_bytes),
        sha256: f.sha256,
        pageCount: Number(f.page_count),
        pages: safeJsonParse(String(f.pages_json), []),
        ocrUsed: Number(f.ocr_used) === 1,
        uploadedBy: f.uploaded_by,
        createdAt: f.created_at,
      })),
      requirements: requirements.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        tenderId: r.tender_id,
        category: r.category,
        requirementText: r.requirement_text,
        thresholdValue: r.threshold_value,
        numericThresholdBdt: r.numeric_threshold_bdt !== null ? Number(r.numeric_threshold_bdt) : null,
        requiredDocCategory: r.required_doc_category,
        isMandatory: Number(r.is_mandatory) === 1,
        sourceFilename: r.source_filename,
        pageNumber: Number(r.page_number),
        excerpt: r.excerpt,
        confidence: r.confidence,
        verificationStatus: r.verification_status,
        checklistStatus: r.checklist_status || 'PENDING',
        checklistNote: r.checklist_note || '',
        createdAt: r.created_at,
      })),
      compliance: compliance.map((c) => ({
        id: c.id,
        tenantId: c.tenant_id,
        tenderId: c.tender_id,
        profileId: c.profile_id,
        requirementId: c.requirement_id,
        requirementText: c.requirement_text,
        category: c.category,
        status: c.status,
        matchedDocumentId: c.matched_document_id,
        matchedDocumentTitle: c.matched_document_title,
        sourceReference: c.source_reference || '',
        availableEvidence: c.available_evidence || '',
        missingEvidence: c.missing_evidence || '',
        recommendedAction: c.recommended_action || '',
        gapSummary: c.gap_summary,
        riskLevel: c.risk_level,
        requiresHumanReview: Number(c.requires_human_review) === 1,
        reviewedBy: c.reviewed_by,
        reviewedAt: c.reviewed_at,
        humanNote: c.human_note,
      })),
      tasks: tasks.map((t) => ({
        id: t.id,
        tenantId: t.tenant_id,
        tenderId: t.tender_id,
        title: t.title,
        assigneeName: t.assignee_name,
        dueDate: t.due_date,
        priority: t.priority,
        status: t.status,
        createdAt: t.created_at,
      })),
      notes: notes.map((n) => ({
        id: n.id,
        tenantId: n.tenant_id,
        tenderId: n.tender_id,
        authorName: n.author_name,
        body: n.body,
        createdAt: n.created_at,
      })),
    });
  });

  app.patch('/api/tenders/:id', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const existing = db
      .prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?')
      .get(tenderId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Tender not found' });

    const status = req.body?.status ? String(req.body.status) : String(existing.status);
    const watchlisted =
      req.body?.watchlisted !== undefined ? (req.body.watchlisted ? 1 : 0) : Number(existing.watchlisted);
    const bidNoBidScore: number | null =
      req.body?.bidNoBidScore !== undefined && req.body?.bidNoBidScore !== null
        ? Number(req.body.bidNoBidScore)
        : existing.bid_no_bid_score !== null && existing.bid_no_bid_score !== undefined
          ? Number(existing.bid_no_bid_score)
          : null;
    const bidNoBidRationale =
      req.body?.bidNoBidRationale !== undefined
        ? String(req.body.bidNoBidRationale).slice(0, 1000)
        : String(existing.bid_no_bid_rationale);

    db.prepare(
      `UPDATE tenders SET status = ?, watchlisted = ?, bid_no_bid_score = ?, bid_no_bid_rationale = ?, updated_at = ?
       WHERE id = ? AND tenant_id = ?`
    ).run(
      status,
      watchlisted,
      bidNoBidScore,
      bidNoBidRationale,
      new Date().toISOString(),
      tenderId,
      req.authCtx!.tenantId
    );

    const updated = db.prepare('SELECT * FROM tenders WHERE id = ?').get(tenderId) as Record<string, unknown>;
    res.json({ tender: mapTenderRow(updated) });
  });

  // --- DOCUMENT UPLOAD & AI EXTRACTION ---
  app.post(
    '/api/tenders/:id/files',
    requireAuth,
    requirePerm('WRITE_TENDERS'),
    upload.single('file'),
    async (req, res) => {
      const ctx = req.authCtx!;
      const tenderId = String(req.params.id);
      if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

      const tender = db
        .prepare('SELECT id FROM tenders WHERE id = ? AND tenant_id = ?')
        .get(tenderId, ctx.tenantId);
      if (!tender) return res.status(404).json({ error: 'Tender not found in workspace' });

      if (!req.file) {
        return res.status(400).json({ error: 'No file attached in multipart request.' });
      }

      const check = validateUploadedFile(req.file.originalname, req.file.mimetype, req.file.buffer);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }

      try {
        const parsed = await parseDocumentToPages(req.file.originalname, req.file.buffer);
        const fileId = genId('fil');
        const now = new Date().toISOString();
        const storagePath = resolveSafeUploadPath(ctx.tenantId, `${fileId}_${req.file.originalname}`);
        fs.writeFileSync(storagePath, req.file.buffer);

        db.prepare(
          `INSERT INTO tender_files (id, tenant_id, tender_id, filename, mime_type, size_bytes, sha256, page_count, pages_json, ocr_used, storage_path, uploaded_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          fileId,
          ctx.tenantId,
          tenderId,
          req.file.originalname.slice(0, 180),
          req.file.mimetype,
          req.file.size,
          parsed.sha256,
          parsed.pages.length,
          JSON.stringify(parsed.pages),
          parsed.needsOcrFallback ? 1 : 0,
          storagePath,
          ctx.fullName,
          now
        );

        writeAuditLog({
          id: genId('aud'),
          tenantId: ctx.tenantId,
          actorUserId: ctx.userId,
          actorEmail: ctx.email,
          action: 'FILE_UPLOADED',
          resourceType: 'TENDER_FILE',
          resourceId: fileId,
          details: `Uploaded ${req.file.originalname} (${parsed.pages.length} pages)`,
        });

        return res.status(201).json({
          file: {
            id: fileId,
            filename: req.file.originalname,
            pageCount: parsed.pages.length,
            needsOcrFallback: parsed.needsOcrFallback,
            pages: parsed.pages,
            sha256: parsed.sha256,
          },
        });
      } catch (err) {
        return res.status(422).json({
          error: `Document parsing failed: ${err instanceof Error ? err.message : 'Corrupt file'}`,
        });
      }
    }
  );

  app.delete('/api/tenders/:id/files/:fileId', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    const fileId = String(req.params.fileId);
    if (!isValidResourceId(tenderId) || !isValidResourceId(fileId)) {
      return res.status(400).json({ error: 'Invalid ID' });
    }
    const existing = db
      .prepare('SELECT id, filename, storage_path FROM tender_files WHERE id = ? AND tender_id = ? AND tenant_id = ?')
      .get(fileId, tenderId, ctx.tenantId) as { id: string; filename: string; storage_path?: string } | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Tender file not found in workspace' });
    }
    if (existing.storage_path) {
      const resolved = path.resolve(existing.storage_path);
      if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          // ignore unlink error if already removed
        }
      }
    }
    db.prepare('DELETE FROM tender_files WHERE id = ? AND tender_id = ? AND tenant_id = ?').run(
      fileId,
      tenderId,
      ctx.tenantId
    );
    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'FILE_DELETED',
      resourceType: 'TENDER_FILE',
      resourceId: fileId,
      details: `Deleted tender file ${existing.filename}`,
    });
    return res.json({ ok: true });
  });

  app.post('/api/tenders/:id/analyze', requireAuth, requirePerm('RUN_AI'), rateLimit(15, 60_000), async (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const tenant = db
      .prepare('SELECT ai_credits_limit, ai_credits_used FROM tenants WHERE id = ?')
      .get(ctx.tenantId) as { ai_credits_limit: number; ai_credits_used: number };
    if (tenant.ai_credits_used >= tenant.ai_credits_limit) {
      return res.status(402).json({
        error: `AI credit quota exhausted (${tenant.ai_credits_used}/${tenant.ai_credits_limit}). Upgrade plan in Billing.`,
      });
    }

    const fileRows = db
      .prepare('SELECT * FROM tender_files WHERE tender_id = ? AND tenant_id = ?')
      .all(tenderId, ctx.tenantId) as Array<Record<string, unknown>>;
    if (fileRows.length === 0) {
      return res.status(400).json({ error: 'Upload at least one tender document before running AI extraction.' });
    }

    try {
      const pageCountByFile = new Map<string, number>();
      const files = fileRows.map((f) => {
        const filename = String(f.filename);
        const pageCount = Math.max(1, Number(f.page_count || 1));
        pageCountByFile.set(filename, pageCount);
        const storagePath = String(f.storage_path || '');
        const needsOcr = Number(f.ocr_used) === 1;
        let rawBuffer: Buffer | undefined;
        if (needsOcr && storagePath && path.resolve(storagePath).startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(storagePath)) {
          rawBuffer = fs.readFileSync(storagePath);
        }
        return {
          filename,
          mimeType: String(f.mime_type),
          pages: safeJsonParse(String(f.pages_json), []),
          rawBuffer,
          needsOcrFallback: needsOcr,
        };
      });

      const result = await analyzeTenderDocumentsWithAI({ files });
      const now = new Date().toISOString();

      const normMeta = (val?: string | null) => {
        const cleaned = (val ?? '').trim();
        return cleaned ? cleaned : 'Not found in document';
      };
      const isFound = (val: string) => val !== 'Not found in document' && val.length > 0;

      const cleanMeta = {
        title: normMeta(result.tenderMetadata?.title),
        tenderRef: normMeta(result.tenderMetadata?.tenderRef),
        procuringEntity: normMeta(result.tenderMetadata?.procuringEntity),
        submissionDeadline: normMeta(result.tenderMetadata?.submissionDeadline),
        projectLocation: normMeta(result.tenderMetadata?.projectLocation),
        estimatedValueText: normMeta(result.tenderMetadata?.estimatedValueText),
        estimatedValueBdt: result.tenderMetadata?.estimatedValueBdt ?? null,
        bidSecurityText: normMeta(result.tenderMetadata?.bidSecurityText),
        tenderSecurityBdt: result.tenderMetadata?.tenderSecurityBdt ?? null,
        performanceSecurityText: normMeta(result.tenderMetadata?.performanceSecurityText),
        performanceSecurityPct: result.tenderMetadata?.performanceSecurityPct ?? null,
        evaluationSummary: normMeta(result.tenderMetadata?.evaluationSummary),
        submissionInstructions: normMeta(result.tenderMetadata?.submissionInstructions),
        summary: normMeta(result.tenderMetadata?.summary),
      };

      const existingTender = db
        .prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?')
        .get(tenderId, ctx.tenantId) as Record<string, unknown>;

      if (existingTender) {
        const nextSummary = isFound(cleanMeta.summary) ? cleanMeta.summary : String(existingTender.summary);
        db.prepare(
          `UPDATE tenders SET
            summary = ?,
            analysis_metadata_json = ?,
            estimated_value_bdt = COALESCE(?, estimated_value_bdt),
            tender_security_bdt = COALESCE(?, tender_security_bdt),
            performance_security_pct = COALESCE(?, performance_security_pct),
            updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        ).run(
          nextSummary,
          JSON.stringify(cleanMeta),
          cleanMeta.estimatedValueBdt,
          cleanMeta.tenderSecurityBdt,
          cleanMeta.performanceSecurityPct,
          now,
          tenderId,
          ctx.tenantId
        );
      }

      // Replace previous extracted requirements for this tender with freshly grounded ones
      db.prepare('DELETE FROM extracted_requirements WHERE tender_id = ? AND tenant_id = ?').run(
        tenderId,
        ctx.tenantId
      );

      const insertReq = db.prepare(
        `INSERT INTO extracted_requirements (id, tenant_id, tender_id, category, requirement_text, threshold_value, numeric_threshold_bdt, required_doc_category, is_mandatory, source_filename, page_number, excerpt, confidence, verification_status, checklist_status, checklist_note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', '', ?)`
      );

      for (const r of result.requirements) {
        const srcFile = r.sourceFilename || files[0].filename;
        const maxPages = pageCountByFile.get(srcFile);
        const rawPage = Number(r.pageNumber);
        const validPage =
          maxPages !== undefined && Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= maxPages;
        const finalPage = validPage ? rawPage : 1;
        const finalConfidence = validPage ? (r.confidence || 'MEDIUM') : 'LOW';
        const finalVerification = !validPage || r.isAmbiguous ? 'AMBIGUOUS_HUMAN_REVIEW' : 'UNVERIFIED';

        insertReq.run(
          genId('req'),
          ctx.tenantId,
          tenderId,
          r.category,
          r.requirementText.slice(0, 600),
          (r.thresholdValue || '').slice(0, 120),
          r.numericThresholdBdt ?? null,
          r.requiredDocCategory ?? null,
          r.isMandatory ? 1 : 0,
          srcFile,
          finalPage,
          (r.excerpt || '').slice(0, 400),
          finalConfidence,
          finalVerification,
          now
        );
      }

      // If AI extracted BOQ items and no BOQ exists yet, seed deterministic BOQ model with 0 unit prices
      if (result.boqItems.length > 0) {
        const existingBoq = db
          .prepare('SELECT id FROM boq_models WHERE tender_id = ? AND tenant_id = ?')
          .get(tenderId, ctx.tenantId);
        if (!existingBoq) {
          const items: BOQLineItem[] = result.boqItems.map((it, idx) => ({
            id: genId('boq'),
            itemNo: it.itemNo || `${idx + 1}.01`,
            description: it.description,
            unit: it.unit || 'unit',
            quantity: Number(it.quantity) || 1,
            materialUnitCost: Number(it.materialUnitCost) || 0,
            labourUnitCost: Number(it.labourUnitCost) || 0,
            equipmentUnitCost: Number(it.equipmentUnitCost) || 0,
            transportUnitCost: Number(it.transportUnitCost) || 0,
          }));
          const assumptions: BOQAssumptions = {
            currency: 'BDT',
            overheadPct: 6.5,
            contingencyPct: 3.0,
            vatPct: 7.5,
            aitPct: 5.0,
            profitMarginPct: 10.0,
          };
          const summary = computeBOQSummary(items, assumptions);
          db.prepare(
            `INSERT INTO boq_models (id, tenant_id, tender_id, assumptions_json, items_json, summary_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).run(genId('boqm'), ctx.tenantId, tenderId, JSON.stringify(assumptions), JSON.stringify(items), JSON.stringify(summary), now);
        }
      }

      db.prepare('UPDATE tenants SET ai_credits_used = ai_credits_used + 1 WHERE id = ?').run(ctx.tenantId);

      writeAuditLog({
        id: genId('aud'),
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorEmail: ctx.email,
        action: 'AI_DOCUMENT_ANALYSIS',
        resourceType: 'TENDER',
        resourceId: tenderId,
        details: `Extracted ${result.requirements.length} requirements and ${result.boqItems.length} BOQ items.`,
      });

      return res.json({
        extractedCount: result.requirements.length,
        boqItemsCount: result.boqItems.length,
        tenderMetadata: cleanMeta,
      });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'AI extraction failed.',
      });
    }
  });

  app.patch('/api/requirements/:id', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const reqId = String(req.params.id);
    if (!isValidResourceId(reqId)) return res.status(400).json({ error: 'Invalid ID' });

    const existing = db
      .prepare('SELECT id, verification_status, checklist_status, checklist_note FROM extracted_requirements WHERE id = ? AND tenant_id = ?')
      .get(reqId, req.authCtx!.tenantId) as
      | { id: string; verification_status: string; checklist_status: string; checklist_note: string }
      | undefined;
    if (!existing) return res.status(404).json({ error: 'Requirement not found' });

    if (req.body?.verificationStatus !== undefined && !hasPermission(req.authCtx!.role, 'APPROVE_COMPLIANCE_OR_BID')) {
      return res.status(403).json({ error: 'Reviewer or Bid Manager permission required to verify requirements.' });
    }

    const nextVerification = req.body?.verificationStatus
      ? String(req.body.verificationStatus)
      : existing.verification_status;
    const allowedChecklist = new Set(['PENDING', 'AVAILABLE', 'MISSING', 'NEEDS_REVIEW']);
    const nextChecklist =
      req.body?.checklistStatus && allowedChecklist.has(String(req.body.checklistStatus))
        ? String(req.body.checklistStatus)
        : existing.checklist_status || 'PENDING';
    const nextNote =
      req.body?.checklistNote !== undefined
        ? String(req.body.checklistNote).slice(0, 600)
        : existing.checklist_note || '';

    db.prepare(
      'UPDATE extracted_requirements SET verification_status = ?, checklist_status = ?, checklist_note = ? WHERE id = ? AND tenant_id = ?'
    ).run(nextVerification, nextChecklist, nextNote, reqId, req.authCtx!.tenantId);
    res.json({ ok: true });
  });

  app.put('/api/tenders/:id/checklist', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const allowedChecklist = new Set(['PENDING', 'AVAILABLE', 'MISSING', 'NEEDS_REVIEW']);
    const stmt = db.prepare(
      `UPDATE extracted_requirements
       SET checklist_status = ?, checklist_note = ?
       WHERE id = ? AND tender_id = ? AND tenant_id = ?`
    );

    let updatedCount = 0;
    for (const item of items) {
      const id = String(item?.id ?? '');
      if (!isValidResourceId(id)) continue;
      const status = allowedChecklist.has(String(item?.checklistStatus))
        ? String(item.checklistStatus)
        : 'PENDING';
      const note = String(item?.checklistNote ?? '').slice(0, 600);
      const info = stmt.run(status, note, id, tenderId, ctx.tenantId);
      if (info.changes > 0) updatedCount += 1;
    }

    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'CHECKLIST_SAVED',
      resourceType: 'TENDER',
      resourceId: tenderId,
      details: `Saved checklist state across ${updatedCount} requirement(s).`,
    });

    res.json({ ok: true, updatedCount });
  });

  // --- COMPANY PROFILES & COMPLIANCE VAULT ---
  app.get('/api/profiles', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const rows = db
      .prepare('SELECT * FROM company_profiles WHERE tenant_id = ? ORDER BY created_at ASC')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({ profiles: rows.map(mapProfileRow) });
  });

  app.post('/api/profiles', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const ctx = req.authCtx!;
    const tenant = db.prepare('SELECT max_profiles FROM tenants WHERE id = ?').get(ctx.tenantId) as { max_profiles: number };
    const countRow = db
      .prepare('SELECT COUNT(*) as c FROM company_profiles WHERE tenant_id = ?')
      .get(ctx.tenantId) as { c: number };
    if (countRow.c >= tenant.max_profiles) {
      return res.status(402).json({ error: `Plan limit reached (${tenant.max_profiles} company profiles). Upgrade in Billing.` });
    }

    const companyName = String(req.body?.companyName ?? '').trim();
    if (!companyName) return res.status(400).json({ error: 'Company name is required.' });

    const id = genId('prof');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO company_profiles (id, tenant_id, company_name, business_category, registration_type, egp_id, tin_number, vat_bin_number, trade_license_no, address, contact_email, contact_phone, years_experience, avg_annual_turnover_bdt, liquid_assets_bdt, credit_line_bdt, experiences_json, personnel_json, equipment_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.tenantId,
      companyName,
      String(req.body?.businessCategory || 'Civil & Infrastructure'),
      String(req.body?.registrationType || 'Private Limited Company'),
      String(req.body?.eGpId || ''),
      String(req.body?.tinNumber || ''),
      String(req.body?.vatBinNumber || ''),
      String(req.body?.tradeLicenseNo || ''),
      String(req.body?.address || ''),
      String(req.body?.contactEmail || ''),
      String(req.body?.contactPhone || ''),
      Number(req.body?.yearsExperience ?? 5),
      Number(req.body?.avgAnnualTurnoverBdt || 0),
      Number(req.body?.liquidAssetsBdt || 0),
      Number(req.body?.creditLineBdt || 0),
      JSON.stringify(req.body?.experiences || []),
      JSON.stringify(req.body?.personnel || []),
      JSON.stringify(req.body?.equipment || []),
      now,
      now
    );

    const created = db.prepare('SELECT * FROM company_profiles WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ profile: mapProfileRow(created) });
  });

  app.patch('/api/profiles/:id', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const profileId = String(req.params.id);
    if (!isValidResourceId(profileId)) return res.status(400).json({ error: 'Invalid ID' });
    const existing = db
      .prepare('SELECT * FROM company_profiles WHERE id = ? AND tenant_id = ?')
      .get(profileId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Company profile not found' });

    db.prepare(
      `UPDATE company_profiles SET
        company_name = ?, business_category = ?, registration_type = ?, egp_id = ?, tin_number = ?, vat_bin_number = ?,
        trade_license_no = ?, address = ?, contact_email = ?, contact_phone = ?, years_experience = ?,
        avg_annual_turnover_bdt = ?, liquid_assets_bdt = ?, credit_line_bdt = ?,
        experiences_json = ?, personnel_json = ?, equipment_json = ?, updated_at = ?
       WHERE id = ? AND tenant_id = ?`
    ).run(
      String(req.body?.companyName ?? existing.company_name),
      String(req.body?.businessCategory ?? existing.business_category ?? 'Civil & Infrastructure'),
      String(req.body?.registrationType ?? existing.registration_type),
      String(req.body?.eGpId ?? existing.egp_id),
      String(req.body?.tinNumber ?? existing.tin_number),
      String(req.body?.vatBinNumber ?? existing.vat_bin_number),
      String(req.body?.tradeLicenseNo ?? existing.trade_license_no),
      String(req.body?.address ?? existing.address),
      String(req.body?.contactEmail ?? existing.contact_email ?? ''),
      String(req.body?.contactPhone ?? existing.contact_phone ?? ''),
      Number(req.body?.yearsExperience ?? existing.years_experience ?? 5),
      Number(req.body?.avgAnnualTurnoverBdt ?? existing.avg_annual_turnover_bdt),
      Number(req.body?.liquidAssetsBdt ?? existing.liquid_assets_bdt),
      Number(req.body?.creditLineBdt ?? existing.credit_line_bdt),
      JSON.stringify(req.body?.experiences ?? safeJsonParse(String(existing.experiences_json), [])),
      JSON.stringify(req.body?.personnel ?? safeJsonParse(String(existing.personnel_json), [])),
      JSON.stringify(req.body?.equipment ?? safeJsonParse(String(existing.equipment_json), [])),
      new Date().toISOString(),
      profileId,
      req.authCtx!.tenantId
    );
    const updated = db.prepare('SELECT * FROM company_profiles WHERE id = ?').get(profileId) as Record<string, unknown>;
    res.json({ profile: mapProfileRow(updated) });
  });

  app.get('/api/documents', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const maskRestricted = !hasPermission(req.authCtx!.role, 'READ_RESTRICTED_DOCS');
    const rows = db
      .prepare('SELECT * FROM company_documents WHERE tenant_id = ? ORDER BY created_at DESC')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({ documents: rows.map((r) => mapDocRow(r, maskRestricted)) });
  });

  app.post('/api/documents', requireAuth, requirePerm('WRITE_TENDERS'), upload.single('file'), (req, res) => {
    const ctx = req.authCtx!;
    const profileId = String(req.body?.profileId ?? '');
    const title = String(req.body?.title ?? '').trim();
    if (!isValidResourceId(profileId) || !title) {
      return res.status(400).json({ error: 'Valid profileId and title are required.' });
    }
    const prof = db
      .prepare('SELECT id FROM company_profiles WHERE id = ? AND tenant_id = ?')
      .get(profileId, ctx.tenantId);
    if (!prof) return res.status(404).json({ error: 'Company profile not found in workspace' });

    const id = genId('doc');
    const now = new Date().toISOString();
    let fileName = String(req.body?.fileName || 'uploaded_record.pdf');
    let storagePath = '';

    if (req.file) {
      const check = validateUploadedFile(req.file.originalname, req.file.mimetype, req.file.buffer);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      fileName = req.file.originalname.slice(0, 180);
      storagePath = resolveSafeUploadPath(ctx.tenantId, `${id}_${fileName}`);
      fs.writeFileSync(storagePath, req.file.buffer);
    }

    db.prepare(
      `INSERT INTO company_documents (id, tenant_id, profile_id, title, category, document_number, issuing_authority, issue_date, expiry_date, sensitivity, verified, file_name, storage_path, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.tenantId,
      profileId,
      title,
      String(req.body?.category || 'OTHER'),
      String(req.body?.documentNumber || 'N/A'),
      String(req.body?.issuingAuthority || 'Issuing Authority'),
      String(req.body?.issueDate || now.slice(0, 10)),
      req.body?.expiryDate ? String(req.body.expiryDate) : null,
      req.body?.sensitivity === 'RESTRICTED' ? 'RESTRICTED' : 'STANDARD',
      req.body?.verified === true || req.body?.verified === 'true' || req.body?.verified === '1' ? 1 : 0,
      fileName,
      storagePath,
      String(req.body?.notes || ''),
      now
    );

    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'VAULT_DOCUMENT_ADDED',
      resourceType: 'COMPANY_DOCUMENT',
      resourceId: id,
      details: `Added "${title}" (${fileName}) to company vault`,
    });

    const row = db.prepare('SELECT * FROM company_documents WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ document: mapDocRow(row, false) });
  });

  app.get('/api/documents/:id/download', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const ctx = req.authCtx!;
    const docId = String(req.params.id);
    if (!isValidResourceId(docId)) return res.status(400).json({ error: 'Invalid ID' });

    const row = db
      .prepare('SELECT * FROM company_documents WHERE id = ? AND tenant_id = ?')
      .get(docId, ctx.tenantId) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Document not found' });

    if (row.sensitivity === 'RESTRICTED' && !hasPermission(ctx.role, 'READ_RESTRICTED_DOCS')) {
      return res.status(403).json({ error: 'Insufficient role permission to download RESTRICTED document.' });
    }

    const storagePath = String(row.storage_path || '');
    const resolved = storagePath ? path.resolve(storagePath) : '';
    if (!resolved || !resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'No binary attachment stored for this metadata record.' });
    }

    const safeFile = path.basename(String(row.file_name || 'document.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFile}"`);
    return res.sendFile(resolved);
  });

  app.patch('/api/documents/:id', requireAuth, requirePerm('APPROVE_COMPLIANCE_OR_BID'), (req, res) => {
    const docId = String(req.params.id);
    if (!isValidResourceId(docId)) return res.status(400).json({ error: 'Invalid ID' });
    const verified = req.body?.verified ? 1 : 0;
    db.prepare('UPDATE company_documents SET verified = ? WHERE id = ? AND tenant_id = ?').run(
      verified,
      docId,
      req.authCtx!.tenantId
    );
    res.json({ ok: true });
  });

  app.delete('/api/documents/:id', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const docId = String(req.params.id);
    if (!isValidResourceId(docId)) return res.status(400).json({ error: 'Invalid ID' });
    const existing = db
      .prepare('SELECT storage_path FROM company_documents WHERE id = ? AND tenant_id = ?')
      .get(docId, req.authCtx!.tenantId) as { storage_path?: string } | undefined;
    if (existing?.storage_path) {
      const resolved = path.resolve(existing.storage_path);
      if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          // ignore
        }
      }
    }
    db.prepare('DELETE FROM company_documents WHERE id = ? AND tenant_id = ?').run(docId, req.authCtx!.tenantId);
    res.json({ ok: true });
  });

  // --- COMPLIANCE ENGINE ---
  app.post('/api/tenders/:id/compliance/run', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    const profileId = String(req.body?.profileId ?? '');
    if (!isValidResourceId(tenderId) || !isValidResourceId(profileId)) {
      return res.status(400).json({ error: 'Valid tenderId and profileId required' });
    }

    const tenderRow = db
      .prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?')
      .get(tenderId, ctx.tenantId) as Record<string, unknown> | undefined;
    const profileRow = db
      .prepare('SELECT * FROM company_profiles WHERE id = ? AND tenant_id = ?')
      .get(profileId, ctx.tenantId) as Record<string, unknown> | undefined;
    if (!tenderRow || !profileRow) {
      return res.status(404).json({ error: 'Tender or profile not found in workspace' });
    }

    const reqRows = db
      .prepare('SELECT * FROM extracted_requirements WHERE tender_id = ? AND tenant_id = ?')
      .all(tenderId, ctx.tenantId) as Array<Record<string, unknown>>;
    const docRows = db
      .prepare('SELECT * FROM company_documents WHERE tenant_id = ? AND profile_id = ?')
      .all(ctx.tenantId, profileId) as Array<Record<string, unknown>>;

    const requirements: ExtractedRequirement[] = reqRows.map((r) => ({
      id: String(r.id),
      tenantId: String(r.tenant_id),
      tenderId: String(r.tender_id),
      category: r.category as ExtractedRequirement['category'],
      requirementText: String(r.requirement_text),
      thresholdValue: String(r.threshold_value),
      numericThresholdBdt: r.numeric_threshold_bdt !== null ? Number(r.numeric_threshold_bdt) : null,
      requiredDocCategory: r.required_doc_category as ExtractedRequirement['requiredDocCategory'],
      isMandatory: Number(r.is_mandatory) === 1,
      sourceFilename: String(r.source_filename),
      pageNumber: Number(r.page_number),
      excerpt: String(r.excerpt),
      confidence: r.confidence as ExtractedRequirement['confidence'],
      verificationStatus: r.verification_status as ExtractedRequirement['verificationStatus'],
      createdAt: String(r.created_at),
    }));

    const checks = evaluateComplianceMatrix({
      tenantId: ctx.tenantId,
      tenderId,
      submissionDeadline: String(tenderRow.submission_deadline),
      requirements,
      profile: mapProfileRow(profileRow),
      documents: docRows.map((d) => mapDocRow(d, false)),
    });

    db.prepare('DELETE FROM compliance_checks WHERE tender_id = ? AND tenant_id = ?').run(tenderId, ctx.tenantId);

    const insertChk = db.prepare(
      `INSERT INTO compliance_checks (id, tenant_id, tender_id, profile_id, requirement_id, requirement_text, category, status, matched_document_id, matched_document_title, source_reference, available_evidence, missing_evidence, recommended_action, gap_summary, risk_level, requires_human_review, reviewed_by, reviewed_at, human_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const saved = checks.map((c) => {
      const id = genId('chk');
      insertChk.run(
        id,
        c.tenantId,
        c.tenderId,
        c.profileId,
        c.requirementId,
        c.requirementText,
        c.category,
        c.status,
        c.matchedDocumentId,
        c.matchedDocumentTitle,
        c.sourceReference ?? '',
        c.availableEvidence ?? '',
        c.missingEvidence ?? '',
        c.recommendedAction ?? '',
        c.gapSummary,
        c.riskLevel,
        c.requiresHumanReview ? 1 : 0,
        c.reviewedBy,
        c.reviewedAt,
        c.humanNote
      );
      return { id, ...c };
    });

    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'COMPLIANCE_MATRIX_RUN',
      resourceType: 'TENDER',
      resourceId: tenderId,
      details: `Evaluated ${saved.length} requirements against profile ${profileId}`,
    });

    res.json({ compliance: saved });
  });

  app.patch('/api/compliance/:id', requireAuth, requirePerm('APPROVE_COMPLIANCE_OR_BID'), (req, res) => {
    const chkId = String(req.params.id);
    if (!isValidResourceId(chkId)) return res.status(400).json({ error: 'Invalid ID' });

    const status = String(req.body?.status ?? 'MET');
    const humanNote = String(req.body?.humanNote ?? '').slice(0, 600);
    const requiresHumanReview = req.body?.requiresHumanReview ? 1 : 0;

    db.prepare(
      `UPDATE compliance_checks SET status = ?, human_note = ?, requires_human_review = ?, reviewed_by = ?, reviewed_at = ?
       WHERE id = ? AND tenant_id = ?`
    ).run(
      status,
      humanNote,
      requiresHumanReview,
      req.authCtx!.fullName,
      new Date().toISOString(),
      chkId,
      req.authCtx!.tenantId
    );
    res.json({ ok: true });
  });

  // --- DETERMINISTIC BOQ ENGINE & EXPORTS ---
  app.get('/api/tenders/:id/boq', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const row = db
      .prepare('SELECT * FROM boq_models WHERE tender_id = ? AND tenant_id = ?')
      .get(tenderId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;

    if (!row) {
      const defaultAssumptions: BOQAssumptions = {
        currency: 'BDT',
        overheadPct: 6.5,
        contingencyPct: 3.0,
        vatPct: 7.5,
        aitPct: 5.0,
        profitMarginPct: 10.0,
      };
      const defaultItems: BOQLineItem[] = [];
      return res.json({
        assumptions: defaultAssumptions,
        items: defaultItems,
        summary: computeBOQSummary(defaultItems, defaultAssumptions),
      });
    }

    const assumptions = safeJsonParse<BOQAssumptions>(String(row.assumptions_json), {
      currency: 'BDT',
      overheadPct: 6.5,
      contingencyPct: 3.0,
      vatPct: 7.5,
      aitPct: 5.0,
      profitMarginPct: 10.0,
    });
    const items = safeJsonParse<BOQLineItem[]>(String(row.items_json), []);
    return res.json({
      assumptions,
      items,
      summary: computeBOQSummary(items, assumptions),
      updatedAt: row.updated_at,
    });
  });

  app.put('/api/tenders/:id/boq', requireAuth, requirePerm('EDIT_BOQ'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const tender = db.prepare('SELECT id FROM tenders WHERE id = ? AND tenant_id = ?').get(tenderId, ctx.tenantId);
    if (!tender) return res.status(404).json({ error: 'Tender not found' });

    const items: BOQLineItem[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const assumptions: BOQAssumptions = {
      currency: req.body?.assumptions?.currency === 'USD' ? 'USD' : 'BDT',
      overheadPct: Number(req.body?.assumptions?.overheadPct ?? 6.5),
      contingencyPct: Number(req.body?.assumptions?.contingencyPct ?? 3.0),
      vatPct: Number(req.body?.assumptions?.vatPct ?? 7.5),
      aitPct: Number(req.body?.assumptions?.aitPct ?? 5.0),
      profitMarginPct: Number(req.body?.assumptions?.profitMarginPct ?? 10.0),
    };

    const summary = computeBOQSummary(items, assumptions);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO boq_models (id, tenant_id, tender_id, assumptions_json, items_json, summary_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(tenant_id, tender_id) DO UPDATE SET
         assumptions_json = excluded.assumptions_json,
         items_json = excluded.items_json,
         summary_json = excluded.summary_json,
         updated_at = excluded.updated_at`
    ).run(
      genId('boqm'),
      ctx.tenantId,
      tenderId,
      JSON.stringify(assumptions),
      JSON.stringify(items),
      JSON.stringify(summary),
      now
    );

    res.json({ assumptions, items, summary, updatedAt: now });
  });

  app.get('/api/tenders/:id/boq/export', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const tenderId = String(req.params.id);
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const row = db
      .prepare('SELECT * FROM boq_models WHERE tender_id = ? AND tenant_id = ?')
      .get(tenderId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'No BOQ model saved for this tender' });

    const assumptions = safeJsonParse<BOQAssumptions>(String(row.assumptions_json), {
      currency: 'BDT',
      overheadPct: 6.5,
      contingencyPct: 3.0,
      vatPct: 7.5,
      aitPct: 5.0,
      profitMarginPct: 10.0,
    });
    const items = safeJsonParse<BOQLineItem[]>(String(row.items_json), []);
    const summary = computeBOQSummary(items, assumptions);

    const sheetRows = summary.lines.map((l) => ({
      'Item No': l.itemNo,
      Description: l.description,
      Unit: l.unit,
      Quantity: l.quantity,
      'Material / Unit': l.materialUnitCost,
      'Labour / Unit': l.labourUnitCost,
      'Equipment / Unit': l.equipmentUnitCost,
      'Transport / Unit': l.transportUnitCost,
      'Direct Unit Cost': l.directUnitCost,
      'Direct Line Total': l.directTotalCost,
      'Quoted Unit Rate (Incl. Tax/Margin)': l.quotedUnitRate,
      'Quoted Line Total': l.quotedLineTotal,
      'Supplier Quote Ref': l.supplierQuoteRef ?? '',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, 'BOQ_Pricing');

    const scenarioSheet = XLSX.utils.json_to_sheet(
      summary.scenarios.map((s) => ({
        Scenario: s.name,
        'Overhead %': s.overheadPct,
        'Contingency %': s.contingencyPct,
        'Profit Markup %': s.profitMarginPct,
        'Net Profit': s.netProfitAmount,
        'Final Quoted Bid': s.quotedBidTotal,
        'Effective Margin %': s.effectiveMarginOnBidPct,
      }))
    );
    XLSX.utils.book_append_sheet(wb, scenarioSheet, 'Scenarios');

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="BOQ_${tenderId}.csv"`);
      return res.send(csv);
    }

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="BOQ_${tenderId}.xlsx"`);
    return res.send(buf);
  });

  app.post(
    '/api/tenders/:id/boq/import',
    requireAuth,
    requirePerm('EDIT_BOQ'),
    upload.single('file'),
    (req, res) => {
      const ctx = req.authCtx!;
      const tenderId = String(req.params.id);
      if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

      const tender = db
        .prepare('SELECT id FROM tenders WHERE id = ? AND tenant_id = ?')
        .get(tenderId, ctx.tenantId);
      if (!tender) return res.status(404).json({ error: 'Tender not found' });

      if (!req.file) {
        return res.status(400).json({ error: 'No BOQ spreadsheet attached.' });
      }

      const check = validateUploadedFile(req.file.originalname, req.file.mimetype, req.file.buffer);
      if (!check.valid || !['xlsx', 'xls', 'csv'].includes(check.extension)) {
        return res.status(400).json({
          error: check.error || 'Only Excel (.xlsx, .xls) or CSV (.csv) files are allowed for BOQ import.',
        });
      }

      try {
        const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
        const firstSheetName = wb.SheetNames[0];
        if (!firstSheetName) {
          return res.status(400).json({ error: 'Uploaded spreadsheet contains no sheets.' });
        }
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheetName], {
          defval: '',
        });

        const pickVal = (row: Record<string, unknown>, candidates: string[]): unknown => {
          const keys = Object.keys(row);
          for (const cand of candidates) {
            const matched = keys.find((k) => k.trim().toLowerCase() === cand || k.trim().toLowerCase().includes(cand));
            if (matched !== undefined && row[matched] !== '') return row[matched];
          }
          return undefined;
        };

        const toNum = (val: unknown, fallback = 0): number => {
          if (val === undefined || val === null || val === '') return fallback;
          const cleaned = String(val).replace(/[৳$,\s]/g, '');
          const n = Number(cleaned);
          return Number.isFinite(n) && n >= 0 ? n : fallback;
        };

        const items: BOQLineItem[] = rawRows
          .map((row, idx): BOQLineItem | null => {
            const desc = String(
              pickVal(row, ['description', 'item description', 'particulars', 'work item', 'name']) ?? ''
            ).trim();
            if (!desc) return null;
            const itemNo = String(pickVal(row, ['item no', 'item', 'sl', 'code']) ?? `${idx + 1}.01`).trim();
            const unit = String(pickVal(row, ['unit', 'uom']) ?? 'unit').trim();
            const quantity = toNum(pickVal(row, ['quantity', 'qty']), 1);
            const materialUnitCost = toNum(
              pickVal(row, ['material / unit', 'material', 'unit price', 'unit rate', 'rate']),
              0
            );
            const labourUnitCost = toNum(pickVal(row, ['labour / unit', 'labour', 'labor']), 0);
            const equipmentUnitCost = toNum(
              pickVal(row, ['equipment / unit', 'equipment', 'other expenses', 'other']),
              0
            );
            const transportUnitCost = toNum(pickVal(row, ['transport / unit', 'transport']), 0);
            const supplierQuoteRef = String(pickVal(row, ['supplier quote ref', 'supplier', 'ref']) ?? '').trim();

            return {
              id: genId('boq'),
              itemNo: itemNo.slice(0, 30),
              description: desc.slice(0, 400),
              unit: unit.slice(0, 24),
              quantity,
              materialUnitCost,
              labourUnitCost,
              equipmentUnitCost,
              transportUnitCost,
              supplierQuoteRef,
            };
          })
          .filter((x): x is BOQLineItem => x !== null);

        if (items.length === 0) {
          return res.status(400).json({
            error:
              'No valid BOQ line items found. Ensure columns include Description, Unit, Quantity, and cost columns (Material, Labour, Equipment/Other, Transport).',
          });
        }

        const existingBoq = db
          .prepare('SELECT assumptions_json FROM boq_models WHERE tender_id = ? AND tenant_id = ?')
          .get(tenderId, ctx.tenantId) as { assumptions_json: string } | undefined;

        const assumptions: BOQAssumptions = existingBoq
          ? safeJsonParse<BOQAssumptions>(existingBoq.assumptions_json, {
              currency: 'BDT',
              overheadPct: 6.5,
              contingencyPct: 3.0,
              vatPct: 7.5,
              aitPct: 5.0,
              profitMarginPct: 10.0,
            })
          : {
              currency: 'BDT',
              overheadPct: 6.5,
              contingencyPct: 3.0,
              vatPct: 7.5,
              aitPct: 5.0,
              profitMarginPct: 10.0,
            };

        const summary = computeBOQSummary(items, assumptions);
        const now = new Date().toISOString();

        db.prepare(
          `INSERT INTO boq_models (id, tenant_id, tender_id, assumptions_json, items_json, summary_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(tenant_id, tender_id) DO UPDATE SET
             assumptions_json = excluded.assumptions_json,
             items_json = excluded.items_json,
             summary_json = excluded.summary_json,
             updated_at = excluded.updated_at`
        ).run(genId('boqm'), ctx.tenantId, tenderId, JSON.stringify(assumptions), JSON.stringify(items), JSON.stringify(summary), now);

        writeAuditLog({
          id: genId('aud'),
          tenantId: ctx.tenantId,
          actorUserId: ctx.userId,
          actorEmail: ctx.email,
          action: 'BOQ_IMPORTED',
          resourceType: 'TENDER',
          resourceId: tenderId,
          details: `Imported ${items.length} BOQ line items from ${req.file.originalname}`,
        });

        return res.status(201).json({ assumptions, items, summary, importedCount: items.length, updatedAt: now });
      } catch (err) {
        return res.status(422).json({
          error: `Failed to parse BOQ spreadsheet: ${err instanceof Error ? err.message : 'Invalid file'}`,
        });
      }
    }
  );

  // --- BID PREPARATION WORKSPACE & DOCX EXPORT ---
  app.get('/api/tenders/:id/bid', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const proposal = db
      .prepare('SELECT * FROM bid_proposals WHERE tender_id = ? AND tenant_id = ?')
      .get(tenderId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;

    if (!proposal) return res.json({ proposal: null, versions: [] });

    const versions = db
      .prepare('SELECT * FROM bid_versions WHERE proposal_id = ? AND tenant_id = ? ORDER BY version_number DESC')
      .all(String(proposal.id), req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    return res.json({
      proposal: {
        id: proposal.id,
        tenantId: proposal.tenant_id,
        tenderId: proposal.tender_id,
        profileId: proposal.profile_id,
        title: proposal.title,
        approvalStatus: proposal.approval_status,
        approvedBy: proposal.approved_by,
        approvedAt: proposal.approved_at,
        sections: safeJsonParse(String(proposal.sections_json), []),
        updatedAt: proposal.updated_at,
      },
      versions: versions.map((v) => ({
        id: v.id,
        proposalId: v.proposal_id,
        versionNumber: Number(v.version_number),
        changeNote: v.change_note,
        editorName: v.editor_name,
        snapshotSections: safeJsonParse(String(v.snapshot_sections_json), []),
        createdAt: v.created_at,
      })),
    });
  });

  app.post('/api/tenders/:id/bid/draft', requireAuth, requirePerm('RUN_AI'), rateLimit(15, 60_000), async (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    const profileId = String(req.body?.profileId ?? '');
    const language = req.body?.language === 'bn' ? 'bn' : 'en';
    if (!isValidResourceId(tenderId) || !isValidResourceId(profileId)) {
      return res.status(400).json({ error: 'Valid tenderId and profileId required' });
    }

    const tenant = db
      .prepare('SELECT ai_credits_limit, ai_credits_used FROM tenants WHERE id = ?')
      .get(ctx.tenantId) as { ai_credits_limit: number; ai_credits_used: number };
    if (tenant.ai_credits_used >= tenant.ai_credits_limit) {
      return res.status(402).json({ error: 'AI credit limit exhausted. Upgrade plan in Billing.' });
    }

    const tenderRow = db.prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?').get(tenderId, ctx.tenantId) as Record<string, unknown> | undefined;
    const profileRow = db.prepare('SELECT * FROM company_profiles WHERE id = ? AND tenant_id = ?').get(profileId, ctx.tenantId) as Record<string, unknown> | undefined;
    if (!tenderRow || !profileRow) return res.status(404).json({ error: 'Tender or profile not found' });

    const docRows = db.prepare('SELECT * FROM company_documents WHERE profile_id = ? AND tenant_id = ?').all(profileId, ctx.tenantId) as Array<Record<string, unknown>>;
    const reqRows = db.prepare('SELECT * FROM extracted_requirements WHERE tender_id = ? AND tenant_id = ?').all(tenderId, ctx.tenantId) as Array<Record<string, unknown>>;

    try {
      const generated = await generateBidDraftWithAI({
        tender: mapTenderRow(tenderRow),
        profile: mapProfileRow(profileRow),
        documents: docRows.map((d) => mapDocRow(d, false)),
        requirements: reqRows.map((r) => ({
          id: String(r.id),
          tenantId: String(r.tenant_id),
          tenderId: String(r.tender_id),
          category: r.category as ExtractedRequirement['category'],
          requirementText: String(r.requirement_text),
          thresholdValue: String(r.threshold_value),
          numericThresholdBdt: r.numeric_threshold_bdt !== null ? Number(r.numeric_threshold_bdt) : null,
          requiredDocCategory: r.required_doc_category as ExtractedRequirement['requiredDocCategory'],
          isMandatory: Number(r.is_mandatory) === 1,
          sourceFilename: String(r.source_filename),
          pageNumber: Number(r.page_number),
          excerpt: String(r.excerpt),
          confidence: r.confidence as ExtractedRequirement['confidence'],
          verificationStatus: r.verification_status as ExtractedRequirement['verificationStatus'],
          createdAt: String(r.created_at),
        })),
        language,
      });

      const now = new Date().toISOString();
      const sections: BidSection[] = generated.map((g, i) => ({
        id: `sec_${i + 1}`,
        title: g.title,
        content: g.content.startsWith('[DRAFT') ? g.content : `[DRAFT - HUMAN REVIEW REQUIRED]\n\n${g.content}`,
        groundedSources: g.groundedSources ?? [],
        isAiDraft: true,
        requiresHumanReview: true,
        lastEditedBy: ctx.fullName,
        updatedAt: now,
      }));

      const proposalId = genId('bid');
      db.prepare(
        `INSERT INTO bid_proposals (id, tenant_id, tender_id, profile_id, title, approval_status, approved_by, approved_at, sections_json, updated_at)
         VALUES (?, ?, ?, ?, ?, 'DRAFT', NULL, NULL, ?, ?)
         ON CONFLICT(tenant_id, tender_id) DO UPDATE SET
           profile_id = excluded.profile_id,
           approval_status = 'DRAFT',
           approved_by = NULL,
           approved_at = NULL,
           sections_json = excluded.sections_json,
           updated_at = excluded.updated_at`
      ).run(
        proposalId,
        ctx.tenantId,
        tenderId,
        profileId,
        `Technical Proposal — ${String(tenderRow.title).slice(0, 120)}`,
        JSON.stringify(sections),
        now
      );

      const savedProp = db.prepare('SELECT id FROM bid_proposals WHERE tender_id = ? AND tenant_id = ?').get(tenderId, ctx.tenantId) as { id: string };
      const maxVer = db.prepare('SELECT MAX(version_number) as v FROM bid_versions WHERE proposal_id = ?').get(savedProp.id) as { v: number | null };
      const nextVer = (maxVer?.v ?? 0) + 1;

      db.prepare(
        `INSERT INTO bid_versions (id, tenant_id, proposal_id, version_number, change_note, editor_name, snapshot_sections_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(genId('ver'), ctx.tenantId, savedProp.id, nextVer, 'Generated grounded AI proposal draft', ctx.fullName, JSON.stringify(sections), now);

      db.prepare('UPDATE tenants SET ai_credits_used = ai_credits_used + 1 WHERE id = ?').run(ctx.tenantId);

      return res.json({ sections, versionNumber: nextVer });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Bid draft generation failed' });
    }
  });

  app.put('/api/tenders/:id/bid', requireAuth, requirePerm('EDIT_BID'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const sections: BidSection[] = Array.isArray(req.body?.sections) ? req.body.sections : [];
    const profileId = String(req.body?.profileId ?? '');
    const changeNote = String(req.body?.changeNote || 'Manual team revision').slice(0, 200);
    const title = String(req.body?.title || 'Technical Bid Proposal').slice(0, 200);
    const now = new Date().toISOString();

    const existing = db.prepare('SELECT id FROM bid_proposals WHERE tender_id = ? AND tenant_id = ?').get(tenderId, ctx.tenantId) as { id: string } | undefined;
    const proposalId = existing?.id ?? genId('bid');

    if (!existing) {
      if (!isValidResourceId(profileId)) return res.status(400).json({ error: 'profileId required' });
      db.prepare(
        `INSERT INTO bid_proposals (id, tenant_id, tender_id, profile_id, title, approval_status, sections_json, updated_at)
         VALUES (?, ?, ?, ?, ?, 'IN_REVIEW', ?, ?)`
      ).run(proposalId, ctx.tenantId, tenderId, profileId, title, JSON.stringify(sections), now);
    } else {
      db.prepare(
        `UPDATE bid_proposals SET title = ?, sections_json = ?, approval_status = 'IN_REVIEW', updated_at = ?
         WHERE id = ? AND tenant_id = ?`
      ).run(title, JSON.stringify(sections), now, proposalId, ctx.tenantId);
    }

    const maxVer = db.prepare('SELECT MAX(version_number) as v FROM bid_versions WHERE proposal_id = ?').get(proposalId) as { v: number | null };
    const nextVer = (maxVer?.v ?? 0) + 1;
    db.prepare(
      `INSERT INTO bid_versions (id, tenant_id, proposal_id, version_number, change_note, editor_name, snapshot_sections_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(genId('ver'), ctx.tenantId, proposalId, nextVer, changeNote, ctx.fullName, JSON.stringify(sections), now);

    res.json({ ok: true, versionNumber: nextVer });
  });

  app.post('/api/tenders/:id/bid/approve', requireAuth, requirePerm('APPROVE_COMPLIANCE_OR_BID'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE bid_proposals SET approval_status = 'APPROVED_FOR_EXPORT', approved_by = ?, approved_at = ?, updated_at = ?
       WHERE tender_id = ? AND tenant_id = ?`
    ).run(ctx.fullName, now, now, tenderId, ctx.tenantId);

    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'BID_APPROVED_BY_HUMAN',
      resourceType: 'TENDER',
      resourceId: tenderId,
      details: `Proposal approved for manual e-GP submission prep by ${ctx.fullName}`,
    });

    res.json({ ok: true, approvedBy: ctx.fullName, approvedAt: now });
  });

  app.get('/api/tenders/:id/bid/export', requireAuth, requirePerm('READ_WORKSPACE'), async (req, res) => {
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });

    const proposal = db
      .prepare('SELECT * FROM bid_proposals WHERE tender_id = ? AND tenant_id = ?')
      .get(tenderId, req.authCtx!.tenantId) as Record<string, unknown> | undefined;
    if (!proposal) return res.status(404).json({ error: 'No proposal found for this tender' });

    const sections = safeJsonParse<BidSection[]>(String(proposal.sections_json), []);
    const isApproved = proposal.approval_status === 'APPROVED_FOR_EXPORT';

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: String(proposal.title),
              heading: HeadingLevel.TITLE,
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: isApproved
                    ? `Human-Reviewed & Approved by ${proposal.approved_by} (${proposal.approved_at})`
                    : 'UNAPPROVED DRAFT — HUMAN REVIEW MANDATORY PRIOR TO E-GP SUBMISSION',
                  bold: true,
                  color: isApproved ? '166534' : 'B45309',
                }),
              ],
            }),
            ...sections.flatMap((sec) => [
              new Paragraph({
                text: sec.title,
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 300, after: 120 },
              }),
              ...sec.content.split('\n').map(
                (line) =>
                  new Paragraph({
                    text: line,
                    spacing: { after: 80 },
                  })
              ),
            ]),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="Bid_Proposal_${tenderId}.docx"`);
    return res.send(buffer);
  });

  // --- TENDER ANALYSIS REPORT (JSON, DOCX, MARKDOWN) ---
  function buildTenderAnalysisReport(tenantId: string, tenderId: string) {
    const tenderRow = db
      .prepare('SELECT * FROM tenders WHERE id = ? AND tenant_id = ?')
      .get(tenderId, tenantId) as Record<string, unknown> | undefined;
    if (!tenderRow) return null;

    const tender = mapTenderRow(tenderRow);
    const reqRows = db
      .prepare('SELECT * FROM extracted_requirements WHERE tender_id = ? AND tenant_id = ? ORDER BY page_number ASC')
      .all(tenderId, tenantId) as Array<Record<string, unknown>>;
    const chkRows = db
      .prepare('SELECT * FROM compliance_checks WHERE tender_id = ? AND tenant_id = ?')
      .all(tenderId, tenantId) as Array<Record<string, unknown>>;
    const fileRows = db
      .prepare('SELECT id, filename, page_count, ocr_used, created_at FROM tender_files WHERE tender_id = ? AND tenant_id = ?')
      .all(tenderId, tenantId) as Array<Record<string, unknown>>;

    const requirements = reqRows.map((r) => ({
      id: String(r.id),
      category: String(r.category),
      requirementText: String(r.requirement_text),
      thresholdValue: String(r.threshold_value || ''),
      isMandatory: Number(r.is_mandatory) === 1,
      sourceFilename: String(r.source_filename),
      pageNumber: Number(r.page_number),
      excerpt: String(r.excerpt),
      confidence: String(r.confidence),
      verificationStatus: String(r.verification_status),
      checklistStatus: String(r.checklist_status || 'PENDING'),
      checklistNote: String(r.checklist_note || ''),
    }));

    const complianceFindings = chkRows.map((c) => ({
      id: String(c.id),
      requirementText: String(c.requirement_text),
      category: String(c.category),
      status: String(c.status),
      riskLevel: String(c.risk_level),
      sourceReference: String(c.source_reference || ''),
      availableEvidence: String(c.available_evidence || ''),
      missingEvidence: String(c.missing_evidence || ''),
      recommendedAction: String(c.recommended_action || ''),
      gapSummary: String(c.gap_summary),
    }));

    const missingDocuments = [
      ...requirements
        .filter((r) => r.checklistStatus === 'MISSING' || r.checklistStatus === 'NEEDS_REVIEW')
        .map((r) => ({
          item: r.requirementText,
          status: r.checklistStatus,
          source: `${r.sourceFilename} p.${r.pageNumber}`,
          note: r.checklistNote || 'Marked on requirement checklist',
        })),
      ...complianceFindings
        .filter((c) => c.status === 'MISSING' || c.status === 'EXPIRING_SOON' || c.status === 'PARTIAL')
        .map((c) => ({
          item: c.requirementText,
          status: c.status,
          source: c.sourceReference || 'Compliance matrix',
          note: c.missingEvidence || c.gapSummary,
        })),
    ];

    const daysLeft = Math.ceil((Date.parse(tender.submissionDeadline) - Date.now()) / 86_400_000);
    const deadlines = [
      {
        label: 'Bid Submission Deadline',
        date: tender.submissionDeadline.slice(0, 16).replace('T', ' '),
        urgency: daysLeft <= 7 ? 'HIGH' : 'NORMAL',
        note: Number.isFinite(daysLeft) ? `${daysLeft} day(s) remaining` : 'Verify deadline in TDS',
      },
      {
        label: 'Bid / Tender Security Obligation',
        date: tender.tenderSecurityBdt ? `BDT ${tender.tenderSecurityBdt.toLocaleString()}` : String(tender.analysisMetadata?.bidSecurityText || 'Not found in document'),
        urgency: 'HIGH',
        note: 'Verify Pay Order / Bank Guarantee validity (+28 days beyond bid validity)',
      },
      {
        label: 'Performance Security Rate',
        date: tender.performanceSecurityPct !== null ? `${tender.performanceSecurityPct}%` : String(tender.analysisMetadata?.performanceSecurityText || 'Not found in document'),
        urgency: 'NORMAL',
        note: 'Applies upon Notification of Award (NOA)',
      },
    ];

    const risks: Array<{ severity: string; title: string; detail: string }> = [];
    for (const c of complianceFindings) {
      if (c.riskLevel === 'CRITICAL' || c.riskLevel === 'HIGH') {
        risks.push({
          severity: c.riskLevel,
          title: `${c.category}: ${c.status}`,
          detail: c.gapSummary,
        });
      }
    }
    for (const r of requirements) {
      if (r.verificationStatus === 'AMBIGUOUS_HUMAN_REVIEW' || r.confidence === 'LOW') {
        risks.push({
          severity: 'MEDIUM',
          title: `Unverified / Ambiguous Clause (${r.sourceFilename} p.${r.pageNumber})`,
          detail: r.requirementText,
        });
      }
    }
    if (requirements.length === 0) {
      risks.push({
        severity: 'MEDIUM',
        title: 'AI Extraction Not Yet Executed',
        detail: 'Upload tender documents and run Gemini AI extraction before making a Go/No-Go decision.',
      });
    }

    const recommendedActions = Array.from(
      new Set([
        ...complianceFindings
          .filter((c) => c.status !== 'MET' && c.recommendedAction)
          .map((c) => c.recommendedAction),
        ...(requirements.some((r) => r.verificationStatus !== 'VERIFIED')
          ? ['Verify all UNVERIFIED / AMBIGUOUS extracted clauses against the original tender PDF page citations.']
          : []),
        'Confirm e-GP submission timeline, Pay Order / BG lead time, and human reviewer approval before submission.',
      ])
    );

    return {
      generatedAt: new Date().toISOString(),
      disclaimer:
        'Decision-support analysis only. Human legal, technical, and financial verification against the official tender document is mandatory prior to submission.',
      overview: {
        tenderId: tender.id,
        tenderRef: tender.tenderRef,
        title: tender.title,
        procuringEntity: tender.procuringEntity,
        location: String(tender.analysisMetadata?.projectLocation || tender.district || 'Not found in document'),
        procurementMethod: tender.procurementMethod,
        estimatedValue: tender.estimatedValueBdt
          ? `BDT ${tender.estimatedValueBdt.toLocaleString()}`
          : String(tender.analysisMetadata?.estimatedValueText || 'Not found in document'),
        submissionDeadline: tender.submissionDeadline,
        summary: tender.summary || String(tender.analysisMetadata?.summary || 'Not found in document'),
        evaluationSummary: String(tender.analysisMetadata?.evaluationSummary || 'Not found in document'),
        submissionInstructions: String(tender.analysisMetadata?.submissionInstructions || 'Not found in document'),
        uploadedFilesCount: fileRows.length,
        uploadedFiles: fileRows.map((f) => ({
          filename: String(f.filename),
          pageCount: Number(f.page_count),
          ocrUsed: Number(f.ocr_used) === 1,
        })),
      },
      eligibilityRequirements: requirements,
      missingDocuments,
      complianceFindings,
      deadlines,
      importantRisks: risks,
      recommendedNextActions: recommendedActions,
    };
  }

  app.get('/api/tenders/:id/report', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const tenderId = String(req.params.id);
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });
    const report = buildTenderAnalysisReport(req.authCtx!.tenantId, tenderId);
    if (!report) return res.status(404).json({ error: 'Tender not found' });
    return res.json({ report });
  });

  app.get('/api/tenders/:id/report/export', requireAuth, requirePerm('READ_WORKSPACE'), async (req, res) => {
    const tenderId = String(req.params.id);
    const format = req.query.format === 'md' ? 'md' : 'docx';
    if (!isValidResourceId(tenderId)) return res.status(400).json({ error: 'Invalid ID' });
    const report = buildTenderAnalysisReport(req.authCtx!.tenantId, tenderId);
    if (!report) return res.status(404).json({ error: 'Tender not found' });

    if (format === 'md') {
      const md = [
        `# Tender Analysis Report — ${report.overview.tenderRef}`,
        `**Title:** ${report.overview.title}`,
        `**Procuring Entity:** ${report.overview.procuringEntity}`,
        `**Location:** ${report.overview.location}`,
        `**Estimated Value:** ${report.overview.estimatedValue}`,
        `**Submission Deadline:** ${report.overview.submissionDeadline}`,
        `**Generated:** ${report.generatedAt}`,
        '',
        `> ${report.disclaimer}`,
        '',
        '## 1. Tender Overview',
        report.overview.summary,
        '',
        '## 2. Eligibility & Requirements',
        ...(report.eligibilityRequirements.length
          ? report.eligibilityRequirements.map(
              (r, i) =>
                `${i + 1}. **[${r.category}]** ${r.requirementText} *(Source: ${r.sourceFilename} p.${r.pageNumber} · Checklist: ${r.checklistStatus} · Verification: ${r.verificationStatus})*`
            )
          : ['No requirements extracted yet.']),
        '',
        '## 3. Missing Documents & Gaps',
        ...(report.missingDocuments.length
          ? report.missingDocuments.map((m) => `- **${m.item}** (${m.status}) — ${m.note} [${m.source}]`)
          : ['No missing documents flagged.']),
        '',
        '## 4. Compliance Findings',
        ...(report.complianceFindings.length
          ? report.complianceFindings.map(
              (c) => `- **${c.status} [${c.riskLevel}]** ${c.requirementText} — ${c.gapSummary}`
            )
          : ['Compliance evaluation has not been executed yet.']),
        '',
        '## 5. Deadlines & Securities',
        ...report.deadlines.map((d) => `- **${d.label}:** ${d.date} (${d.note})`),
        '',
        '## 6. Important Risks',
        ...report.importantRisks.map((rk) => `- **[${rk.severity}] ${rk.title}:** ${rk.detail}`),
        '',
        '## 7. Recommended Next Actions',
        ...report.recommendedNextActions.map((act, i) => `${i + 1}. ${act}`),
      ].join('\n');

      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="Tender_Report_${tenderId}.md"`);
      return res.send(md);
    }

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: `Tender Analysis Report — ${report.overview.tenderRef}`, heading: HeadingLevel.TITLE }),
            new Paragraph({ text: report.overview.title, heading: HeadingLevel.HEADING_2 }),
            new Paragraph({
              children: [new TextRun({ text: report.disclaimer, italics: true, color: 'B45309' })],
              spacing: { after: 200 },
            }),
            new Paragraph({ text: '1. Tender Overview', heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ text: `Procuring Entity: ${report.overview.procuringEntity}` }),
            new Paragraph({ text: `Location: ${report.overview.location}` }),
            new Paragraph({ text: `Estimated Value: ${report.overview.estimatedValue}` }),
            new Paragraph({ text: `Submission Deadline: ${report.overview.submissionDeadline}` }),
            new Paragraph({ text: `Summary: ${report.overview.summary}`, spacing: { after: 160 } }),
            new Paragraph({ text: '2. Eligibility & Requirements', heading: HeadingLevel.HEADING_1 }),
            ...(report.eligibilityRequirements.length
              ? report.eligibilityRequirements.map(
                  (r, i) =>
                    new Paragraph({
                      text: `${i + 1}. [${r.category}] ${r.requirementText} (Source: ${r.sourceFilename} p.${r.pageNumber} | Checklist: ${r.checklistStatus})`,
                      spacing: { after: 80 },
                    })
                )
              : [new Paragraph({ text: 'No requirements extracted yet.' })]),
            new Paragraph({ text: '3. Missing Documents & Gaps', heading: HeadingLevel.HEADING_1 }),
            ...(report.missingDocuments.length
              ? report.missingDocuments.map(
                  (m) => new Paragraph({ text: `• ${m.item} [${m.status}] — ${m.note}`, spacing: { after: 60 } })
                )
              : [new Paragraph({ text: 'No missing documents flagged.' })]),
            new Paragraph({ text: '4. Compliance Findings', heading: HeadingLevel.HEADING_1 }),
            ...(report.complianceFindings.length
              ? report.complianceFindings.map(
                  (c) =>
                    new Paragraph({
                      text: `• [${c.status} / ${c.riskLevel}] ${c.requirementText} — ${c.gapSummary}`,
                      spacing: { after: 60 },
                    })
                )
              : [new Paragraph({ text: 'Compliance evaluation not run yet.' })]),
            new Paragraph({ text: '5. Key Deadlines & Securities', heading: HeadingLevel.HEADING_1 }),
            ...report.deadlines.map((d) => new Paragraph({ text: `• ${d.label}: ${d.date} (${d.note})` })),
            new Paragraph({ text: '6. Important Risks', heading: HeadingLevel.HEADING_1 }),
            ...report.importantRisks.map((rk) => new Paragraph({ text: `• [${rk.severity}] ${rk.title}: ${rk.detail}` })),
            new Paragraph({ text: '7. Recommended Next Actions', heading: HeadingLevel.HEADING_1 }),
            ...report.recommendedNextActions.map((act, i) => new Paragraph({ text: `${i + 1}. ${act}` })),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="Tender_Report_${tenderId}.docx"`);
    return res.send(buffer);
  });

  // --- TASKS, NOTES, NOTIFICATIONS ---
  app.post('/api/tenders/:id/tasks', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    const title = String(req.body?.title ?? '').trim();
    if (!isValidResourceId(tenderId) || !title) return res.status(400).json({ error: 'Invalid input' });

    const id = genId('tsk');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO tasks (id, tenant_id, tender_id, title, assignee_name, due_date, priority, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'TODO', ?)`
    ).run(
      id,
      ctx.tenantId,
      tenderId,
      title,
      String(req.body?.assigneeName || ctx.fullName),
      String(req.body?.dueDate || now.slice(0, 10)),
      String(req.body?.priority || 'MEDIUM'),
      now
    );
    res.status(201).json({ id });
  });

  app.patch('/api/tasks/:id', requireAuth, requirePerm('WRITE_TENDERS'), (req, res) => {
    const taskId = String(req.params.id);
    if (!isValidResourceId(taskId)) return res.status(400).json({ error: 'Invalid ID' });
    db.prepare('UPDATE tasks SET status = ? WHERE id = ? AND tenant_id = ?').run(
      String(req.body?.status || 'DONE'),
      taskId,
      req.authCtx!.tenantId
    );
    res.json({ ok: true });
  });

  app.post('/api/tenders/:id/notes', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const ctx = req.authCtx!;
    const tenderId = String(req.params.id);
    const body = String(req.body?.body ?? '').trim().slice(0, 1500);
    if (!isValidResourceId(tenderId) || !body) return res.status(400).json({ error: 'Invalid note' });

    const id = genId('nte');
    db.prepare(
      `INSERT INTO notes (id, tenant_id, tender_id, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, ctx.tenantId, tenderId, ctx.fullName, body, new Date().toISOString());
    res.status(201).json({ id });
  });

  app.get('/api/notifications', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM notifications WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 60')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({
      notifications: rows.map((n) => ({
        id: n.id,
        tenantId: n.tenant_id,
        type: n.type,
        title: n.title,
        message: n.message,
        relatedId: n.related_id,
        read: Number(n.read) === 1,
        createdAt: n.created_at,
      })),
    });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const id = String(req.params.id);
    if (id === 'all') {
      db.prepare('UPDATE notifications SET read = 1 WHERE tenant_id = ?').run(req.authCtx!.tenantId);
    } else if (isValidResourceId(id)) {
      db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND tenant_id = ?').run(id, req.authCtx!.tenantId);
    }
    res.json({ ok: true });
  });

  // --- TEAM, BILLING, AUDIT, ADMIN, FEEDBACK ---
  app.get('/api/team', requireAuth, requirePerm('READ_WORKSPACE'), (req, res) => {
    const rows = db
      .prepare(
        `SELECT m.id, m.tenant_id, m.user_id, m.role, m.created_at, u.email, u.full_name
         FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = ?`
      )
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({
      members: rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        userId: r.user_id,
        email: r.email,
        fullName: r.full_name,
        role: r.role,
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/team', requireAuth, requirePerm('MANAGE_TEAM_OR_BILLING'), (req, res) => {
    const ctx = req.authCtx!;
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const fullName = String(req.body?.fullName ?? '').trim();
    const role = String(req.body?.role ?? 'BID_MANAGER') as WorkspaceRole;
    if (!email || !email.includes('@') || !fullName) {
      return res.status(400).json({ error: 'Valid email and full name required.' });
    }

    const tenant = db.prepare('SELECT max_seats FROM tenants WHERE id = ?').get(ctx.tenantId) as { max_seats: number };
    const seatCount = db.prepare('SELECT COUNT(*) as c FROM memberships WHERE tenant_id = ?').get(ctx.tenantId) as { c: number };
    if (seatCount.c >= tenant.max_seats) {
      return res.status(402).json({ error: `Seat limit reached (${tenant.max_seats}). Upgrade plan in Billing.` });
    }

    const now = new Date().toISOString();
    let user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (!user) {
      const uid = genId('usr');
      const tempPass = crypto.randomBytes(12).toString('hex');
      db.prepare(
        `INSERT INTO users (id, email, full_name, password_hash, is_super_admin, language, created_at)
         VALUES (?, ?, ?, ?, 0, 'en', ?)`
      ).run(uid, email, fullName, hashPassword(tempPass), now);
      user = { id: uid };
    }

    const memId = genId('mem');
    db.prepare(
      `INSERT OR REPLACE INTO memberships (id, tenant_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(memId, ctx.tenantId, user.id, role, now);

    writeAuditLog({
      id: genId('aud'),
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorEmail: ctx.email,
      action: 'TEAM_MEMBER_ADDED',
      resourceType: 'MEMBERSHIP',
      resourceId: memId,
      details: `Added ${email} as ${role}`,
    });

    res.status(201).json({ id: memId, userId: user.id, email, fullName, role });
  });

  app.patch('/api/team/:id', requireAuth, requirePerm('MANAGE_TEAM_OR_BILLING'), (req, res) => {
    const memId = String(req.params.id);
    const role = String(req.body?.role ?? 'VIEWER');
    if (!isValidResourceId(memId)) return res.status(400).json({ error: 'Invalid ID' });
    db.prepare('UPDATE memberships SET role = ? WHERE id = ? AND tenant_id = ?').run(role, memId, req.authCtx!.tenantId);
    res.json({ ok: true });
  });

  app.get('/api/billing', requireAuth, (req, res) => {
    const records = db
      .prepare('SELECT * FROM billing_records WHERE tenant_id = ? ORDER BY created_at DESC')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({
      plans: Object.values(PLAN_CATALOG),
      paymentGatewayConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      records: records.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        plan: r.plan,
        amountBdt: Number(r.amount_bdt),
        status: r.status,
        note: r.note,
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/billing/plan', requireAuth, requirePerm('MANAGE_TEAM_OR_BILLING'), (req, res) => {
    const ctx = req.authCtx!;
    const planTier = String(req.body?.plan ?? 'FREE') as PlanTier;
    const plan = PLAN_CATALOG[planTier];
    if (!plan) return res.status(400).json({ error: 'Invalid plan tier' });

    const now = new Date().toISOString();
    const hasGateway = Boolean(process.env.STRIPE_SECRET_KEY);

    if (plan.tier !== 'FREE' && !hasGateway) {
      // Never fabricate payment success when live gateway credentials are absent!
      const recId = genId('bil');
      db.prepare(
        `INSERT INTO billing_records (id, tenant_id, plan, amount_bdt, status, note, created_at)
         VALUES (?, ?, ?, ?, 'PENDING_GATEWAY_CONFIG', ?, ?)`
      ).run(
        recId,
        ctx.tenantId,
        plan.tier,
        plan.monthlyPriceBdt,
        'Commercial payment gateway credentials (STRIPE_SECRET_KEY / SSLCommerz) are not configured. Plan upgrade recorded as invoice/pilot request; active quota unchanged.',
        now
      );
      return res.status(202).json({
        upgraded: false,
        status: 'PENDING_GATEWAY_CONFIG',
        message:
          'Payment gateway credentials are not configured in this environment. Recorded as an invoice/pilot upgrade request without fabricating payment.',
      });
    }

    db.prepare(
      `UPDATE tenants SET plan = ?, ai_credits_limit = ?, max_profiles = ?, max_seats = ? WHERE id = ?`
    ).run(plan.tier, plan.aiCreditsLimit, plan.maxProfiles, plan.maxSeats, ctx.tenantId);

    db.prepare(
      `INSERT INTO billing_records (id, tenant_id, plan, amount_bdt, status, note, created_at)
       VALUES (?, ?, ?, ?, 'ACTIVE_FREE', ?, ?)`
    ).run(genId('bil'), ctx.tenantId, plan.tier, 0, 'Switched to Free Evaluation tier.', now);

    return res.json({ upgraded: true, plan: plan.tier });
  });

  app.get('/api/audit-logs', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;
    res.json({
      logs: rows.map((l) => ({
        id: l.id,
        tenantId: l.tenant_id,
        actorUserId: l.actor_user_id,
        actorEmail: l.actor_email,
        action: l.action,
        resourceType: l.resource_type,
        resourceId: l.resource_id,
        details: l.details,
        createdAt: l.created_at,
      })),
    });
  });

  app.get('/api/admin/overview', requireAuth, (req, res) => {
    if (!req.authCtx!.isSuperAdmin && !hasPermission(req.authCtx!.role, 'MANAGE_TEAM_OR_BILLING')) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const tenantStats = db
      .prepare(
        `SELECT COUNT(*) as total_tenders,
                SUM(CASE WHEN status = 'SUBMITTED' THEN 1 ELSE 0 END) as submitted_count
         FROM tenders WHERE tenant_id = ?`
      )
      .get(req.authCtx!.tenantId) as Record<string, number>;

    const reqStats = db
      .prepare(
        `SELECT COUNT(*) as total_reqs,
                SUM(CASE WHEN verification_status = 'VERIFIED' THEN 1 ELSE 0 END) as verified_reqs,
                SUM(CASE WHEN verification_status = 'AMBIGUOUS_HUMAN_REVIEW' THEN 1 ELSE 0 END) as ambiguous_reqs
         FROM extracted_requirements WHERE tenant_id = ?`
      )
      .get(req.authCtx!.tenantId) as Record<string, number>;

    const platformStats = req.authCtx!.isSuperAdmin
      ? (db
          .prepare('SELECT id, name, plan, ai_credits_used, ai_credits_limit, created_at FROM tenants')
          .all() as Array<Record<string, unknown>>)
      : [];

    const feedbacks = db
      .prepare('SELECT * FROM feedback_entries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.authCtx!.tenantId) as Array<Record<string, unknown>>;

    res.json({
      isSuperAdmin: req.authCtx!.isSuperAdmin,
      tenantStats,
      reqStats,
      platformTenants: platformStats,
      feedbacks,
    });
  });

  app.post('/api/feedback', requireAuth, (req, res) => {
    const ctx = req.authCtx!;
    const message = String(req.body?.message ?? '').trim().slice(0, 1200);
    const rating = Math.min(5, Math.max(1, Number(req.body?.rating ?? 5)));
    const wtpBdt = req.body?.wtpBdt ? Number(req.body.wtpBdt) : null;
    if (!message) return res.status(400).json({ error: 'Feedback message is required.' });

    const id = genId('fbk');
    db.prepare(
      `INSERT INTO feedback_entries (id, tenant_id, user_email, category, rating, wtp_bdt, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, ctx.tenantId, ctx.email, String(req.body?.category || 'PRODUCT'), rating, wtpBdt, message, new Date().toISOString());

    res.status(201).json({ id, ok: true });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT || 3000);
  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (process.env.NODE_ENV !== 'production') {
    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res
          .type('application/javascript')
          .send(
            [
              'export function createHotContext() { return { accept() {}, prune() {}, dispose() {}, invalidate() {}, on() {}, off() {}, send() {} }; }',
              'export function updateStyle(id, content) { let el = document.querySelector(\'style[data-vite-dev-id="\' + id + \'"]\'); if (!el) { el = document.createElement("style"); el.setAttribute("data-vite-dev-id", id); document.head.appendChild(el); } el.textContent = content; }',
              'export function removeStyle(id) { document.querySelector(\'style[data-vite-dev-id="\' + id + \'"]\')?.remove(); }',
              'export function injectQuery(url) { return url; }',
              'export class ErrorOverlay {}',
            ].join('\n')
          );
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`TenderPilot AI server listening on http://0.0.0.0:${port}`);
  });
}

// Only start listening if executed directly as entry script (not imported in unit tests)
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
