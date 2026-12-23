import React, { useMemo, useState } from 'react';
import {
  UserCheck,
  Plus,
  Calculator,
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  Send,
  SlidersHorizontal,
  Search,
  Check,
  X,
  Landmark,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { DonutChart, formatCompactNumber } from '@/components/ui/Charts';
import {
  UserRole,
  DepartmentRecord,
  EmployeeRecord,
  PayrollRunRecord,
  PayslipRecord,
  AttendanceRecord,
  LeaveRequestRecord,
  JournalEntry,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';
import { NewPayrollRunModal } from '@/components/erp/hr/NewPayrollRunModal';
import { PayslipDetailModal } from '@/components/erp/hr/PayslipDetailModal';
import { CreateEmployeeModal } from '@/components/erp/hr/CreateEmployeeModal';
import { LeaveRequestModal } from '@/components/erp/hr/LeaveRequestModal';

interface HrPayrollViewProps {
  departments: DepartmentRecord[];
  employees: EmployeeRecord[];
  payrollRuns: PayrollRunRecord[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequestRecord[];
  userRole: UserRole;
  userFullName: string;
  onAddEmployee: (emp: EmployeeRecord) => void;
  onCreatePayrollRun: (run: PayrollRunRecord) => void;
  onPostPayrollToGl: (runId: string, journalEntry: JournalEntry) => void;
  onSubmitLeave: (req: LeaveRequestRecord) => void;
  onUpdateLeaveStatus: (leaveId: string, status: 'APPROVED' | 'REJECTED') => void;
}

type HrTab = 'payroll' | 'employees' | 'tax_engine' | 'attendance';

export function HrPayrollView({
  departments,
  employees,
  payrollRuns,
  attendance,
  leaveRequests,
  userRole,
  userFullName,
  onAddEmployee,
  onCreatePayrollRun,
  onPostPayrollToGl,
  onSubmitLeave,
  onUpdateLeaveStatus,
}: HrPayrollViewProps) {
  const [activeTab, setActiveTab] = useState<HrTab>('payroll');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('ALL');

  // Modals
  const [isNewRunModalOpen, setIsNewRunModalOpen] = useState(false);
  const [isCreateEmployeeOpen, setIsCreateEmployeeOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState<PayslipRecord | null>(null);
  const [selectedPeriodLabel, setSelectedPeriodLabel] = useState('November 2026');

  // Simulator State for Kenyan Tax Engine
  const [simSalary, setSimSalary] = useState('180000');
  const [simAllowances, setSimAllowances] = useState('30000');

  const canCreate = hasPermission(userRole, 'HR_PAYROLL', 'CREATE');
  const canApprove = hasPermission(userRole, 'HR_PAYROLL', 'APPROVE');
  const canPostGl = hasPermission(userRole, 'HR_PAYROLL', 'POST_GL');

  // Active metrics
  const activeEmployees = employees.filter((e) => e.isActive);
  const latestRun = payrollRuns[0];
  const pendingLeaves = leaveRequests.filter((l) => l.status === 'PENDING').length;

  const latestRunSegments = useMemo(() => {
    if (!latestRun) return [];
    return [
      { label: 'Net Pay', value: latestRun.totalNetPayKes, color: '#059669', sublabel: 'Staff take-home' },
      { label: 'PAYE Tax', value: latestRun.totalPayeKes, color: '#E03616', sublabel: 'KRA progressive tax' },
      {
        label: 'NSSF & SHIF',
        value: latestRun.totalNssfKes + latestRun.totalNhifKes,
        color: '#141D2E',
        sublabel: 'Statutory social funds',
      },
      {
        label: 'Housing Levy',
        value: latestRun.totalHousingLevyKes,
        color: '#3B82F6',
        sublabel: '1.5% affordable housing',
      },
    ];
  }, [latestRun]);

  const handleOpenPayslip = (payslip: PayslipRecord, periodLabel: string) => {
    setSelectedPayslip(payslip);
    setSelectedPeriodLabel(periodLabel);
  };

  const handlePostRunToGl = (run: PayrollRunRecord) => {
    if (run.status === 'POSTED_TO_GL') return;

    const jeNumber = `JE-PAY-${run.year}-${run.month.toUpperCase().slice(0, 3)}`;

    // Balanced Atomic Journal Entry for Payroll (preserved verbatim):
    const journalEntry: JournalEntry = {
      id: `je_pay_${run.id}`,
      entryNumber: jeNumber,
      date: new Date().toISOString().slice(0, 10),
      reference: run.runNumber,
      memo: `Statutory Payroll GL Posting for ${run.periodLabel} (${run.employeeCount} active staff)`,
      postedBy: userFullName,
      createdBy: userFullName,
      status: 'POSTED',
      postedAt: new Date().toISOString(),
      sourceModule: 'HR_PAYROLL',
      lines: [
        {
          id: `line_pay_1_${Date.now()}`,
          accountId: 'acc_6010',
          accountNumber: '6010',
          accountName: 'Salaries & Wages Expense',
          description: `Total gross payroll expense for ${run.periodLabel}`,
          debit: run.totalGrossKes,
          credit: 0,
        },
        {
          id: `line_pay_2_${Date.now()}`,
          accountId: 'acc_2030',
          accountNumber: '2030',
          accountName: 'PAYE Tax Payable',
          description: `KRA Pay-As-You-Earn tax deduction liability (${run.periodLabel})`,
          debit: 0,
          credit: run.totalPayeKes,
        },
        {
          id: `line_pay_3_${Date.now()}`,
          accountId: 'acc_2020',
          accountNumber: '2040',
          accountName: 'Statutory Social Liabilities (NSSF & SHIF)',
          description: `Social security and health insurance contributions liability`,
          debit: 0,
          credit: run.totalNssfKes + run.totalNhifKes,
        },
        {
          id: `line_pay_4_${Date.now()}`,
          accountId: 'acc_2020',
          accountNumber: '2050',
          accountName: 'Affordable Housing Levy Payable',
          description: `Government 1.5% Housing levy deductions`,
          debit: 0,
          credit: run.totalHousingLevyKes,
        },
        {
          id: `line_pay_5_${Date.now()}`,
          accountId: 'acc_1020',
          accountNumber: '1020',
          accountName: 'Operating Bank Account (KES)',
          description: `Net electronic funds disbursement to staff bank accounts`,
          debit: 0,
          credit: run.totalNetPayKes,
        },
      ],
      totalDebit: run.totalGrossKes,
      totalCredit:
        run.totalPayeKes +
        (run.totalNssfKes + run.totalNhifKes) +
        run.totalHousingLevyKes +
        run.totalNetPayKes,
    };

    onPostPayrollToGl(run.id, journalEntry);
  };

  const filteredEmployees = employees.filter((emp) => {
    const matchesDept = selectedDeptFilter === 'ALL' || emp.departmentId === selectedDeptFilter;
    const matchesSearch =
      emp.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.kraPin.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.jobTitle.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesDept && matchesSearch;
  });

  // Simulator Calculations (preserved verbatim)
  const simBasic = parseFloat(simSalary) || 0;
  const simAllow = parseFloat(simAllowances) || 0;
  const simGross = simBasic + simAllow;
  const simNssf = Math.min(2160, Math.round(simGross * 0.06));
  const simTaxable = Math.max(0, simGross - simNssf);

  let simGrossTax = 0;
  let rem = simTaxable;
  const b1 = Math.min(rem, 24000);
  simGrossTax += b1 * 0.1;
  rem -= b1;
  if (rem > 0) {
    const b2 = Math.min(rem, 8333);
    simGrossTax += b2 * 0.25;
    rem -= b2;
  }
  if (rem > 0) {
    const b3 = Math.min(rem, 467667);
    simGrossTax += b3 * 0.3;
    rem -= b3;
  }
  if (rem > 0) {
    const b4 = Math.min(rem, 300000);
    simGrossTax += b4 * 0.325;
    rem -= b4;
  }
  if (rem > 0) simGrossTax += rem * 0.35;

  const simPaye = Math.max(0, Math.round(simGrossTax - 2400));
  const simNhif = Math.round(simGross * 0.0275);
  const simHousing = Math.round(simGross * 0.015);
  const simTotalDeductions = simPaye + simNssf + simNhif + simHousing;
  const simNet = simGross - simTotalDeductions;

  const simSegments = [
    { label: 'Net Pay', value: Math.max(0, simNet), color: '#059669' },
    { label: 'PAYE', value: simPaye, color: '#E03616' },
    { label: 'SHIF (2.75%)', value: simNhif, color: '#141D2E' },
    { label: 'Housing (1.5%)', value: simHousing, color: '#3B82F6' },
    { label: 'NSSF', value: simNssf, color: '#64748B' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="ERP Operations"
        meta={`${activeEmployees.length} active staff · ${payrollRuns.length} payroll runs`}
        title="HR & Statutory Payroll"
        description="Kenya Finance Act payroll engine (PAYE progressive brackets, NSSF Tier I/II, SHIF 2.75%, Housing Levy 1.5%), GL salary posting, and leave approvals."
        actions={
          canCreate ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsLeaveModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Calendar size={14} /> Submit Leave
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCreateEmployeeOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Plus size={14} /> Onboard Staff
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsNewRunModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Calculator size={14} /> Run Payroll
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Executive KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Monthly payroll gross"
          value={formatKES(latestRun ? latestRun.totalGrossKes : 0)}
          context={`${latestRun ? latestRun.periodLabel : 'No active run'} · ${activeEmployees.length} staff`}
          icon={<Wallet size={16} />}
        />
        <KpiCard
          label="Statutory taxes & levies"
          value={formatKES(latestRun ? latestRun.totalDeductionsKes : 0)}
          context="KRA PAYE · NSSF · SHIF · Housing"
          icon={<Landmark size={16} />}
        />
        <KpiCard
          label="Net salaries disbursed"
          value={formatKES(latestRun ? latestRun.totalNetPayKes : 0)}
          delta={
            latestRun && latestRun.totalGrossKes > 0
              ? `${((latestRun.totalNetPayKes / latestRun.totalGrossKes) * 100).toFixed(0)}% net`
              : undefined
          }
          deltaTone="positive"
          context="Bank clearing settlement"
          icon={<CheckCircle2 size={16} className="text-emerald-600" />}
        />
        <KpiCard
          emphasis={pendingLeaves > 0 ? 'accent' : 'default'}
          label="Pending leave requests"
          value={pendingLeaves > 0 ? `${pendingLeaves} Pending` : 'All Handled'}
          delta={pendingLeaves > 0 ? 'Review needed' : 'Clear'}
          deltaTone={pendingLeaves > 0 ? 'warning' : 'positive'}
          context="Manager signoff queue"
          icon={<Clock size={16} />}
        />
      </div>

      {/* Scrollable Subtab Navigation */}
      <SectionTabs<HrTab>
        variant="underline"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'payroll', label: 'Payroll Runs', count: payrollRuns.length, icon: <Calculator size={15} /> },
          { id: 'employees', label: 'Employee Directory', count: employees.length, icon: <UserCheck size={15} /> },
          { id: 'tax_engine', label: 'Tax Bands Simulator', icon: <SlidersHorizontal size={15} /> },
          { id: 'attendance', label: 'Attendance & Leave', count: leaveRequests.length, icon: <Calendar size={15} /> },
        ]}
      />

      {/* TAB 1: PAYROLL RUNS & GENERAL LEDGER INTEGRATION */}
      {activeTab === 'payroll' && (
        <div className="space-y-5">
          {latestRun && (
            <Surface>
              <SurfaceHeader
                title={`Latest run composition — ${latestRun.periodLabel}`}
                description={`Breakdown of gross obligation across net take-home pay and Kenyan statutory withholdings (${latestRun.employeeCount} staff).`}
              />
              <div className="p-5 sm:p-6">
                <DonutChart
                  segments={latestRunSegments}
                  centerLabel="Total gross"
                  centerValue={`KES ${formatCompactNumber(latestRun.totalGrossKes)}`}
                  valueFormatter={(v) => formatKES(v)}
                />
              </div>
            </Surface>
          )}

          {payrollRuns.map((run) => {
            const isPostedToGl = run.status === 'POSTED_TO_GL';
            return (
              <Surface key={run.id}>
                <SurfaceHeader
                  title={`${run.periodLabel} Statutory Payroll`}
                  description={`Run ${run.runNumber} · Approved by ${run.approvedBy}`}
                  actions={
                    <>
                      {isPostedToGl ? (
                        <Badge variant="success">Posted to GL</Badge>
                      ) : (
                        <Badge variant="bloodOrange">Unposted</Badge>
                      )}
                      {!isPostedToGl && canPostGl && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handlePostRunToGl(run)}
                          className="flex items-center gap-1.5"
                        >
                          <Send size={13} /> Post to GL (6010)
                        </Button>
                      )}
                    </>
                  }
                />

                {/* Clean hairline summary strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#EEF2F6] border-b border-[#EEF2F6] bg-[#FAFBFD]">
                  <div className="px-4 py-3.5">
                    <span className="text-[11px] font-medium text-[#64748B] block">Gross Salaries</span>
                    <span className="text-[14px] font-mono font-semibold tabular-nums text-[#0F172A]">
                      {formatKES(run.totalGrossKes)}
                    </span>
                  </div>
                  <div className="px-4 py-3.5">
                    <span className="text-[11px] font-medium text-[#64748B] block">PAYE Tax (KRA)</span>
                    <span className="text-[14px] font-mono font-semibold tabular-nums text-[#C42B0F]">
                      {formatKES(run.totalPayeKes)}
                    </span>
                  </div>
                  <div className="px-4 py-3.5">
                    <span className="text-[11px] font-medium text-[#64748B] block">NSSF &amp; SHIF</span>
                    <span className="text-[14px] font-mono font-semibold tabular-nums text-[#141D2E]">
                      {formatKES(run.totalNssfKes + run.totalNhifKes)}
                    </span>
                  </div>
                  <div className="px-4 py-3.5">
                    <span className="text-[11px] font-medium text-[#64748B] block">Housing Levy (1.5%)</span>
                    <span className="text-[14px] font-mono font-semibold tabular-nums text-[#141D2E]">
                      {formatKES(run.totalHousingLevyKes)}
                    </span>
                  </div>
                  <div className="px-4 py-3.5 col-span-2 sm:col-span-1">
                    <span className="text-[11px] font-medium text-emerald-700 block">Net Take-Home</span>
                    <span className="text-[14px] font-mono font-bold tabular-nums text-emerald-800">
                      {formatKES(run.totalNetPayKes)}
                    </span>
                  </div>
                </div>

                {/* Payslips Table */}
                <div className="overflow-x-auto">
                  <table className="enterprise-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>KRA PIN</th>
                        <th className="text-right">Basic</th>
                        <th className="text-right">Allowances</th>
                        <th className="text-right">Gross</th>
                        <th className="text-right">PAYE</th>
                        <th className="text-right">NSSF</th>
                        <th className="text-right">SHIF</th>
                        <th className="text-right">AHL</th>
                        <th className="text-right">Net Pay</th>
                        <th className="text-center">Slip</th>
                      </tr>
                    </thead>
                    <tbody>
                      {run.payslips.map((ps) => (
                        <tr key={ps.id}>
                          <td className="whitespace-nowrap">
                            <div className="font-semibold text-[#0F172A]">{ps.employeeName}</div>
                            <div className="text-[11px] text-[#64748B] font-mono">
                              {ps.employeeCode} · {ps.jobTitle}
                            </div>
                          </td>
                          <td className="font-mono text-[11.5px] text-[#475569] whitespace-nowrap">
                            {ps.kraPin}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {formatKES(ps.basicSalaryKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {formatKES(ps.allowancesKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                            {formatKES(ps.grossSalaryKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#C42B0F] font-medium whitespace-nowrap">
                            {formatKES(ps.payeTaxKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {formatKES(ps.nssfDeductionKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {formatKES(ps.nhifDeductionKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {formatKES(ps.housingLevyKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                            {formatKES(ps.netSalaryKes)}
                          </td>
                          <td className="text-center whitespace-nowrap">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenPayslip(ps, run.periodLabel)}
                              className="h-7 px-2.5 text-[11px] inline-flex items-center gap-1"
                            >
                              <FileText size={12} /> View
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {/* TAB 2: EMPLOYEE DIRECTORY */}
      {activeTab === 'employees' && (
        <Surface>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#EEF2F6]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
              <select
                value={selectedDeptFilter}
                onChange={(e) => setSelectedDeptFilter(e.target.value)}
                className="rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none w-full sm:w-auto"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-64">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                />
                <input
                  type="text"
                  placeholder="Search staff by name, code, PIN..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <span className="text-[12px] text-[#64748B] tabular-nums">
              Showing {filteredEmployees.length} employees
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-28">Staff Code</th>
                  <th>Employee Name &amp; Title</th>
                  <th>Department</th>
                  <th className="w-32">KRA PIN</th>
                  <th className="text-right w-32">Basic Salary</th>
                  <th className="text-right w-32">Allowances</th>
                  <th>Bank &amp; Account</th>
                  <th className="text-center w-24">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                      {emp.employeeCode}
                    </td>
                    <td>
                      <div className="font-semibold text-[#0F172A]">{emp.fullName}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {emp.jobTitle} · {emp.email}
                      </div>
                    </td>
                    <td className="text-[#334155] whitespace-nowrap">{emp.departmentName}</td>
                    <td className="font-mono font-medium text-[#0F172A] whitespace-nowrap">
                      {emp.kraPin}
                    </td>
                    <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(emp.basicSalaryKes)}
                    </td>
                    <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                      {formatKES(emp.housingAllowanceKes + emp.transportAllowanceKes)}
                    </td>
                    <td>
                      <div className="text-[#0F172A] font-medium">{emp.bankName}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">
                        {emp.bankAccountNumber}
                      </div>
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <Badge variant="success">Active</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      {/* TAB 3: STATUTORY TAX BANDS SIMULATOR */}
      {activeTab === 'tax_engine' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Surface className="lg:col-span-5">
            <SurfaceHeader
              title="Kenya Finance Act tax simulator"
              description="Test custom compensation against progressive monthly PAYE brackets and statutory levies."
            />
            <div className="p-5 sm:p-6 space-y-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                    Base Monthly Salary (KES)
                  </label>
                  <input
                    type="number"
                    value={simSalary}
                    onChange={(e) => setSimSalary(e.target.value)}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3.5 py-2.5 text-[13.5px] font-mono tabular-nums text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                    Monthly Cash Allowances (Housing &amp; Transport)
                  </label>
                  <input
                    type="number"
                    value={simAllowances}
                    onChange={(e) => setSimAllowances(e.target.value)}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3.5 py-2.5 text-[13.5px] font-mono tabular-nums text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] p-4 space-y-1.5 text-[12px] text-[#475569]">
                <div className="font-semibold text-[#0F172A] mb-1">Statutory Tax Brackets</div>
                <div className="flex justify-between"><span>First KES 24,000</span><span className="font-mono font-medium">10%</span></div>
                <div className="flex justify-between"><span>24,001 – 32,333</span><span className="font-mono font-medium">25%</span></div>
                <div className="flex justify-between"><span>32,334 – 500,000</span><span className="font-mono font-medium">30%</span></div>
                <div className="flex justify-between"><span>500,001 – 800,000</span><span className="font-mono font-medium">32.5%</span></div>
                <div className="flex justify-between"><span>Above KES 800,000</span><span className="font-mono font-medium">35%</span></div>
                <div className="pt-2 mt-2 border-t border-[#E6ECF2] flex justify-between">
                  <span>Personal relief</span>
                  <span className="font-mono font-medium">KES 2,400 / mo</span>
                </div>
                <div className="flex justify-between">
                  <span>SHIF / Housing Levy</span>
                  <span className="font-mono font-medium">2.75% · 1.5%</span>
                </div>
              </div>
            </div>
          </Surface>

          <Surface className="lg:col-span-7">
            <SurfaceHeader
              title="Computation & take-home breakdown"
              description={`Effective deduction rate: ${((simTotalDeductions / (simGross || 1)) * 100).toFixed(1)}% of gross remuneration.`}
            />
            <div className="p-5 sm:p-6 space-y-6">
              <DonutChart
                segments={simSegments}
                centerLabel="Net pay"
                centerValue={`KES ${formatCompactNumber(Math.max(0, simNet))}`}
                valueFormatter={(v) => formatKES(v)}
              />

              <div className="divide-y divide-[#EEF2F6] text-[13px] border-t border-[#EEF2F6]">
                <div className="flex justify-between py-2.5">
                  <span className="text-[#475569]">Gross Remuneration</span>
                  <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{formatKES(simGross)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#475569]">Less NSSF Deduction (max 2,160)</span>
                  <span className="font-mono tabular-nums text-[#334155]">{formatKES(simNssf)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="font-medium text-[#141D2E]">Taxable Pay for PAYE</span>
                  <span className="font-mono tabular-nums font-semibold text-[#141D2E]">{formatKES(simTaxable)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#C42B0F]">Net PAYE (after KES 2,400 relief)</span>
                  <span className="font-mono tabular-nums font-semibold text-[#C42B0F]">{formatKES(simPaye)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#475569]">SHIF / NHIF (2.75%)</span>
                  <span className="font-mono tabular-nums text-[#334155]">{formatKES(simNhif)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#475569]">Affordable Housing Levy (1.5%)</span>
                  <span className="font-mono tabular-nums text-[#334155]">{formatKES(simHousing)}</span>
                </div>
                <div className="flex justify-between py-2.5 font-semibold text-[#C42B0F]">
                  <span>Total Deductions</span>
                  <span className="font-mono tabular-nums">{formatKES(simTotalDeductions)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#141D2E] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[12px] font-medium text-slate-300 block">
                    Calculated net monthly pay
                  </span>
                  <span className="text-[11.5px] text-slate-400">
                    Effective tax &amp; levy rate {((simTotalDeductions / (simGross || 1)) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="font-mono text-[24px] font-bold tracking-tight tabular-nums text-white">
                  {formatKES(simNet)}
                </div>
              </div>
            </div>
          </Surface>
        </div>
      )}

      {/* TAB 4: ATTENDANCE & LEAVE APPROVALS */}
      {activeTab === 'attendance' && (
        <div className="space-y-5">
          <Surface>
            <SurfaceHeader
              title="Staff leave applications"
              description="Approval queue for annual, sick, and personal leave requests."
              actions={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsLeaveModalOpen(true)}
                  className="flex items-center gap-1.5"
                >
                  <Plus size={13} /> Apply for Leave
                </Button>
              }
            />
            <div className="overflow-x-auto">
              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th className="w-32">Leave Type</th>
                    <th className="w-28">Start</th>
                    <th className="w-28">End</th>
                    <th className="text-center w-24">Duration</th>
                    <th>Reason / Handover</th>
                    <th className="text-center w-28">Status</th>
                    <th className="text-right w-40">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leaveRequests.map((lr) => {
                    const isPending = lr.status === 'PENDING';
                    const isApproved = lr.status === 'APPROVED';

                    return (
                      <tr key={lr.id}>
                        <td className="font-semibold text-[#0F172A] whitespace-nowrap">
                          {lr.employeeName}
                        </td>
                        <td className="whitespace-nowrap">
                          <Badge variant="frost">{lr.leaveType}</Badge>
                        </td>
                        <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                          {lr.startDate}
                        </td>
                        <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                          {lr.endDate}
                        </td>
                        <td className="text-center font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                          {lr.daysCount}d
                        </td>
                        <td className="text-[#475569]">{lr.reason}</td>
                        <td className="text-center whitespace-nowrap">
                          <Badge
                            variant={isApproved ? 'success' : isPending ? 'bloodOrange' : 'neutral'}
                          >
                            {lr.status}
                          </Badge>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {isPending && canApprove ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onUpdateLeaveStatus(lr.id, 'APPROVED')}
                                className="h-7 px-2 text-[11px] border-emerald-600/40 text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1"
                              >
                                <Check size={12} /> Approve
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onUpdateLeaveStatus(lr.id, 'REJECTED')}
                                className="h-7 px-2 text-[11px] border-rose-300 text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1"
                              >
                                <X size={12} /> Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11.5px] text-[#64748B]">
                              {lr.approvedBy ? `By ${lr.approvedBy}` : 'Processed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Surface>

          <Surface>
            <SurfaceHeader
              title="Daily biometric attendance log"
              description="Clock-in and clock-out activity across active personnel."
            />
            <div className="overflow-x-auto">
              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th className="w-28">Date</th>
                    <th className="w-28">Clock In</th>
                    <th className="w-28">Clock Out</th>
                    <th className="text-right w-28">Hours</th>
                    <th className="text-center w-28">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((att) => (
                    <tr key={att.id}>
                      <td className="font-semibold text-[#0F172A] whitespace-nowrap">
                        {att.employeeName}
                      </td>
                      <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                        {att.date}
                      </td>
                      <td className="font-mono text-[11.5px] text-emerald-700 font-semibold whitespace-nowrap">
                        {att.clockInTime}
                      </td>
                      <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                        {att.clockOutTime}
                      </td>
                      <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {att.hoursWorked} hrs
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <Badge variant={att.status === 'PRESENT' ? 'success' : 'bloodOrange'}>
                          {att.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Surface>
        </div>
      )}

      <NewPayrollRunModal
        isOpen={isNewRunModalOpen}
        onClose={() => setIsNewRunModalOpen(false)}
        employees={employees}
        userFullName={userFullName}
        onCreatePayrollRun={onCreatePayrollRun}
      />

      <PayslipDetailModal
        isOpen={!!selectedPayslip}
        onClose={() => setSelectedPayslip(null)}
        payslip={selectedPayslip}
        periodLabel={selectedPeriodLabel}
      />

      <CreateEmployeeModal
        isOpen={isCreateEmployeeOpen}
        onClose={() => setIsCreateEmployeeOpen(false)}
        departments={departments}
        onAddEmployee={onAddEmployee}
      />

      <LeaveRequestModal
        isOpen={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        employees={employees}
        onSubmitLeave={onSubmitLeave}
      />
    </div>
  );
}
