import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

// Use isolated temporary SQLite file before dynamically importing server/db
const tempDbPath = path.join(os.tmpdir(), `tenderpilot_test_${Date.now()}.db`);
process.env.TENDERPILOT_DB_PATH = tempDbPath;

import { evaluateComplianceMatrix } from '../src/core/complianceEngine';
import type { CompanyDocument, CompanyProfile, ExtractedRequirement } from '../src/types/domain';
import type { DatabaseSync } from 'node:sqlite';

let server: http.Server;
let baseUrl = '';
let db: DatabaseSync;

test.before(async () => {
  const [{ createApp }, dbMod] = await Promise.all([
    import('../server'),
    import('../server/db'),
  ]);
  db = dbMod.db;
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  if (fs.existsSync(`${tempDbPath}-wal`)) fs.unlinkSync(`${tempDbPath}-wal`);
  if (fs.existsSync(`${tempDbPath}-shm`)) fs.unlinkSync(`${tempDbPath}-shm`);
});

test('Multi-tenant isolation, RBAC, file security, BOQ/DOCX export, and honest billing', async () => {
  // 1. Register Tenant A
  const regA = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'alice@tenant-a.bd',
      password: 'PasswordA#2026',
      fullName: 'Alice Rahman',
      organizationName: 'Tenant A Builders',
    }),
  });
  assert.equal(regA.status, 201);
  const authA = (await regA.json()) as { token: string; tenantId: string };

  // 2. Register Tenant B
  const regB = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'bob@tenant-b.bd',
      password: 'PasswordB#2026',
      fullName: 'Bob Karim',
      organizationName: 'Tenant B Suppliers',
    }),
  });
  assert.equal(regB.status, 201);
  const authB = (await regB.json()) as { token: string; tenantId: string };

  // 3. Tenant A creates a private tender
  const tndRes = await fetch(`${baseUrl}/api/tenders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authA.token}`,
    },
    body: JSON.stringify({
      title: 'Tenant A Secret Bridge Tender',
      procuringEntity: 'RHD Dhaka',
      category: 'WORKS',
      district: 'Dhaka',
      estimatedValueBdt: 95000000,
    }),
  });
  assert.equal(tndRes.status, 201);
  const { tender: tenderA } = (await tndRes.json()) as { tender: { id: string } };

  // 4. Tenant B MUST NOT be able to read, modify, or switch into Tenant A
  const leakRead = await fetch(`${baseUrl}/api/tenders/${tenderA.id}`, {
    headers: { Authorization: `Bearer ${authB.token}` },
  });
  assert.equal(leakRead.status, 404);

  const leakSwitch = await fetch(`${baseUrl}/api/tenants/switch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authB.token}`,
    },
    body: JSON.stringify({ tenantId: authA.tenantId }),
  });
  assert.equal(leakSwitch.status, 403);

  // 5. Tenant A uploads a valid TXT document and attempts blocked EXE upload
  const formValid = new FormData();
  formValid.append('file', new Blob(['Page 1 Tender Notice BDT 50,000,000'], { type: 'text/plain' }), 'notice.txt');
  const upOk = await fetch(`${baseUrl}/api/tenders/${tenderA.id}/files`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authA.token}` },
    body: formValid,
  });
  assert.equal(upOk.status, 201);

  const formBlocked = new FormData();
  formBlocked.append('file', new Blob(['MZbad'], { type: 'application/octet-stream' }), 'evil.exe');
  const upBad = await fetch(`${baseUrl}/api/tenders/${tenderA.id}/files`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authA.token}` },
    body: formBlocked,
  });
  assert.equal(upBad.status, 400);

  // 6. Demo Workspace BOQ CSV/XLSX and Bid DOCX real binary export
  const demoRes = await fetch(`${baseUrl}/api/auth/demo`, { method: 'POST' });
  const { token: demoToken } = (await demoRes.json()) as { token: string };

  const csvRes = await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur/boq/export?format=csv`, {
    headers: { Authorization: `Bearer ${demoToken}` },
  });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Dense Bituminous Wearing Course'));

  const docxRes = await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur/bid/export`, {
    headers: { Authorization: `Bearer ${demoToken}` },
  });
  assert.equal(docxRes.status, 200);
  const docxBuf = Buffer.from(await docxRes.arrayBuffer());
  assert.equal(docxBuf[0], 0x50); // 'P'
  assert.equal(docxBuf[1], 0x4b); // 'K' (ZIP/DOCX signature)

  // 7. Billing never fabricates payment success without gateway keys
  const billRes = await fetch(`${baseUrl}/api/billing/plan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authA.token}`,
    },
    body: JSON.stringify({ plan: 'PROFESSIONAL' }),
  });
  assert.equal(billRes.status, 202);
  const billBody = (await billRes.json()) as { upgraded: boolean; status: string };
  assert.equal(billBody.upgraded, false);
  assert.equal(billBody.status, 'PENDING_GATEWAY_CONFIG');

  // 8. End-to-end MVP workflow: Real PDF upload/delete, Gemini extraction or honest missing-key error,
  //    checklist persistence, vault file upload/download, BOQ CSV import, and 7-section Report DOCX/MD
  const dashEmpty = await fetch(`${baseUrl}/api/dashboard`, {
    headers: { Authorization: `Bearer ${authB.token}` },
  });
  assert.equal(dashEmpty.status, 200);
  const dashEmptyBody = (await dashEmpty.json()) as {
    recentFiles: unknown[];
    missingRequirementsCount: number;
  };
  assert.equal(dashEmptyBody.recentFiles.length, 0);
  assert.equal(dashEmptyBody.missingRequirementsCount, 0);

  // Build minimal valid 1-page PDF buffer
  const pdfContent = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 96 >> stream
BT /F1 12 Tf 72 700 Td (e-GP Tender 998122 Dhaka LGED Deadline 2026-12-30 Bid Security BDT 250000) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000387 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
455
%%EOF`;
  const pdfForm = new FormData();
  pdfForm.append('file', new Blob([pdfContent], { type: 'application/pdf' }), 'tender_package.pdf');
  const pdfUp = await fetch(`${baseUrl}/api/tenders/${tenderA.id}/files`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authA.token}` },
    body: pdfForm,
  });
  assert.equal(pdfUp.status, 201);
  const pdfUpJson = (await pdfUp.json()) as { file: { id: string; pageCount: number } };
  assert.equal(pdfUpJson.file.pageCount, 1);

  // AI analyze check: either real Gemini extraction (if GEMINI_API_KEY present) OR honest 502 error
  const aiRes = await fetch(`${baseUrl}/api/tenders/${tenderA.id}/analyze`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authA.token}` },
  });
  const hasRealKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  if (hasRealKey) {
    assert.equal(aiRes.status, 200);
  } else {
    assert.equal(aiRes.status, 502);
    const aiErr = (await aiRes.json()) as { error: string };
    assert.ok(aiErr.error.includes('GEMINI_API_KEY'));
  }

  // Delete uploaded tender PDF and verify removal
  const delPdf = await fetch(`${baseUrl}/api/tenders/${tenderA.id}/files/${pdfUpJson.file.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${authA.token}` },
  });
  assert.equal(delPdf.status, 200);

  // Checklist save & reload persistence on Demo tender
  const demoDetailRes = await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur`, {
    headers: { Authorization: `Bearer ${demoToken}` },
  });
  const demoDetail = (await demoDetailRes.json()) as {
    requirements: Array<{ id: string; checklistStatus: string; checklistNote: string }>;
  };
  assert.ok(demoDetail.requirements.length > 0);
  const firstReqId = demoDetail.requirements[0].id;
  const chkSaveRes = await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur/checklist`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${demoToken}`,
    },
    body: JSON.stringify({
      items: [{ id: firstReqId, checklistStatus: 'MISSING', checklistNote: 'Need attested bank copy' }],
    }),
  });
  assert.equal(chkSaveRes.status, 200);
  const reloadDetail = (await (
    await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur`, {
      headers: { Authorization: `Bearer ${demoToken}` },
    })
  ).json()) as { requirements: Array<{ id: string; checklistStatus: string; checklistNote: string }> };
  const updatedReq = reloadDetail.requirements.find((r) => r.id === firstReqId);
  assert.equal(updatedReq?.checklistStatus, 'MISSING');
  assert.equal(updatedReq?.checklistNote, 'Need attested bank copy');

  // Vault multipart file upload & authorized download + Tenant B isolation check
  const profRes = await fetch(`${baseUrl}/api/profiles`, {
    headers: { Authorization: `Bearer ${authA.token}` },
  });
  const profJson = (await profRes.json()) as { profiles: Array<{ id: string }> };
  const profAId = profJson.profiles[0].id;

  const docForm = new FormData();
  docForm.append('file', new Blob([pdfContent], { type: 'application/pdf' }), 'trade_license_2026.pdf');
  docForm.append('profileId', profAId);
  docForm.append('title', 'DCC Trade License 2026');
  docForm.append('category', 'TRADE_LICENSE');
  docForm.append('documentNumber', 'TL-9001');
  docForm.append('sensitivity', 'RESTRICTED');
  docForm.append('verified', 'true');
  const docCreate = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authA.token}` },
    body: docForm,
  });
  assert.equal(docCreate.status, 201);
  const createdDoc = (await docCreate.json()) as { document: { id: string } };

  const dlOk = await fetch(`${baseUrl}/api/documents/${createdDoc.document.id}/download`, {
    headers: { Authorization: `Bearer ${authA.token}` },
  });
  assert.equal(dlOk.status, 200);
  const dlCrossTenant = await fetch(`${baseUrl}/api/documents/${createdDoc.document.id}/download`, {
    headers: { Authorization: `Bearer ${authB.token}` },
  });
  assert.equal(dlCrossTenant.status, 404);

  // BOQ CSV import + Decimal verification
  const boqCsv = 'Item No,Description,Unit,Quantity,Material / Unit,Labour / Unit,Equipment / Unit,Transport / Unit\n1.01,Supply Concrete Blocks,nos,10,100,20,5,5\n';
  const boqForm = new FormData();
  boqForm.append('file', new Blob([boqCsv], { type: 'text/csv' }), 'boq_import.csv');
  const boqImp = await fetch(`${baseUrl}/api/tenders/${tenderA.id}/boq/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authA.token}` },
    body: boqForm,
  });
  assert.equal(boqImp.status, 201);
  const boqImpJson = (await boqImp.json()) as { importedCount: number; summary: { totalDirectCost: string } };
  assert.equal(boqImpJson.importedCount, 1);
  assert.equal(boqImpJson.summary.totalDirectCost, '1300.00');

  // Tender Analysis Report JSON, Markdown, DOCX
  const repJson = await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur/report`, {
    headers: { Authorization: `Bearer ${demoToken}` },
  });
  assert.equal(repJson.status, 200);
  const repData = (await repJson.json()) as {
    report: { overview: { tenderRef: string }; missingDocuments: unknown[]; recommendedNextActions: string[] };
  };
  assert.equal(repData.report.overview.tenderRef, 'e-GP/REF-984210 (Sample PPR-2025)');
  assert.ok(repData.report.missingDocuments.length >= 1);
  assert.ok(repData.report.recommendedNextActions.length >= 1);

  const repDocx = await fetch(`${baseUrl}/api/tenders/tnd_rhd_gazipur/report/export?format=docx`, {
    headers: { Authorization: `Bearer ${demoToken}` },
  });
  assert.equal(repDocx.status, 200);
  const repDocxBuf = Buffer.from(await repDocx.arrayBuffer());
  assert.equal(repDocxBuf[0], 0x50);
  assert.equal(repDocxBuf[1], 0x4b);

  // Password recovery flow: forgot-password -> single-use reset -> login with new password -> replay rejected
  const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alice@tenant-a.bd' }),
  });
  assert.equal(forgotRes.status, 200);
  const forgotJson = (await forgotRes.json()) as {
    ok: boolean;
    deliveryMode: string;
    resetToken?: string;
  };
  assert.equal(forgotJson.ok, true);
  assert.equal(forgotJson.deliveryMode, 'LOCAL_DEVELOPMENT');
  assert.ok(forgotJson.resetToken && forgotJson.resetToken.length > 20);

  const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: forgotJson.resetToken,
      newPassword: 'UpdatedPasswordA#2026',
    }),
  });
  assert.equal(resetRes.status, 200);

  const replayRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: forgotJson.resetToken,
      newPassword: 'AnotherPassword#2026',
    }),
  });
  assert.equal(replayRes.status, 400);

  const loginUpdated = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'alice@tenant-a.bd',
      password: 'UpdatedPasswordA#2026',
    }),
  });
  assert.equal(loginUpdated.status, 200);

  // Logout clears cookie
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
  assert.equal(logoutRes.status, 200);
});

test('Scale & concurrency benchmark: 100 synthetic tenders, 1,000 requirements, 10,000 vault docs, 20 concurrent reads', async () => {
  const startAll = performance.now();

  // Build 100 synthetic tenders x 10 requirements = 1,000 requirements + 10,000 company docs
  const profile: CompanyProfile = {
    id: 'bench_prof',
    tenantId: 'tenant_padma_demo',
    companyName: 'Benchmark Civil Ltd.',
    businessCategory: 'Civil & Infrastructure',
    registrationType: 'Ltd',
    eGpId: 'eGP-999',
    tinNumber: '123456',
    vatBinNumber: '789012',
    tradeLicenseNo: 'TL-999',
    address: 'Dhaka',
    contactEmail: 'bench@civil.bd',
    contactPhone: '+8801700000000',
    yearsExperience: 12,
    avgAnnualTurnoverBdt: 500_000_000,
    liquidAssetsBdt: 80_000_000,
    creditLineBdt: 20_000_000,
    experiences: [],
    personnel: [],
    equipment: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const tenThousandDocs: CompanyDocument[] = Array.from({ length: 10_000 }, (_, i) => ({
    id: `bdoc_${i}`,
    tenantId: 'tenant_padma_demo',
    profileId: 'bench_prof',
    title: `Statutory Record #${i}`,
    category: i % 5 === 0 ? 'TRADE_LICENSE' : i % 5 === 1 ? 'TIN' : i % 5 === 2 ? 'VAT_BIN' : i % 5 === 3 ? 'SOLVENCY' : 'AUDIT_REPORT',
    documentNumber: `REF-${i}`,
    issuingAuthority: 'BPPA/NBR',
    issueDate: '2026-01-01',
    expiryDate: i % 10 === 0 ? '2026-12-10' : '2027-06-01',
    sensitivity: 'STANDARD',
    verified: true,
    fileName: `doc_${i}.pdf`,
    notes: '',
    createdAt: '2026-01-01T00:00:00Z',
  }));

  // Bulk insert 10,000 records into SQLite in a single transaction to measure real DB ingestion latency
  const dbStart = performance.now();
  db.exec('BEGIN TRANSACTION');
  const stmt = db.prepare(
    `INSERT INTO company_documents (id, tenant_id, profile_id, title, category, document_number, issuing_authority, issue_date, expiry_date, sensitivity, verified, file_name, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // Ensure parent profile exists
  db.prepare(
    `INSERT OR IGNORE INTO company_profiles (id, tenant_id, company_name, registration_type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run('bench_prof', 'tenant_padma_demo', 'Benchmark Civil Ltd.', 'Ltd', '2026-01-01', '2026-01-01');

  for (const d of tenThousandDocs) {
    stmt.run(
      d.id,
      d.tenantId,
      d.profileId,
      d.title,
      d.category,
      d.documentNumber,
      d.issuingAuthority,
      d.issueDate,
      d.expiryDate,
      d.sensitivity,
      1,
      d.fileName,
      d.notes,
      d.createdAt
    );
  }
  db.exec('COMMIT');
  const dbInsertMs = performance.now() - dbStart;

  // Evaluate 100 synthetic tenders x 10 requirements = 1,000 requirements against 10,000 docs
  const matchStart = performance.now();
  let totalChecks = 0;
  for (let tIdx = 0; tIdx < 100; tIdx += 1) {
    const reqs: ExtractedRequirement[] = Array.from({ length: 10 }, (_, rIdx) => ({
      id: `breq_${tIdx}_${rIdx}`,
      tenantId: 'tenant_padma_demo',
      tenderId: `btnd_${tIdx}`,
      category: rIdx % 2 === 0 ? 'REQUIRED_DOCUMENT' : 'FINANCIAL',
      requirementText:
        rIdx % 2 === 0
          ? `Submit valid Trade License & BIN (${rIdx})`
          : `Minimum liquid assets BDT ${(rIdx + 1) * 10_000_000}`,
      thresholdValue: '',
      numericThresholdBdt: rIdx % 2 === 1 ? (rIdx + 1) * 10_000_000 : null,
      requiredDocCategory: rIdx % 2 === 0 ? 'TRADE_LICENSE' : 'SOLVENCY',
      isMandatory: true,
      sourceFilename: `synthetic_tender_${tIdx}.pdf`,
      pageNumber: rIdx + 1,
      excerpt: `Clause ${rIdx + 1} verbatim excerpt`,
      confidence: 'HIGH',
      verificationStatus: 'VERIFIED',
      createdAt: '2026-12-01T00:00:00Z',
    }));

    const out = evaluateComplianceMatrix({
      tenantId: 'tenant_padma_demo',
      tenderId: `btnd_${tIdx}`,
      submissionDeadline: '2026-12-25T00:00:00Z',
      requirements: reqs,
      profile,
      documents: tenThousandDocs,
      referenceNowIso: '2026-12-01T00:00:00Z',
    });
    totalChecks += out.length;
  }
  const matchMs = performance.now() - matchStart;
  assert.equal(totalChecks, 1000);

  // 20 concurrent HTTP API calls against live Express + SQLite with 10,000+ rows
  const demoRes = await fetch(`${baseUrl}/api/auth/demo`, { method: 'POST' });
  const { token } = (await demoRes.json()) as { token: string };

  const concStart = performance.now();
  const responses = await Promise.all(
    Array.from({ length: 20 }, () =>
      fetch(`${baseUrl}/api/documents`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
  );
  const concMs = performance.now() - concStart;
  for (const r of responses) {
    assert.equal(r.status, 200);
  }

  const totalMs = performance.now() - startAll;
  const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;

  console.log(
    JSON.stringify({
      benchmark: {
        dbInsert10kDocsMs: Math.round(dbInsertMs),
        compliance100Tenders1000ReqsVs10kDocsMs: Math.round(matchMs),
        concurrent20ApiReadsMs: Math.round(concMs),
        totalBenchmarkMs: Math.round(totalMs),
        processRssMb: memMb,
      },
    })
  );
});
