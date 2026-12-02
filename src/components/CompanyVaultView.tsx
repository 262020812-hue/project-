import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FolderLock,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch, downloadAuthorizedFile, uploadFileWithProgress } from '../api/client';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  SectionHeader,
  Select,
  StatusLabel,
  Tabs,
  useToast,
} from './ui';
import type {
  CompanyDocument,
  CompanyEquipmentRecord,
  CompanyExperienceRecord,
  CompanyPersonnelRecord,
  CompanyProfile,
  DocumentCategory,
  TenderCategory,
} from '../types/domain';

interface CompanyProfileViewProps {
  profiles: CompanyProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onRefresh: () => Promise<void>;
  onOpenVault?: () => void;
}

type ProfileSubTab = 'identity' | 'financials' | 'experience' | 'personnel' | 'equipment';

export const CompanyProfileView: React.FC<CompanyProfileViewProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onRefresh,
  onOpenVault,
}) => {
  const { pushToast } = useToast();
  const active = profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;
  const [subTab, setSubTab] = useState<ProfileSubTab>('identity');

  // Create Profile Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Civil & Infrastructure');
  const [newReg, setNewReg] = useState('Private Limited Company (RJSC)');
  const [newTurnover, setNewTurnover] = useState('150000000');
  const [newLiquid, setNewLiquid] = useState('35000000');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit Statutory + Financials state
  const [editCompanyName, setEditCompanyName] = useState(active?.companyName ?? '');
  const [editBusinessCategory, setEditBusinessCategory] = useState(
    active?.businessCategory ?? 'Civil & Infrastructure'
  );
  const [editYearsExp, setEditYearsExp] = useState(String(active?.yearsExperience ?? 5));
  const [editTradeLicense, setEditTradeLicense] = useState(active?.tradeLicenseNo ?? '');
  const [editTin, setEditTin] = useState(active?.tinNumber ?? '');
  const [editVat, setEditVat] = useState(active?.vatBinNumber ?? '');
  const [editEgpId, setEditEgpId] = useState(active?.eGpId ?? '');
  const [editAddress, setEditAddress] = useState(active?.address ?? '');
  const [editEmail, setEditEmail] = useState(active?.contactEmail ?? '');
  const [editPhone, setEditPhone] = useState(active?.contactPhone ?? '');
  const [editTurnover, setEditTurnover] = useState<string>(
    active ? String(active.avgAnnualTurnoverBdt) : '0'
  );
  const [editLiquid, setEditLiquid] = useState<string>(active ? String(active.liquidAssetsBdt) : '0');
  const [editCredit, setEditCredit] = useState<string>(active ? String(active.creditLineBdt) : '0');

  // Add Project Experience Modal
  const [showAddExp, setShowAddExp] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expClient, setExpClient] = useState('');
  const [expValue, setExpValue] = useState('');
  const [expDate, setExpDate] = useState('');
  const [expRef, setExpRef] = useState('');
  const [expCategory, setExpCategory] = useState<TenderCategory>('WORKS');

  // Add Personnel Modal
  const [showAddPer, setShowAddPer] = useState(false);
  const [perName, setPerName] = useState('');
  const [perDesig, setPerDesig] = useState('');
  const [perQual, setPerQual] = useState('');
  const [perYears, setPerYears] = useState('8');

  // Add Equipment Modal
  const [showAddEq, setShowAddEq] = useState(false);
  const [eqName, setEqName] = useState('');
  const [eqModel, setEqModel] = useState('');
  const [eqQty, setEqQty] = useState('1');
  const [eqOwn, setEqOwn] = useState<'OWNED' | 'LEASED'>('OWNED');

  React.useEffect(() => {
    if (active) {
      setEditCompanyName(active.companyName);
      setEditBusinessCategory(active.businessCategory || 'Civil & Infrastructure');
      setEditYearsExp(String(active.yearsExperience ?? 5));
      setEditTradeLicense(active.tradeLicenseNo || '');
      setEditTin(active.tinNumber || '');
      setEditVat(active.vatBinNumber || '');
      setEditEgpId(active.eGpId || '');
      setEditAddress(active.address || '');
      setEditEmail(active.contactEmail || '');
      setEditPhone(active.contactPhone || '');
      setEditTurnover(String(active.avgAnnualTurnoverBdt));
      setEditLiquid(String(active.liquidAssetsBdt));
      setEditCredit(String(active.creditLineBdt));
    }
  }, [active]);

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ profile: CompanyProfile }>('/api/profiles', {
        method: 'POST',
        body: JSON.stringify({
          companyName: newName,
          businessCategory: newCategory,
          registrationType: newReg,
          avgAnnualTurnoverBdt: Number(newTurnover) || 0,
          liquidAssetsBdt: Number(newLiquid) || 0,
        }),
      });
      setShowCreateModal(false);
      setNewName('');
      await onRefresh();
      onSelectProfile(res.profile.id);
      pushToast({
        tone: 'success',
        title: 'Company Profile Created',
        description: `Created "${res.profile.companyName}" in workspace.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create profile';
      setError(msg);
      pushToast({ tone: 'error', title: 'Creation Failed', description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setError(null);
    setSaving(true);
    try {
      await apiFetch(`/api/profiles/${active.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          companyName: editCompanyName,
          businessCategory: editBusinessCategory,
          yearsExperience: Number(editYearsExp) || 0,
          tradeLicenseNo: editTradeLicense,
          tinNumber: editTin,
          vatBinNumber: editVat,
          eGpId: editEgpId,
          address: editAddress,
          contactEmail: editEmail,
          contactPhone: editPhone,
          avgAnnualTurnoverBdt: Number(editTurnover) || 0,
          liquidAssetsBdt: Number(editLiquid) || 0,
          creditLineBdt: Number(editCredit) || 0,
        }),
      });
      await onRefresh();
      pushToast({
        tone: 'success',
        title: 'Company Profile Saved',
        description: 'Statutory identifiers and financial qualification thresholds updated.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update company profile';
      setError(msg);
      pushToast({ tone: 'error', title: 'Update Failed', description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleAddExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    const nextRecord: CompanyExperienceRecord = {
      id: `exp_${Date.now()}`,
      projectTitle: expTitle,
      clientEntity: expClient,
      contractValueBdt: Number(expValue) || 0,
      completionDate: expDate || new Date().toISOString().slice(0, 10),
      category: expCategory,
      certificateRef: expRef || 'N/A',
    };
    await apiFetch(`/api/profiles/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ experiences: [...active.experiences, nextRecord] }),
    });
    setShowAddExp(false);
    setExpTitle('');
    setExpClient('');
    setExpValue('');
    setExpDate('');
    setExpRef('');
    await onRefresh();
    pushToast({ tone: 'success', title: 'Project Record Added' });
  };

  const handleRemoveExperience = async (expId: string) => {
    if (!active) return;
    await apiFetch(`/api/profiles/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        experiences: active.experiences.filter((x) => x.id !== expId),
      }),
    });
    await onRefresh();
    pushToast({ tone: 'info', title: 'Project Record Removed' });
  };

  const handleAddPersonnel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    const nextPer: CompanyPersonnelRecord = {
      id: `per_${Date.now()}`,
      name: perName,
      designation: perDesig,
      qualification: perQual,
      yearsExperience: Number(perYears) || 0,
    };
    await apiFetch(`/api/profiles/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ personnel: [...active.personnel, nextPer] }),
    });
    setShowAddPer(false);
    setPerName('');
    setPerDesig('');
    setPerQual('');
    await onRefresh();
    pushToast({ tone: 'success', title: 'Key Personnel Added' });
  };

  const handleRemovePersonnel = async (perId: string) => {
    if (!active) return;
    await apiFetch(`/api/profiles/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        personnel: active.personnel.filter((p) => p.id !== perId),
      }),
    });
    await onRefresh();
    pushToast({ tone: 'info', title: 'Personnel Record Removed' });
  };

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    const nextEq: CompanyEquipmentRecord = {
      id: `eqp_${Date.now()}`,
      name: eqName,
      modelOrCapacity: eqModel,
      quantity: Math.max(1, Number(eqQty) || 1),
      ownership: eqOwn,
    };
    await apiFetch(`/api/profiles/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ equipment: [...active.equipment, nextEq] }),
    });
    setShowAddEq(false);
    setEqName('');
    setEqModel('');
    setEqQty('1');
    await onRefresh();
    pushToast({ tone: 'success', title: 'Equipment Added' });
  };

  const handleRemoveEquipment = async (eqId: string) => {
    if (!active) return;
    await apiFetch(`/api/profiles/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        equipment: active.equipment.filter((item) => item.id !== eqId),
      }),
    });
    await onRefresh();
    pushToast({ tone: 'info', title: 'Equipment Record Removed' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Qualification Entities & Capabilities"
        title="Company Profiles"
        description="Maintain legal entity identifiers, statutory registration numbers, financial qualification capacity, past contracts, personnel, and machinery."
        actions={
          <>
            {onOpenVault && (
              <Button
                variant="secondary"
                size="md"
                leftIcon={<FolderLock className="w-3.5 h-3.5" />}
                onClick={onOpenVault}
              >
                Supporting Document Vault
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setShowCreateModal(true)}
            >
              Add Company Profile
            </Button>
          </>
        }
      />

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {/* Profile Entity Switcher */}
      <div className="flex flex-wrap gap-2">
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectProfile(p.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              active?.id === p.id
                ? 'bg-[#0B192C] text-white border-[#0B192C]'
                : 'bg-white text-[#0B192C]/75 border-[#0B192C]/15 hover:border-[#0B192C]/35'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{p.companyName}</span>
          </button>
        ))}
      </div>

      {active && (
        <div className="space-y-5">
          <Tabs<ProfileSubTab>
            value={subTab}
            onChange={setSubTab}
            tabs={[
              { id: 'identity', label: 'Identity & Statutory' },
              { id: 'financials', label: 'Financial Capacity' },
              { id: 'experience', label: 'Experience', count: active.experiences.length },
              { id: 'personnel', label: 'Key Personnel', count: active.personnel.length },
              { id: 'equipment', label: 'Machinery & Equipment', count: active.equipment.length },
            ]}
          />

          {subTab === 'identity' && (
            <Card>
              <form onSubmit={handleUpdateProfile} className="space-y-5 max-w-4xl">
                <SectionHeader
                  title="Legal Entity & Statutory Identifiers"
                  subtitle="Used automatically in Compliance Matching and Technical Bid Draft grounding"
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Company Name" htmlFor="prof-name" required>
                    <Input
                      id="prof-name"
                      required
                      value={editCompanyName}
                      onChange={(e) => setEditCompanyName(e.target.value)}
                    />
                  </Field>
                  <Field label="Business Category" htmlFor="prof-cat">
                    <Input
                      id="prof-cat"
                      value={editBusinessCategory}
                      onChange={(e) => setEditBusinessCategory(e.target.value)}
                    />
                  </Field>
                  <Field label="Trade License No." htmlFor="prof-tl">
                    <Input
                      id="prof-tl"
                      mono
                      value={editTradeLicense}
                      onChange={(e) => setEditTradeLicense(e.target.value)}
                    />
                  </Field>
                  <Field label="e-GP ID" htmlFor="prof-egp">
                    <Input
                      id="prof-egp"
                      mono
                      value={editEgpId}
                      onChange={(e) => setEditEgpId(e.target.value)}
                    />
                  </Field>
                  <Field label="e-TIN Number" htmlFor="prof-tin">
                    <Input
                      id="prof-tin"
                      mono
                      value={editTin}
                      onChange={(e) => setEditTin(e.target.value)}
                    />
                  </Field>
                  <Field label="VAT / BIN Number" htmlFor="prof-vat">
                    <Input
                      id="prof-vat"
                      mono
                      value={editVat}
                      onChange={(e) => setEditVat(e.target.value)}
                    />
                  </Field>
                  <Field label="Contact Email" htmlFor="prof-email">
                    <Input
                      id="prof-email"
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="tenders@company.com"
                    />
                  </Field>
                  <Field label="Contact Phone" htmlFor="prof-phone">
                    <Input
                      id="prof-phone"
                      mono
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+880 17..."
                    />
                  </Field>
                  <Field label="Years in Business" htmlFor="prof-yrs">
                    <Input
                      id="prof-yrs"
                      mono
                      type="number"
                      min={0}
                      value={editYearsExp}
                      onChange={(e) => setEditYearsExp(e.target.value)}
                    />
                  </Field>
                  <Field label="Registered Address" htmlFor="prof-addr">
                    <Input
                      id="prof-addr"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                    />
                  </Field>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="md" loading={saving}>
                    Save Company Profile
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {subTab === 'financials' && (
            <Card>
              <form onSubmit={handleUpdateProfile} className="space-y-5 max-w-3xl">
                <SectionHeader
                  title="Financial Qualification Thresholds"
                  subtitle="Audited turnover, liquid assets, and confirmed bank credit facilities in BDT"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field
                    label="Avg Annual Turnover (BDT)"
                    htmlFor="prof-turn"
                    hint={`৳${((Number(editTurnover) || 0) / 10_000_000).toFixed(2)} Cr`}
                  >
                    <Input
                      id="prof-turn"
                      mono
                      type="number"
                      value={editTurnover}
                      onChange={(e) => setEditTurnover(e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Liquid Assets (BDT)"
                    htmlFor="prof-liq"
                    hint={`৳${((Number(editLiquid) || 0) / 10_000_000).toFixed(2)} Cr`}
                  >
                    <Input
                      id="prof-liq"
                      mono
                      type="number"
                      value={editLiquid}
                      onChange={(e) => setEditLiquid(e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Bank Credit Line (BDT)"
                    htmlFor="prof-cred"
                    hint={`৳${((Number(editCredit) || 0) / 10_000_000).toFixed(2)} Cr`}
                  >
                    <Input
                      id="prof-cred"
                      mono
                      type="number"
                      value={editCredit}
                      onChange={(e) => setEditCredit(e.target.value)}
                    />
                  </Field>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="md" loading={saving}>
                    Save Financial Capacity
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {subTab === 'experience' && (
            <Card className="space-y-4">
              <SectionHeader
                title={`Previous Project Experience (${active.experiences.length})`}
                subtitle="Verified similar-nature contracts cited in bid drafts and eligibility checks"
                actions={
                  <Button
                    variant="accent"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setShowAddExp(true)}
                  >
                    Add Project
                  </Button>
                }
              />
              {active.experiences.length === 0 ? (
                <EmptyState
                  title="No past contracts logged"
                  description="Add completed government or corporate contracts to prove specific experience criteria."
                />
              ) : (
                <div className="divide-y divide-[#0B192C]/10">
                  {active.experiences.map((exp) => (
                    <div key={exp.id} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#0B192C]">
                            {exp.projectTitle}
                          </p>
                          <StatusLabel tone="neutral">{exp.category}</StatusLabel>
                        </div>
                        <p className="text-xs text-[#0B192C]/65 mt-1">
                          {exp.clientEntity} · Value:{' '}
                          <span className="font-mono font-semibold">
                            ৳{exp.contractValueBdt.toLocaleString()}
                          </span>{' '}
                          · Completed {exp.completionDate} · Ref: {exp.certificateRef}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveExperience(exp.id)}
                        aria-label={`Remove ${exp.projectTitle}`}
                        className="p-1.5 rounded-md text-[#0B192C]/45 hover:text-[#B91C1C] hover:bg-[#B91C1C]/8 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {subTab === 'personnel' && (
            <Card className="space-y-4">
              <SectionHeader
                title={`Key Personnel (${active.personnel.length})`}
                subtitle="Engineers, Project Managers, and key technical staff eligible for tender deployment"
                icon={<Users className="w-4 h-4" />}
                actions={
                  <Button
                    variant="accent"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setShowAddPer(true)}
                  >
                    Add Personnel
                  </Button>
                }
              />
              {active.personnel.length === 0 ? (
                <EmptyState
                  title="No key personnel registered"
                  description="Add engineers and project managers so technical bid drafts reference accurate staff credentials."
                />
              ) : (
                <div className="divide-y divide-[#0B192C]/10">
                  {active.personnel.map((per) => (
                    <div key={per.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="text-sm font-semibold text-[#0B192C]">{per.name}</p>
                        <p className="text-[#0B192C]/65 mt-0.5">
                          {per.designation} · {per.qualification} ·{' '}
                          <span className="font-mono">{per.yearsExperience} yrs</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePersonnel(per.id)}
                        aria-label={`Remove ${per.name}`}
                        className="p-1.5 rounded-md text-[#0B192C]/45 hover:text-[#B91C1C] hover:bg-[#B91C1C]/8 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {subTab === 'equipment' && (
            <Card className="space-y-4">
              <SectionHeader
                title={`Machinery & Equipment (${active.equipment.length})`}
                subtitle="Owned and leased construction machinery or testing equipment"
                icon={<Wrench className="w-4 h-4" />}
                actions={
                  <Button
                    variant="accent"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setShowAddEq(true)}
                  >
                    Add Equipment
                  </Button>
                }
              />
              {active.equipment.length === 0 ? (
                <EmptyState
                  title="No machinery records registered"
                  description="Add owned or leased equipment items to ground plant & machinery schedules."
                />
              ) : (
                <div className="divide-y divide-[#0B192C]/10">
                  {active.equipment.map((eq) => (
                    <div key={eq.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="text-sm font-semibold text-[#0B192C]">{eq.name}</p>
                        <p className="text-[#0B192C]/65 mt-0.5">
                          {eq.modelOrCapacity} · Qty:{' '}
                          <span className="font-mono font-semibold">{eq.quantity}</span> ·{' '}
                          <StatusLabel tone={eq.ownership === 'OWNED' ? 'success' : 'neutral'}>
                            {eq.ownership}
                          </StatusLabel>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveEquipment(eq.id)}
                        aria-label={`Remove ${eq.name}`}
                        className="p-1.5 rounded-md text-[#0B192C]/45 hover:text-[#B91C1C] hover:bg-[#B91C1C]/8 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Modal: Create Company Profile */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="New Company / JV Profile"
        subtitle="Provision an entity profile for bidding and compliance matching"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-prof-form" variant="accent" size="sm" loading={saving}>
              Create Profile
            </Button>
          </>
        }
      >
        <form id="create-prof-form" onSubmit={handleCreateProfile} className="space-y-4">
          <Field label="Legal Entity Name" required>
            <Input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Jamuna Infrastructure JV"
            />
          </Field>
          <Field label="Business Category">
            <Input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="e.g. Civil Construction / IT / Equipment Supply"
            />
          </Field>
          <Field label="Registration Type">
            <Input value={newReg} onChange={(e) => setNewReg(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Avg Turnover (BDT)">
              <Input
                mono
                type="number"
                value={newTurnover}
                onChange={(e) => setNewTurnover(e.target.value)}
              />
            </Field>
            <Field label="Liquid Assets (BDT)">
              <Input
                mono
                type="number"
                value={newLiquid}
                onChange={(e) => setNewLiquid(e.target.value)}
              />
            </Field>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Experience */}
      <Modal
        open={showAddExp}
        onClose={() => setShowAddExp(false)}
        title="Add Completed Project Experience"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAddExp(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-exp-form" variant="primary" size="sm">
              Save Project
            </Button>
          </>
        }
      >
        <form id="add-exp-form" onSubmit={handleAddExperience} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Project Title" required>
            <Input required value={expTitle} onChange={(e) => setExpTitle(e.target.value)} />
          </Field>
          <Field label="Client / Procuring Entity" required>
            <Input required value={expClient} onChange={(e) => setExpClient(e.target.value)} />
          </Field>
          <Field label="Contract Value (BDT)" required>
            <Input
              required
              mono
              type="number"
              value={expValue}
              onChange={(e) => setExpValue(e.target.value)}
            />
          </Field>
          <Field label="Completion Date">
            <Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
          </Field>
          <Field label="Completion Cert Ref No.">
            <Input mono value={expRef} onChange={(e) => setExpRef(e.target.value)} />
          </Field>
          <Field label="Category">
            <Select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as TenderCategory)}
            >
              <option value="WORKS">WORKS</option>
              <option value="GOODS">GOODS</option>
              <option value="SERVICES">SERVICES</option>
              <option value="CONSULTING">CONSULTING</option>
            </Select>
          </Field>
        </form>
      </Modal>

      {/* Modal: Add Personnel */}
      <Modal
        open={showAddPer}
        onClose={() => setShowAddPer(false)}
        title="Add Key Personnel"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAddPer(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-per-form" variant="primary" size="sm">
              Save Personnel
            </Button>
          </>
        }
      >
        <form id="add-per-form" onSubmit={handleAddPersonnel} className="space-y-3">
          <Field label="Full Name" required>
            <Input required value={perName} onChange={(e) => setPerName(e.target.value)} placeholder="Engr. Rafiqul Islam" />
          </Field>
          <Field label="Designation" required>
            <Input required value={perDesig} onChange={(e) => setPerDesig(e.target.value)} placeholder="Project Manager" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Qualification" required>
              <Input required value={perQual} onChange={(e) => setPerQual(e.target.value)} placeholder="B.Sc. in Civil Eng." />
            </Field>
            <Field label="Years Experience" required>
              <Input required mono type="number" min={0} value={perYears} onChange={(e) => setPerYears(e.target.value)} />
            </Field>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Equipment */}
      <Modal
        open={showAddEq}
        onClose={() => setShowAddEq(false)}
        title="Add Machinery & Equipment"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAddEq(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-eq-form" variant="primary" size="sm">
              Save Equipment
            </Button>
          </>
        }
      >
        <form id="add-eq-form" onSubmit={handleAddEquipment} className="space-y-3">
          <Field label="Equipment Name" required>
            <Input required value={eqName} onChange={(e) => setEqName(e.target.value)} placeholder="Asphalt Mixing Plant" />
          </Field>
          <Field label="Model / Capacity" required>
            <Input required value={eqModel} onChange={(e) => setEqModel(e.target.value)} placeholder="120 TPH Mobile Batching" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantity" required>
              <Input required mono type="number" min={1} value={eqQty} onChange={(e) => setEqQty(e.target.value)} />
            </Field>
            <Field label="Ownership">
              <Select value={eqOwn} onChange={(e) => setEqOwn(e.target.value as 'OWNED' | 'LEASED')}>
                <option value="OWNED">OWNED</option>
                <option value="LEASED">LEASED</option>
              </Select>
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
};

interface DocumentVaultViewProps {
  profiles: CompanyProfile[];
  documents: CompanyDocument[];
  onRefresh: () => Promise<void>;
}

type VaultFilter = 'ALL' | 'VERIFIED' | 'EXPIRING' | 'RESTRICTED';

export const DocumentVaultView: React.FC<DocumentVaultViewProps> = ({
  profiles,
  documents,
  onRefresh,
}) => {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<VaultFilter>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [profileId, setProfileId] = useState(profiles[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('TRADE_LICENSE');
  const [docNumber, setDocNumber] = useState('');
  const [authority, setAuthority] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [sensitivity, setSensitivity] = useState<'STANDARD' | 'RESTRICTED'>('STANDARD');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const isExpiringOrExpired = (d: CompanyDocument) => {
    if (!d.expiryDate) return false;
    const days = Math.ceil((Date.parse(d.expiryDate) - Date.now()) / 86_400_000);
    return days <= 45;
  };

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      if (filter === 'VERIFIED' && !d.verified) return false;
      if (filter === 'EXPIRING' && !isExpiringOrExpired(d)) return false;
      if (filter === 'RESTRICTED' && d.sensitivity !== 'RESTRICTED') return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.documentNumber.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      );
    });
  }, [documents, filter, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    setUploadProgress(10);
    setError(null);
    try {
      const targetProf = profileId || profiles[0]?.id;
      if (attachedFile) {
        const fd = new FormData();
        fd.append('file', attachedFile);
        fd.append('profileId', targetProf);
        fd.append('title', title);
        fd.append('category', category);
        fd.append('documentNumber', docNumber);
        fd.append('issuingAuthority', authority);
        if (expiryDate) fd.append('expiryDate', expiryDate);
        fd.append('sensitivity', sensitivity);
        fd.append('verified', 'true');
        await uploadFileWithProgress('/api/documents', fd, (pct) => setUploadProgress(pct));
      } else {
        await apiFetch('/api/documents', {
          method: 'POST',
          body: JSON.stringify({
            profileId: targetProf,
            title,
            category,
            documentNumber: docNumber,
            issuingAuthority: authority,
            expiryDate: expiryDate || null,
            sensitivity,
            verified: true,
          }),
        });
      }
      setShowAdd(false);
      setTitle('');
      setDocNumber('');
      setAuthority('');
      setExpiryDate('');
      setAttachedFile(null);
      await onRefresh();
      pushToast({
        tone: 'success',
        title: 'Document Added to Vault',
        description: `Registered "${title}" (${category}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save document to vault';
      setError(msg);
      pushToast({ tone: 'error', title: 'Vault Upload Failed', description: msg });
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleToggleVerify = async (doc: CompanyDocument) => {
    await apiFetch(`/api/documents/${doc.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ verified: !doc.verified }),
    });
    await onRefresh();
    pushToast({
      tone: 'success',
      title: !doc.verified ? 'Document Verified' : 'Marked Pending',
      description: doc.title,
    });
  };

  const handleDelete = async (docId: string, docTitle: string) => {
    await apiFetch(`/api/documents/${docId}`, { method: 'DELETE' });
    await onRefresh();
    pushToast({ tone: 'info', title: 'Removed from Vault', description: docTitle });
  };

  const handleDownload = async (doc: CompanyDocument) => {
    setError(null);
    try {
      await downloadAuthorizedFile(
        `/api/documents/${doc.id}/download`,
        doc.fileName || `${doc.title}.pdf`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download unavailable';
      setError(msg);
      pushToast({ tone: 'error', title: 'Download Unavailable', description: msg });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RBAC-Protected Statutory Archive"
        title="Company Document Vault"
        description="Upload and associate Trade Licenses, e-TIN, VAT/BIN, bank solvency certificates, and past completion records with your entity profile."
        actions={
          <Button
            variant="accent"
            size="md"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setShowAdd(true)}
          >
            Upload / Register Vault Document
          </Button>
        }
      />

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <Card padded={false} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs<VaultFilter>
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: 'ALL', label: 'All Records', count: documents.length },
            { id: 'VERIFIED', label: 'Verified', count: documents.filter((d) => d.verified).length },
            {
              id: 'EXPIRING',
              label: 'Expiring / Expired',
              count: documents.filter(isExpiringOrExpired).length,
            },
            {
              id: 'RESTRICTED',
              label: 'Restricted',
              count: documents.filter((d) => d.sensitivity === 'RESTRICTED').length,
            },
          ]}
        />
        <div className="w-full lg:w-72">
          <Input
            compact
            type="search"
            aria-label="Search vault documents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, number, or category..."
            leftIcon={<Search className="w-3.5 h-3.5" />}
          />
        </div>
      </Card>

      <Card padded={false} className="overflow-hidden">
        <DataTable<CompanyDocument>
          rowKey={(d) => d.id}
          rows={filtered}
          empty={
            <EmptyState
              icon={<FolderLock className="w-5 h-5" />}
              title="No vault documents match"
              description="Upload your Trade License, e-TIN, VAT/BIN, or completion certificates to build compliance evidence."
              action={
                <Button variant="accent" size="sm" onClick={() => setShowAdd(true)}>
                  Register Document
                </Button>
              }
            />
          }
          columns={[
            {
              key: 'doc',
              header: 'Document',
              render: (doc) => (
                <div>
                  <p className="font-semibold text-[#0B192C]">{doc.title}</p>
                  <p className="text-xs text-[#0B192C]/55 mt-0.5">
                    {doc.category} · {doc.issuingAuthority} · {doc.fileName}
                  </p>
                </div>
              ),
            },
            {
              key: 'ref',
              header: 'Reference No.',
              render: (doc) => <span className="font-mono text-xs">{doc.documentNumber}</span>,
            },
            {
              key: 'expiry',
              header: 'Expiry',
              render: (doc) => {
                const isExpired = doc.expiryDate && Date.parse(doc.expiryDate) < Date.now();
                const expiringSoon = isExpiringOrExpired(doc);
                return (
                  <span
                    className={`font-mono text-xs tabular-nums inline-flex items-center gap-1 ${
                      isExpired
                        ? 'text-[#B91C1C] font-semibold'
                        : expiringSoon
                          ? 'text-[#B45309] font-semibold'
                          : 'text-[#0B192C]/75'
                    }`}
                  >
                    {expiringSoon && <AlertTriangle className="w-3 h-3" />}
                    {doc.expiryDate || 'No Expiry'}
                  </span>
                );
              },
            },
            {
              key: 'access',
              header: 'Access',
              render: (doc) => (
                <StatusLabel tone={doc.sensitivity === 'RESTRICTED' ? 'warning' : 'neutral'}>
                  {doc.sensitivity === 'RESTRICTED' && <Lock className="w-3 h-3" />}
                  {doc.sensitivity}
                </StatusLabel>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (doc) => (
                <button
                  type="button"
                  onClick={() => handleToggleVerify(doc)}
                  className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                    doc.verified ? 'text-[#15803D]' : 'text-[#B45309]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{doc.verified ? 'Verified' : 'Pending'}</span>
                </button>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (doc) => (
                <div className="inline-flex items-center gap-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleDownload(doc)}
                    aria-label={`Download ${doc.title}`}
                    className="p-1.5 rounded-md text-[#0B192C]/55 hover:text-[#0B192C] hover:bg-[#0B192C]/5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.id, doc.title)}
                    aria-label={`Delete ${doc.title}`}
                    className="p-1.5 rounded-md text-[#0B192C]/50 hover:text-[#B91C1C] hover:bg-[#B91C1C]/8 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Modal: Upload / Register Vault Document */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Register Vault Document"
        subtitle="Attach PDF, DOCX, XLSX, or CSV record for automated compliance verification"
        maxWidth="xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAdd(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-vault-doc-form"
              variant="primary"
              size="sm"
              loading={uploading}
            >
              {uploading ? 'Saving...' : 'Save to Vault'}
            </Button>
          </>
        }
      >
        <form id="add-vault-doc-form" onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Company Profile">
              <Select
                value={profileId || profiles[0]?.id}
                onChange={(e) => setProfileId(e.target.value)}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.companyName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Document Title" required>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Updated Bank Solvency Certificate"
              />
            </Field>
            <Field label="Category">
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              >
                {[
                  'TRADE_LICENSE',
                  'TIN',
                  'VAT_BIN',
                  'AUDIT_REPORT',
                  'EXPERIENCE_CERT',
                  'SOLVENCY',
                  'BANK_GUARANTEE',
                  'MAL',
                  'PERSONNEL',
                  'EQUIPMENT',
                  'OTHER',
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Document Number" required>
              <Input
                required
                mono
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
              />
            </Field>
            <Field label="Issuing Authority">
              <Input value={authority} onChange={(e) => setAuthority(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Expiry Date">
                <Input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </Field>
              <Field label="Access">
                <Select
                  value={sensitivity}
                  onChange={(e) => setSensitivity(e.target.value as 'STANDARD' | 'RESTRICTED')}
                >
                  <option value="STANDARD">STANDARD</option>
                  <option value="RESTRICTED">RESTRICTED</option>
                </Select>
              </Field>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-[#0B192C]">
              Attach Document File (PDF, DOCX, XLSX, CSV — optional)
            </p>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#0B192C]/20 rounded-lg text-xs font-medium cursor-pointer bg-[#FAF9F6] hover:bg-white">
              <Upload className="w-3.5 h-3.5 text-[#D95D16]" />
              <span>{attachedFile ? attachedFile.name : 'Choose File...'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.xls,.csv,.txt"
                onChange={(e) => setAttachedFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
            {uploading && uploadProgress > 0 && (
              <ProgressBar value={uploadProgress} max={100} label="Vault file upload" />
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
};
