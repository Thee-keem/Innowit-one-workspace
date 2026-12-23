import React, { useState } from 'react';
import { Check, Minus, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Surface } from '@/components/ui/Surface';
import { UserRole, SystemModule, ActionType } from '@/types';
import { ROLE_PERMISSIONS, ROLE_METADATA } from '@/modules/auth/rbac';

const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'EXECUTIVE',
  'FINANCE_MANAGER',
  'ACCOUNTANT',
  'SALES_MANAGER',
  'SALES_REP',
  'PROCUREMENT_OFFICER',
  'INVENTORY_MANAGER',
  'HR_MANAGER',
  'PROJECT_MANAGER',
  'EMPLOYEE',
];

const ALL_MODULES: SystemModule[] = [
  'COLLABORATION',
  'CRM',
  'ACCOUNTING',
  'INVENTORY',
  'PROCUREMENT',
  'SALES',
  'HR_PAYROLL',
  'ETIMS_COMPLIANCE',
  'BI_REPORTS',
  'SYSTEM_ADMIN',
];

interface RbacMatrixViewProps {
  currentRole: UserRole;
  onOpenRoleSwitcher: () => void;
}

export function RbacMatrixView({
  currentRole,
  onOpenRoleSwitcher,
}: RbacMatrixViewProps) {
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<UserRole | 'ALL'>('ALL');

  const displayedRoles =
    selectedRoleFilter === 'ALL'
      ? ALL_ROLES
      : ALL_ROLES.filter((r) => r === selectedRoleFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="System Governance & Audit"
        meta="12 roles · 10 subsystems"
        title="RBAC Permissions Matrix"
        description="Authoritative operational access boundaries across all standardized enterprise roles and functional subsystems."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenRoleSwitcher}
            className="flex items-center gap-1.5"
          >
            <UserCheck size={14} /> Switch Role ({ROLE_METADATA[currentRole]?.label || currentRole})
          </Button>
        }
      />

      <Surface className="p-2.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedRoleFilter('ALL')}
          className={`px-3 py-1.5 text-[12px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedRoleFilter === 'ALL'
              ? 'bg-[#141D2E] text-white'
              : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
          }`}
        >
          All 12 Roles
        </button>
        {ALL_ROLES.map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => setSelectedRoleFilter(role)}
            className={`px-3 py-1.5 text-[12px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedRoleFilter === role
                ? 'bg-[#141D2E] text-white'
                : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
            }`}
          >
            {ROLE_METADATA[role].label}
          </button>
        ))}
      </Surface>

      <Surface>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px] border-collapse">
            <thead className="bg-[#111827] text-[11px] font-semibold text-slate-200 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 min-w-[190px] bg-[#111827] border-r border-white/[0.08] sticky left-0 z-10">
                  Enterprise Role
                </th>
                {ALL_MODULES.map((mod) => (
                  <th
                    key={mod}
                    className="py-3.5 px-3 text-center whitespace-nowrap min-w-[116px] text-slate-300"
                  >
                    {mod.replace('_', ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {displayedRoles.map((role) => {
                const meta = ROLE_METADATA[role];
                const isCurrent = role === currentRole;

                return (
                  <tr
                    key={role}
                    className={`transition-colors ${
                      isCurrent ? 'bg-[#F3F6FA]' : 'hover:bg-[#FAFBFD]'
                    }`}
                  >
                    <td
                      className={`py-3 px-4 border-r border-[#EEF2F6] sticky left-0 z-10 ${
                        isCurrent ? 'bg-[#F3F6FA]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] text-[12.5px]">
                          {meta.label}
                        </span>
                        {isCurrent && <Badge variant="bloodOrange">Active</Badge>}
                      </div>
                      <div className="text-[11px] text-[#64748B] font-mono mt-0.5">{role}</div>
                    </td>

                    {ALL_MODULES.map((mod) => {
                      const actions: ActionType[] = ROLE_PERMISSIONS[role]?.[mod] || [];
                      const hasAccess = actions.length > 0;
                      const hasGl = actions.includes('POST_GL');
                      const hasTax = actions.includes('TRANSMIT_TAX');
                      const hasApprove = actions.includes('APPROVE');

                      return (
                        <td key={mod} className="py-3 px-2 text-center align-middle">
                          {hasAccess ? (
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="inline-flex items-center gap-0.5 text-[#141D2E] text-[10.5px] font-mono font-semibold">
                                <Check size={12} className="text-emerald-600" /> VIEW
                              </span>
                              {hasGl && (
                                <span className="text-[10px] font-mono text-white bg-[#141D2E] px-1.5 py-0.5 rounded font-medium">
                                  POST_GL
                                </span>
                              )}
                              {hasTax && (
                                <span className="text-[10px] font-mono text-[#C42B0F] bg-[#E03616]/[0.09] px-1.5 py-0.5 rounded font-semibold">
                                  TRANSMIT
                                </span>
                              )}
                              {hasApprove && !hasGl && !hasTax && (
                                <span className="text-[10px] font-mono text-[#475569] bg-[#EDF2F7] px-1.5 py-0.5 rounded font-medium">
                                  APPROVE
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center text-[#CBD5E1]">
                              <Minus size={14} />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3.5 bg-[#FAFBFD] border-t border-[#EEF2F6] text-[12px] text-[#64748B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 text-[#141D2E] font-medium">
              <Check size={13} className="text-emerald-600" /> Authorized scope
            </span>
            <span className="inline-flex items-center gap-1 text-[#94A3B8]">
              <Minus size={13} /> Restricted
            </span>
          </div>
          <span className="font-mono text-[11.5px]">
            12 roles × 10 subsystems × 7 granular actions
          </span>
        </div>
      </Surface>
    </div>
  );
}
