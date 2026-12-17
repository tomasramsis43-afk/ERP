'use client';

import React from 'react';
import { useApp } from './Providers';
import { useApi } from '@/lib/hooks';

type Billing = { name: string; plan: string; readOnly: boolean; trialEndsAt: string | null; daysLeft: number | null };

const WHATSAPP = 'https://wa.me/201559287757';

/** Shows the remaining trial days, or the read-only notice with an activation link. Hidden for paid plans. */
export function TrialBanner() {
  const { tr } = useApp();
  const status = useApi<Billing>('billing/status');
  const b = status.data;
  if (!b || (b.plan !== 'TRIAL' && !b.readOnly)) return null;
  const msg = b.readOnly
    ? tr('انتهت فترة التجربة — الحساب للقراءة فقط. فعّل الاشتراك لاستكمال التسجيل والتعديل.', 'Your trial has ended — the account is read-only. Activate your subscription to keep editing.')
    : tr(`تجربة مجانية: متبقي ${b.daysLeft ?? 0} يوم`, `Free trial: ${b.daysLeft ?? 0} days left`);
  const link = `${WHATSAPP}?text=${encodeURIComponent(tr(`أريد تفعيل Trova ERP لشركة ${b.name}`, `I want to activate Trova ERP for ${b.name}`))}`;
  return (
    <div className={`alert ${b.readOnly ? 'error' : 'info'}`} role="status" style={{ margin: '10px 16px 0', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <span>{msg}</span>
      <a className="btn sm" href={link} target="_blank" rel="noopener noreferrer">{tr('تفعيل عبر واتساب', 'Activate via WhatsApp')}</a>
    </div>
  );
}
