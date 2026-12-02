import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiFetch, setAuthToken } from '../api/client';
import {
  AlertBanner,
  Button,
  Card,
  FadeReveal,
  Field,
  Input,
  StatusLabel,
} from './ui';
import { ArchitecturalGridPattern } from './visuals/FffuelSvgPatterns';
import type { LanguageCode, TenderCategory } from '../types/domain';

interface AuthScreenProps {
  initialMode: 'login' | 'register';
  onBack: () => void;
  onAuthenticated: () => void;
  onDemoLogin: () => void;
  demoLoading: boolean;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode,
  onBack,
  onAuthenticated,
  onDemoLogin,
  demoLoading,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'recovery'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Password recovery state
  const [recoveryToken, setRecoveryToken] = useState('');
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<'request' | 'reset'>('request');

  const switchMode = (nextMode: 'login' | 'register' | 'recovery') => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    if (nextMode === 'recovery') {
      setRecoveryStep('request');
      setDevResetToken(null);
      setRecoveryToken('');
      setNewPassword('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated();
      } else if (mode === 'register') {
        const res = await apiFetch<{ token: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, fullName, organizationName }),
        });
        setAuthToken(res.token);
        onAuthenticated();
      } else if (mode === 'recovery' && recoveryStep === 'request') {
        const res = await apiFetch<{
          ok: boolean;
          deliveryMode: 'EMAIL' | 'LOCAL_DEVELOPMENT';
          resetToken?: string;
          message: string;
        }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setNotice(res.message);
        if (res.resetToken) {
          setDevResetToken(res.resetToken);
          setRecoveryToken(res.resetToken);
        }
        setRecoveryStep('reset');
      } else if (mode === 'recovery' && recoveryStep === 'reset') {
        const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: recoveryToken, newPassword }),
        });
        setMode('login');
        setPassword('');
        setNotice(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] relative overflow-hidden flex flex-col justify-center items-center px-4 py-12">
      <div className="absolute inset-0 pointer-events-none opacity-80">
        <ArchitecturalGridPattern tone="light" />
      </div>

      <FadeReveal className="relative z-10 w-full max-w-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B192C]/70 hover:text-[#0B192C] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to overview</span>
          </button>
          <StatusLabel tone="success">Isolated Tenant Auth</StatusLabel>
        </div>

        <Card padded={false} className="p-7 sm:p-8 shadow-[0_8px_24px_rgba(11,25,44,0.06)]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h1 className="font-display text-2xl font-bold text-[#0B192C]">
              {mode === 'login'
                ? 'Sign in to TenderPilot AI'
                : mode === 'register'
                  ? 'Create Organization Workspace'
                  : 'Reset Account Password'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#0B192C]/65 mb-6">
            {mode === 'login'
              ? 'Access your isolated procurement intelligence and bid vault.'
              : mode === 'register'
                ? 'Provision a multi-tenant workspace for your contracting or supply team.'
                : 'Generate a single-use 15-minute recovery token for your work email.'}
          </p>

          {mode !== 'recovery' ? (
            <div className="flex gap-1 p-1 bg-[#0B192C]/5 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-[#0B192C]/65'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-[#0B192C]/65'
                }`}
              >
                Register Workspace
              </button>
            </div>
          ) : (
            <div className="mb-5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D95D16] hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Sign In</span>
              </button>
            </div>
          )}

          {error && (
            <AlertBanner variant="error" className="mb-4">
              {error}
            </AlertBanner>
          )}

          {notice && (
            <AlertBanner variant="info" className="mb-4">
              <div className="space-y-1.5">
                <p>{notice}</p>
                {devResetToken && (
                  <p className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded border border-[#0B192C]/15 break-all">
                    Token: {devResetToken}
                  </p>
                )}
              </div>
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <Field label="Company / Organization Name" htmlFor="auth-org" required>
                  <Input
                    id="auth-org"
                    type="text"
                    required
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="e.g. Meghna Civil Engineering Ltd."
                    leftIcon={<Building2 className="w-4 h-4" />}
                  />
                </Field>
                <Field label="Your Full Name" htmlFor="auth-name" required>
                  <Input
                    id="auth-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Tariqul Islam"
                    leftIcon={<User className="w-4 h-4" />}
                  />
                </Field>
              </>
            )}

            {(mode !== 'recovery' || recoveryStep === 'request') && (
              <Field label="Work Email" htmlFor="auth-email" required>
                <Input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com.bd"
                  leftIcon={<Mail className="w-4 h-4" />}
                />
              </Field>
            )}

            {mode !== 'recovery' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-[#0B192C]"
                  >
                    Password {mode === 'register' ? '(min 8 characters)' : ''}{' '}
                    <span className="text-[#D95D16]">*</span>
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('recovery')}
                      className="text-xs font-semibold text-[#D95D16] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <Input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  leftIcon={<Lock className="w-4 h-4" />}
                />
              </div>
            )}

            {mode === 'recovery' && recoveryStep === 'reset' && (
              <>
                <Field label="Recovery Token" htmlFor="auth-reset-token" required>
                  <Input
                    id="auth-reset-token"
                    type="text"
                    required
                    value={recoveryToken}
                    onChange={(e) => setRecoveryToken(e.target.value)}
                    placeholder="Paste single-use recovery token"
                    leftIcon={<KeyRound className="w-4 h-4" />}
                  />
                </Field>
                <Field label="New Password (min 8 characters)" htmlFor="auth-new-password" required>
                  <Input
                    id="auth-new-password"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    leftIcon={<Lock className="w-4 h-4" />}
                  />
                </Field>
              </>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full"
            >
              {submitting
                ? 'Processing...'
                : mode === 'login'
                  ? 'Sign In to Workspace'
                  : mode === 'register'
                    ? 'Create Workspace'
                    : recoveryStep === 'request'
                      ? 'Generate Recovery Token'
                      : 'Apply New Password'}
            </Button>
          </form>

          <div className="mt-6 pt-6 border-t border-[#0B192C]/10">
            <div className="flex items-center gap-2 text-xs text-[#0B192C]/65 mb-3">
              <ShieldCheck className="w-4 h-4 text-[#D95D16] shrink-0" />
              <span>
                Inspect pre-loaded PPR-2025 tenders, compliance gaps, and BOQ scenarios immediately:
              </span>
            </div>
            <Button
              type="button"
              variant="accent"
              size="lg"
              loading={demoLoading}
              onClick={onDemoLogin}
              className="w-full"
            >
              {demoLoading ? 'Loading Sandbox...' : 'Enter Demo Contractor Workspace'}
            </Button>
          </div>
        </Card>
      </FadeReveal>
    </div>
  );
};

interface OnboardingScreenProps {
  organizationName: string;
  initialLanguage: LanguageCode;
  onComplete: (language: LanguageCode) => void;
}

const ALL_CATEGORIES: TenderCategory[] = ['WORKS', 'GOODS', 'SERVICES', 'CONSULTING'];
const DISTRICTS = [
  'Dhaka',
  'Gazipur',
  'Chattogram',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Rangpur',
  'Barishal',
];

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  organizationName,
  initialLanguage,
  onComplete,
}) => {
  const [categories, setCategories] = useState<TenderCategory[]>(['WORKS', 'GOODS']);
  const [districts, setDistricts] = useState<string[]>(['Dhaka', 'Gazipur']);
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);
  const [saving, setSaving] = useState(false);

  const toggleCat = (c: TenderCategory) => {
    setCategories((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };
  const toggleDist = (d: string) => {
    setDistricts((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/tenants/onboarding', {
        method: 'PATCH',
        body: JSON.stringify({
          preferredCategories: categories.length ? categories : ['WORKS'],
          preferredDistricts: districts.length ? districts : ['Dhaka'],
          language,
        }),
      });
      onComplete(language);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] relative overflow-hidden flex items-center justify-center px-4 py-12">
      <div className="absolute inset-0 pointer-events-none opacity-80">
        <ArchitecturalGridPattern tone="light" />
      </div>
      <FadeReveal className="relative z-10 w-full max-w-xl">
        <Card padded={false} className="p-7 sm:p-8 shadow-[0_8px_24px_rgba(11,25,44,0.06)]">
          <form onSubmit={handleFinish} className="space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#D95D16] mb-1">Workspace Onboarding</p>
              <h1 className="font-display text-2xl font-bold text-[#0B192C]">
                Configure {organizationName}
              </h1>
              <p className="text-sm text-[#0B192C]/65 mt-1">
                Tailor tender discovery filters, default procurement categories, and interface
                language.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0B192C] mb-2">
                Primary Procurement Categories
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ALL_CATEGORIES.map((c) => {
                  const active = categories.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleCat(c)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0B192C] text-white border-[#0B192C]'
                          : 'bg-white text-[#0B192C]/75 border-[#0B192C]/20 hover:border-[#0B192C]/40'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0B192C] mb-2">
                Priority Operating Districts
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DISTRICTS.map((d) => {
                  const active = districts.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDist(d)}
                      className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#D95D16] text-white border-[#D95D16]'
                          : 'bg-white text-[#0B192C]/75 border-[#0B192C]/20 hover:border-[#0B192C]/40'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0B192C] mb-2">Default Workspace Language</p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    language === 'en'
                      ? 'bg-[#0B192C] text-white border-[#0B192C]'
                      : 'border-[#0B192C]/20'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('bn')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    language === 'bn'
                      ? 'bg-[#0B192C] text-white border-[#0B192C]'
                      : 'border-[#0B192C]/20'
                  }`}
                >
                  বাংলা (Bangla)
                </button>
              </div>
            </div>

            <Button type="submit" variant="accent" size="lg" loading={saving} className="w-full">
              {saving ? 'Saving Preferences...' : 'Complete Setup & Enter Dashboard'}
            </Button>
          </form>
        </Card>
      </FadeReveal>
    </div>
  );
};
