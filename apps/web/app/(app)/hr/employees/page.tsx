'use client';

import { useApp } from '@/components/Providers';
import { PageHeader } from '@/components/ui';
import { EmployeesTab } from '@/components/HrTabs';

export default function Page() {
  const { tr } = useApp();
  return (
    <>
      <PageHeader title={tr('الموظفون', 'Employees')} sub={tr('ملفات الموظفين وبياناتهم الوظيفية والتأمينية', 'Employee files, job and insurance data')} />
      <EmployeesTab />
    </>
  );
}
