'use client';

import { useApp } from '@/components/Providers';
import { PageHeader } from '@/components/ui';
import { AdvancesTab } from '@/components/HrTabs';

export default function Page() {
  const { tr } = useApp();
  return (
    <>
      <PageHeader title={tr('السلف', 'Advances')} sub={tr('سلف الموظفين وجداول الخصم', 'Employee advances and deductions')} />
      <AdvancesTab />
    </>
  );
}
