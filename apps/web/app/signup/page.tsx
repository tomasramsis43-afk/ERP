'use client';

import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { useApp } from '@/components/Providers';
import { Button, Field, Input, Select } from '@/components/ui';
import { TrovaMark } from '@/components/TrovaMark';

const COUNTRIES: Array<[string, string, string]> = [
  ['EG', 'مصر', 'Egypt'],
  ['SA', 'السعودية', 'Saudi Arabia'],
  ['AE', 'الإمارات', 'United Arab Emirates'],
  ['KW', 'الكويت', 'Kuwait'],
  ['QA', 'قطر', 'Qatar'],
  ['JO', 'الأردن', 'Jordan'],
  ['IQ', 'العراق', 'Iraq'],
  ['MA', 'المغرب', 'Morocco'],
  ['US', 'الولايات المتحدة', 'United States'],
];
const CURRENCIES = ['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'JOD', 'IQD', 'MAD', 'USD', 'EUR'];

export default function SignupPage() {
  const { tr, lang, toggleLang } = useApp();
  const router = useRouter();
  const [f, setF] = useState({ companyName: '', country: 'EG', currency: 'EGP', fullName: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  // Pre-warm the sleeping API container while the user fills the form.
  useEffect(() => {
    fetch('/api/proxy/health', { cache: 'no-store' }).catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password.length < 10) {
      setError(tr('كلمة المرور يجب ألا تقل عن 10 أحرف', 'Password must be at least 10 characters'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(f),
      });
      if (res.ok) {
        router.replace('/dashboard');
      } else {
        const body = await res.json().catch(() => null);
        setError(
          res.status === 409
            ? tr('هذا البريد مسجّل بالفعل، جرّب تسجيل الدخول', 'This email is already registered, try signing in')
            : (body?.message ?? tr('تعذر إنشاء الحساب', 'Could not create the account')),
        );
      }
    } catch {
      setError(tr('تعذر الاتصال بالخادم', 'Could not reach the server'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-art">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative', zIndex: 1 }}>
          <div className="brand-mark" style={{ width: 42, height: 42, flexBasis: 42 }}>
            <TrovaMark size={40} light />
          </div>
          <div style={{ fontWeight: 700, fontSize: 17 }}>TROVA ERP</div>
        </div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1>{tr('ابدأ تجربة مجانية 14 يوم.', 'Start your 14-day free trial.')}</h1>
          <p>
            {tr(
              'أنشئ شركتك في دقيقة: شجرة حسابات جاهزة، مخزن وفرع رئيسي، وصلاحيات كاملة. بدون بطاقة دفع.',
              'Create your company in a minute: a ready chart of accounts, a main branch and warehouse, full permissions. No card required.',
            )}
          </p>
        </div>
        <div style={{ fontSize: 12, color: '#8fa3c9', position: 'relative', zIndex: 1 }}>
          {tr('بعد انتهاء التجربة يتحول الحساب لقراءة فقط حتى التفعيل.', 'After the trial the account becomes read-only until activated.')}
        </div>
      </div>

      <div className="login-form-wrap">
        <form className="login-card" onSubmit={submit}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
            <div className="brand-mark">
              <TrovaMark size={34} />
            </div>
            <button type="button" className="btn ghost sm" onClick={toggleLang}>
              <Icon name="globe" size={14} />
              {lang === 'ar' ? 'English' : 'العربية'}
            </button>
          </div>
          <h2>{tr('إنشاء حساب', 'Create account')}</h2>
          <div className="sub">{tr('أدخل بيانات شركتك وحسابك', 'Enter your company and account details')}</div>

          <Field label={tr('اسم الشركة', 'Company name')}>
            <Input required minLength={2} value={f.companyName} onChange={set('companyName')} />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label={tr('الدولة', 'Country')}>
              <Select value={f.country} onChange={set('country')}>
                {COUNTRIES.map(([c, ar, en]) => (
                  <option key={c} value={c}>{tr(ar, en)}</option>
                ))}
              </Select>
            </Field>
            <Field label={tr('العملة', 'Currency')}>
              <Select value={f.currency} onChange={set('currency')}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={tr('اسمك', 'Your name')}>
            <Input required minLength={2} autoComplete="name" value={f.fullName} onChange={set('fullName')} />
          </Field>
          <Field label={tr('البريد الإلكتروني', 'Email')}>
            <Input type="email" required autoComplete="username" placeholder="name@company.com" value={f.email} onChange={set('email')} style={{ direction: 'ltr' }} />
          </Field>
          <Field label={tr('كلمة المرور (10 أحرف على الأقل)', 'Password (min 10 characters)')}>
            <Input type="password" required minLength={10} autoComplete="new-password" placeholder="••••••••••" value={f.password} onChange={set('password')} style={{ direction: 'ltr' }} />
          </Field>

          {error ? (
            <div className="alert error" style={{ marginBottom: 14 }}>
              <Icon name="alert" size={16} />
              <span>{error}</span>
            </div>
          ) : null}

          <Button type="submit" block size="lg" loading={busy}>
            {tr('ابدأ التجربة المجانية', 'Start free trial')}
          </Button>
          <div className="text-sm" style={{ marginTop: 10, textAlign: 'center' }}>
            <a href="/login">{tr('لديك حساب؟ تسجيل الدخول', 'Have an account? Sign in')}</a>
          </div>
        </form>
      </div>
    </div>
  );
}
