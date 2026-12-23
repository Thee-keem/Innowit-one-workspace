import React, { useState } from 'react';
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
  Printer,
  ShieldCheck,
  Check,
  X,
  Calendar as CalendarIcon,
  Warehouse,
  Send as SendIcon,
  Package,
  Truck,
  Clock as ClockIcon,
  Plus as PlusIcon,
  CheckCircle2 as CheckCircle2Icon,
  AlertTriangle,
  Eye,
  Filter,
  ChevronDown,
  ChevronUp,
  User,
  Edit2,
  Trash2,
  FileText as FileTextIcon,
  Users,
  CreditCard,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Table, Column } from '@/components/ui/Table';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Progress } from '@/components/ui/Progress';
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

  const handleOpenPayslip = (payslip: PayslipRecord, periodLabel: string) => {
    setSelectedPayslip(payslip);
    setSelectedPeriodLabel(periodLabel);
  };

  const handlePostRunToGl = (run: PayrollRunRecord) => {
    if (run.status === 'POSTED_TO_GL') return;

    const jeNumber = `JE-PAY-${run.year}-${run.month.toUpperCase().slice(0, 3)}`;

    // Balanced Atomic Journal Entry for Payroll:
    // Dr 6010 Salaries & Wages Expense (Total Gross)
    // Cr 2030 PAYE Tax Payable (KRA Liability)
    // Cr 2040 NSSF / NHIF Statutory Social Liabilities
    // Cr 2050 Housing Levy Payable
    // Cr 2060 Net Salaries Payable / Bank Clearing (Net Disbursement)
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

  // Simulator Calculations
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

  // ============================================================
  // Table Columns
  // ============================================================

  const payrollRunColumns: Column<PayrollRunRecord>[] = [
    {
      key: 'runNumber',
      header: 'Run #',
      width: '90px',
      accessor: (r) => r.runNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'period',
      header: 'Period',
      width: '100px',
      accessor: (r) => r.periodLabel,
    },
    {
      key: 'employeeCount',
      header: 'Staff',
      width: '70px',
      align: 'center',
      accessor: (r) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{r.employeeCount}</span>
      ),
    },
    {
      key: 'gross',
      header: 'Gross (KES)',
      width: '110px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono font-bold text-[#0F172A] tabular-nums">{formatKES(r.totalGrossKes)}</span>
      ),
    },
    {
      key: 'paye',
      header: 'PAYE (KES)',
      width: '100px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono font-bold text-[#E03616] tabular-nums">{formatKES(r.totalPayeKes)}</span>
      ),
    },
    {
      key: 'statutory',
      header: 'NSSF+SHIF+Housing (KES)',
      width: '130px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono font-bold text-[#1B2436] tabular-nums">
          {formatKES(r.totalNssfKes + r.totalNhifKes + r.totalHousingLevyKes)}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Net Pay (KES)',
      width: '110px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono font-bold text-emerald-800 tabular-nums">{formatKES(r.totalNetPayKes)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '120px',
      align: 'center',
      accessor: (r) => (
        <Badge
          variant={
            r.status === 'POSTED_TO_GL'
              ? 'success'
              : r.status === 'APPROVED'
              ? 'warning'
              : 'default'
          }
          className="text-[10px]"
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      width: '120px',
      align: 'center',
      accessor: (r) => (
        <div className="flex items-center justify-center gap-1">
          {!r.status.includes('POSTED') && canPostGl && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => handlePostRunToGl(r)}
              className="text-xs h-7 px-2 flex items-center gap-1"
            >
              <SendIcon size={12} /> Post to GL
            </Button>
          )}
          {r.status === 'POSTED_TO_GL' && (
            <span className="text-xs text-emerald-800 font-semibold flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md">
              <CheckCircle2Icon size={14} className="text-emerald-600" /> GL Posted
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const runPayslips = payrollRuns.find((pr) => pr.id === r.id)?.payslips;
              if (runPayslips?.[0]) handleOpenPayslip(runPayslips[0], r.periodLabel);
            }}
            className="text-xs h-7 px-2"
          >
            <FileTextIcon size={12} /> Payslips
          </Button>
        </div>
      ),
    },
  ];

  const employeeColumns: Column<EmployeeRecord>[] = [
    {
      key: 'employeeCode',
      header: 'Staff Code',
      width: '100px',
      accessor: (e) => e.employeeCode,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'name',
      header: 'Employee Name & Title',
      width: '180px',
      accessor: (e) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{e.fullName}</div>
          <div className="text-[10px] text-[#64748B]">{e.jobTitle} • {e.email}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'department',
      header: 'Department',
      width: '110px',
      accessor: (e) => (
        <span className="text-[#0F172A]">{e.departmentName}</span>
      ),
    },
    {
      key: 'kraPin',
      header: 'KRA Tax PIN',
      width: '120px',
      accessor: (e) => (
        <span className="font-mono font-semibold text-[#0F172A]">{e.kraPin}</span>
      ),
    },
    {
      key: 'basicSalary',
      header: 'Basic Salary',
      width: '100px',
      align: 'right',
      accessor: (e) => (
        <span className="font-mono tabular-nums text-[#0F172A] font-semibold">{formatKES(e.basicSalaryKes)}</span>
      ),
    },
    {
      key: 'allowances',
      header: 'Allowances',
      width: '100px',
      align: 'right',
      accessor: (e) => (
        <span className="font-mono tabular-nums text-[#54657E]">{formatKES(e.housingAllowanceKes + e.transportAllowanceKes)}</span>
      ),
    },
    {
      key: 'bank',
      header: 'Bank & Account',
      width: '140px',
      accessor: (e) => (
        <div className="text-xs">
          <div className="text-[#0F172A]">{e.bankName}</div>
          <div className="text-[10px] font-mono text-[#64748B]">{e.bankAccountNumber}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '90px',
      align: 'center',
      accessor: (e) => (
        <Badge variant="success" className="text-[10px]">
          Active Staff
        </Badge>
      ),
    },
  ];

  const attendanceColumns: Column<AttendanceRecord>[] = [
    {
      key: 'employeeName',
      header: 'Employee',
      width: '140px',
      accessor: (a) => a.employeeName,
      className: 'font-semibold text-[#0F172A]',
    },
    {
      key: 'date',
      header: 'Date',
      width: '100px',
      accessor: (a) => (
        <span className="font-mono text-[11px] text-[#54657E]">{a.date}</span>
      ),
    },
    {
      key: 'clockIn',
      header: 'Clock In',
      width: '100px',
      accessor: (a) => (
        <span className="font-mono text-[11px] text-emerald-800 font-semibold">{a.clockInTime}</span>
      ),
    },
    {
      key: 'clockOut',
      header: 'Clock Out',
      width: '100px',
      accessor: (a) => (
        <span className="font-mono text-[11px] text-[#54657E]">{a.clockOutTime}</span>
      ),
    },
    {
      key: 'hours',
      header: 'Hours Logged',
      width: '100px',
      align: 'right',
      accessor: (a) => (
        <span className="font-mono font-bold text-[#0F172A]">{a.hoursWorked} hrs</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      align: 'center',
      accessor: (a) => (
        <Badge
          variant={a.status === 'PRESENT' ? 'success' : 'warning'}
          className="text-[10px]"
        >
          {a.status}
        </Badge>
      ),
    },
  ];

  const leaveRequestColumns: Column<LeaveRequestRecord>[] = [
    {
      key: 'employeeName',
      header: 'Employee',
      width: '140px',
      accessor: (l) => l.employeeName,
      className: 'font-semibold text-[#0F172A]',
    },
    {
      key: 'leaveType',
      header: 'Leave Type',
      width: '100px',
      accessor: (l) => (
        <Badge variant="frost" className="text-[10px]">{l.leaveType}</Badge>
      ),
    },
    {
      key: 'startDate',
      header: 'Start Date',
      width: '100px',
      accessor: (l) => (
        <span className="font-mono text-[11px] text-[#54657E]">{l.startDate}</span>
      ),
    },
    {
      key: 'endDate',
      header: 'End Date',
      width: '100px',
      accessor: (l) => (
        <span className="font-mono text-[11px] text-[#54657E]">{l.endDate}</span>
      ),
    },
    {
      key: 'days',
      header: 'Duration',
      width: '90px',
      align: 'center',
      accessor: (l) => (
        <span className="font-mono font-bold text-[#0F172A]">{l.daysCount} Days</span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason / Handover',
      width: '150px',
      accessor: (l) => (
        <span className="text-[#54657E]">{l.reason}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      align: 'center',
      accessor: (l) => (
        <Badge
          variant={
            l.status === 'APPROVED' ? 'success' : l.status === 'PENDING' ? 'warning' : 'danger'
          }
          className="text-[10px]"
        >
          {l.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      width: '120px',
      align: 'right',
      accessor: (l) => {
        const isPending = l.status === 'PENDING';
        const isApproved = l.status === 'APPROVED';
        return (
          <div className="flex items-center justify-end gap-1.5">
            {isPending && canApprove && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onUpdateLeaveStatus(l.id, 'APPROVED')}
                className="h-6 px-2 text-[10px] border-emerald-600 text-emerald-700 hover:bg-emerald-50 flex items-center gap-1"
              >
                <Check className="w-4 h-4 mr-1" /> Approve
              </Button>
            )}
            {isPending && canApprove && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onUpdateLeaveStatus(l.id, 'REJECTED')}
                className="h-6 px-2 text-[10px] border-rose-300 text-rose-700 hover:bg-rose-50 flex items-center gap-1"
              >
                <X className="w-4 h-4 mr-1" /> Reject
              </Button>
            )}
            {!isPending && (
              <span className="text-[11px] text-[#64748B]">
                {l.approvedBy ? `By ${l.approvedBy}` : 'Processed'}
              </span>
            )}
          </div>
        );
      },
    },
  ];

  // ============================================================
  // Render
  // ============================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <UserCheck className="text-[#E03616]" size={22} />
              Human Resources & Statutory Kenyan Payroll
            </h1>
            <Badge variant="slateBlue">Statutory HR</Badge>
          </div>
          <p className="mt-1 text-xs text-[#54657E]">
            Kenya Finance Act statutory payroll calculation (PAYE progressive tax, NSSF Tier I/II, SHIF 2.75%, Housing Levy 1.5%), atomic General Ledger salary posting, and leave management.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsLeaveModalOpen(true)}
                className="flex items-center gap-1.5 text-xs bg-white"
              >
                <CalendarIcon size={14} /> Submit Leave Request
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCreateEmployeeOpen(true)}
                className="flex items-center gap-1.5 text-xs bg-white"
              >
                <Plus size={14} /> Onboard Staff
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsNewRunModalOpen(true)}
                className="flex items-center gap-1.5 text-xs"
              >
                <Calculator size={14} /> Run Monthly Payroll
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards Strip */}
      <KPICardGrid
        cards={[
          {
            label: 'Monthly Payroll Gross',
            value: formatKES(latestRun ? latestRun.totalGrossKes : 0),
            subtitle: `${latestRun ? latestRun.periodLabel : 'No active run'} • ${activeEmployees.length} Staff`,
            icon: <Calculator size={14} />,
            iconColor: '#0F172A',
          },
          {
            label: 'Statutory Taxes & Levies',
            value: formatKES(latestRun ? latestRun.totalDeductionsKes : 0),
            subtitle: 'KRA PAYE + NSSF + SHIF + Housing',
            icon: <ShieldCheck size={14} />,
            iconColor: '#E03616',
          },
          {
            label: 'Net Salaries Disbursed',
            value: formatKES(latestRun ? latestRun.totalNetPayKes : 0),
            subtitle: 'Bank clearing settlement',
            icon: <CreditCard size={14} />,
            iconColor: '#047857',
          },
          {
            label: 'Pending Leave Requests',
            value: pendingLeaves,
            subtitle: pendingLeaves > 0 ? 'Manager Signoff Required' : 'All Handled',
            icon: <ClockIcon size={14} />,
            iconColor: pendingLeaves > 0 ? '#E03616' : '#047857',
          },
        ]}
        columns={4}
        gap={4}
      />

      {/* Subtab Navigation */}
      <Tabs
        tabs={[
          { id: 'payroll', label: 'Statutory Payroll Runs', icon: <Calculator size={14} />, badge: payrollRuns.length },
          { id: 'employees', label: 'Employee Directory', icon: <UserCheck size={14} />, badge: employees.length },
          { id: 'tax_engine', label: 'Kenya Statutory Tax Engine', icon: <SlidersHorizontal size={14} /> },
          { id: 'attendance', label: 'Attendance & Leave Approvals', icon: <CalendarIcon size={14} />, badge: leaveRequests.length },
        ]}
        activeTab={activeTab}
        onChange={(tabId: string) => setActiveTab(tabId as HrTab)}
        variant="underline"
        fullWidth
      />

      {/* TAB 1: PAYROLL RUNS & GENERAL LEDGER INTEGRATION */}
      <TabPanel id="payroll" activeTab={activeTab}>
        <div className="space-y-6">
          {payrollRuns.map((run) => {
            const isPostedToGl = run.status === 'POSTED_TO_GL';
            return (
              <div
                key={run.id}
                className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs space-y-4"
              >
                {/* Payroll Run Header Bar */}
                <div className="p-4 bg-[#E8EEF5] border-b border-[#D8E2EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-lg bg-[#1B2436] text-white flex items-center justify-center font-mono font-bold text-xs">
                      {run.month.slice(0, 3).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-[#0F172A] flex items-center gap-2">
                        {run.periodLabel} Statutory Payroll Execution
                        {isPostedToGl ? (
                          <Badge variant="success" className="text-[10px]">
                            Posted to General Ledger
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="text-[10px]">
                            Approved / Unposted to GL
                          </Badge>
                        )}
                      </h3>
                      <span className="text-[11px] text-[#54657E] font-mono">
                        Run Ref: {run.runNumber} • Approved by: {run.approvedBy}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isPostedToGl && canPostGl && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handlePostRunToGl(run)}
                        className="text-xs flex items-center gap-1.5"
                      >
                        <SendIcon size={13} /> Post to General Ledger (Account 6010)
                      </Button>
                    )}
                    {isPostedToGl && (
                      <span className="text-xs text-emerald-800 font-semibold flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md">
                        <CheckCircle2Icon size={14} className="text-emerald-600" /> GL Balanced
                      </span>
                    )}
                  </div>
                </div>

                {/* Aggregated Totals Bar */}
                <div className="px-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono">
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-[#D8E2EC]">
                    <span className="text-[10px] text-[#64748B] block uppercase">Gross Salaries</span>
                    <span className="font-bold text-[#0F172A]">{formatKES(run.totalGrossKes)}</span>
                  </div>
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-[#D8E2EC]">
                    <span className="text-[10px] text-[#64748B] block uppercase">PAYE Tax (KRA)</span>
                    <span className="font-bold text-[#E03616]">{formatKES(run.totalPayeKes)}</span>
                  </div>
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-[#D8E2EC]">
                    <span className="text-[10px] text-[#64748B] block uppercase">NSSF & SHIF (2.75%)</span>
                    <span className="font-bold text-[#1B2436]">
                      {formatKES(run.totalNssfKes + run.totalNhifKes)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-[#D8E2EC]">
                    <span className="text-[10px] text-[#64748B] block uppercase">Housing Levy (1.5%)</span>
                    <span className="font-bold text-[#1B2436]">{formatKES(run.totalHousingLevyKes)}</span>
                  </div>
                  <div className="p-2.5 rounded bg-emerald-50/70 border border-emerald-200">
                    <span className="text-[10px] text-emerald-800 block uppercase font-bold">Net Take-Home Pay</span>
                    <span className="font-bold text-emerald-950">{formatKES(run.totalNetPayKes)}</span>
                  </div>
                </div>

                {/* Payslips Table */}
                <div className="px-4 pb-4">
                  <Table
                    columns={[
                      {
                        key: 'employeeName',
                        header: 'Employee',
                        width: '150px',
                        accessor: (ps) => (
                          <div className="min-w-0">
                            <span className="font-semibold text-[#0F172A]">{ps.employeeName}</span>
                            <span className="text-[10px] text-[#64748B] block font-mono">
                              {ps.employeeCode} • {ps.jobTitle}
                            </span>
                          </div>
                        ),
                        className: 'min-w-0',
                      },
                      {
                        key: 'kraPin',
                        header: 'KRA PIN',
                        width: '110px',
                        accessor: (ps) => (
                          <span className="font-mono text-[11px] text-[#54657E]">{ps.kraPin}</span>
                        ),
                      },
                      {
                        key: 'basic',
                        header: 'Basic (KES)',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono text-[11px] text-[#54657E]">{formatKES(ps.basicSalaryKes)}</span>
                        ),
                      },
                      {
                        key: 'allowances',
                        header: 'Allowances',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono text-[11px] text-[#54657E]">{formatKES(ps.allowancesKes)}</span>
                        ),
                      },
                      {
                        key: 'gross',
                        header: 'Gross Pay',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono font-bold text-[#0F172A] tabular-nums">{formatKES(ps.grossSalaryKes)}</span>
                        ),
                      },
                      {
                        key: 'paye',
                        header: 'PAYE',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono font-semibold text-[#E03616] tabular-nums">{formatKES(ps.payeTaxKes)}</span>
                        ),
                      },
                      {
                        key: 'nssf',
                        header: 'NSSF',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono text-[11px] text-[#54657E]">{formatKES(ps.nssfDeductionKes)}</span>
                        ),
                      },
                      {
                        key: 'shif',
                        header: 'SHIF',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono text-[11px] text-[#54657E]">{formatKES(ps.nhifDeductionKes)}</span>
                        ),
                      },
                      {
                        key: 'housing',
                        header: 'AHL (1.5%)',
                        width: '100px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono text-[11px] text-[#54657E]">{formatKES(ps.housingLevyKes)}</span>
                        ),
                      },
                      {
                        key: 'net',
                        header: 'Net Salary',
                        width: '110px',
                        align: 'right',
                        accessor: (ps) => (
                          <span className="font-mono font-bold text-emerald-800 tabular-nums">{formatKES(ps.netSalaryKes)}</span>
                        ),
                      },
                      {
                        key: 'payslipAction',
                        header: 'Payslip',
                        width: '90px',
                        align: 'center',
                        accessor: (ps) => (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenPayslip(ps, run.periodLabel)}
                            className="h-6 px-2 text-[10px] flex items-center gap-1 mx-auto"
                          >
                            <FileTextIcon size={11} /> View
                          </Button>
                        ),
                      },
                    ]}
                    data={run.payslips}
                    keyAccessor={(ps) => ps.id}
                    isLoading={false}
                    emptyMessage="No payslips in this run"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </TabPanel>

      {/* TAB 2: EMPLOYEE DIRECTORY */}
      <TabPanel id="employees" activeTab={activeTab}>
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Select
                value={selectedDeptFilter}
                onChange={(e) => setSelectedDeptFilter(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Departments' },
                  ...departments.map((d) => ({ value: d.id, label: d.name })),
                ]}
                className="w-56"
              />

              <div className="relative w-64">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                />
                <Input
                  type="text"
                  placeholder="Search staff by name, code, PIN..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <span className="text-xs text-[#54657E]">
              Showing {filteredEmployees.length} active employees
            </span>
          </div>

          <Table
            columns={employeeColumns}
            data={filteredEmployees}
            keyAccessor={(e) => e.id}
            isLoading={false}
            emptyMessage="No employees found"
            showBorders={true}
            stickyHeader={true}
          />
        </div>
      </TabPanel>

      {/* TAB 3: STATUTORY TAX BANDS SIMULATOR */}
      <TabPanel id="tax_engine" activeTab={activeTab}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Input Controls */}
          <div className="rounded-xl border border-[#D8E2EC] bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
              <Calculator size={18} className="text-[#E03616]" />
              Kenya Finance Act 2023/2024 Interactive Tax Engine
            </h3>
            <p className="text-xs text-[#54657E]">
              Test custom salary structures against progressive monthly tax brackets and statutory deduction rates.
            </p>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Base Monthly Salary (KES)
                </label>
                <Input
                  type="number"
                  value={simSalary}
                  onChange={(e) => setSimSalary(e.target.value)}
                  className="w-full font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Monthly Cash Allowances (Housing & Transport)
                </label>
                <Input
                  type="number"
                  value={simAllowances}
                  onChange={(e) => setSimAllowances(e.target.value)}
                  className="w-full font-mono tabular-nums"
                />
              </div>
            </div>

            {/* Statutory Formula Rules Overview */}
            <div className="rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] p-3 text-xs space-y-1.5 text-[#54657E]">
              <div className="font-semibold text-[#1B2436]">Current Statutory Tax Rules:</div>
              <div>• First KES 24,000 @ 10%</div>
              <div>• Next KES 8,333 (24,001 to 32,333) @ 25%</div>
              <div>• Next KES 467,667 (32,334 to 500,000) @ 30%</div>
              <div>• Next KES 300,000 (500,001 to 800,000) @ 32.5%</div>
              <div>• Above KES 800,000 @ 35%</div>
              <div>• Monthly Personal Relief: KES 2,400</div>
              <div>• SHIF / NHIF: 2.75% of Gross Remuneration</div>
              <div>• Affordable Housing Levy: 1.5% of Gross Remuneration</div>
            </div>
          </div>

          {/* Computed Calculation Results */}
          <div className="rounded-xl border border-[#D8E2EC] bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Tax Computation & Net Pay Breakdown
            </h3>

            <div className="space-y-2.5 text-xs font-mono">
              <div className="flex justify-between py-1.5 border-b border-[#D8E2EC]">
                <span className="text-[#54657E]">Gross Remuneration:</span>
                <span className="font-bold text-[#0F172A]">{formatKES(simGross)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#D8E2EC]">
                <span className="text-[#54657E]">Less NSSF Deduction (Max 2,160):</span>
                <span className="text-[#0F172A]">{formatKES(simNssf)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#D8E2EC] font-semibold">
                <span className="text-[#1B2436]">Taxable Pay for PAYE:</span>
                <span className="text-[#1B2436]">{formatKES(simTaxable)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#D8E2EC] text-[#E03616]">
                <span>Net PAYE (After KES 2,400 Relief):</span>
                <span className="font-bold">{formatKES(simPaye)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#D8E2EC]">
                <span className="text-[#54657E]">SHIF / NHIF (2.75%):</span>
                <span className="text-[#0F172A]">{formatKES(simNhif)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#D8E2EC]">
                <span className="text-[#54657E]">Affordable Housing Levy (1.5%):</span>
                <span className="text-[#0F172A]">{formatKES(simHousing)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D8E2EC] text-rose-700 font-bold bg-rose-50 px-2 rounded">
                <span>Total Deductions:</span>
                <span>{formatKES(simTotalDeductions)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 flex items-center justify-between">
              <div>
                <span className="text-xs uppercase font-bold text-emerald-800 tracking-wider block">
                  Calculated Net Pay
                </span>
                <span className="text-[10px] text-emerald-900 mt-0.5 block">
                  Effective Tax Rate: {((simTotalDeductions / (simGross || 1)) * 100).toFixed(1)}%
                </span>
              </div>
              <div className="font-mono text-2xl font-extrabold text-emerald-950 tabular-nums">
                {formatKES(simNet)}
              </div>
            </div>
          </div>
        </div>
      </TabPanel>

      {/* TAB 4: ATTENDANCE & LEAVE APPROVALS */}
      <TabPanel id="attendance" activeTab={activeTab}>
        <div className="space-y-6">
          {/* Section 1: Leave Requests */}
          <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
            <div className="p-3.5 bg-[#E8EEF5] border-b border-[#D8E2EC] flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#1B2436] uppercase tracking-wider">
                Staff Leave Applications & Approval Workflow
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsLeaveModalOpen(true)}
                className="text-xs h-7 px-2.5 flex items-center gap-1 bg-white"
              >
                <PlusIcon size={12} /> Apply for Leave
              </Button>
            </div>

            <Table
              columns={leaveRequestColumns}
              data={leaveRequests}
              keyAccessor={(l) => l.id}
              isLoading={false}
              emptyMessage="No leave requests found"
              showBorders={true}
              stickyHeader={true}
            />
          </div>

          {/* Section 2: Attendance Records */}
          <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
            <div className="p-3.5 bg-[#E8EEF5] border-b border-[#D8E2EC]">
              <h3 className="text-xs font-bold text-[#1B2436] uppercase tracking-wider">
                Daily Biometric Clocking & Attendance Activity
              </h3>
            </div>

            <Table
              columns={attendanceColumns}
              data={attendance}
              keyAccessor={(a) => a.id}
              isLoading={false}
              emptyMessage="No attendance records found"
              showBorders={true}
              stickyHeader={true}
            />
          </div>
        </div>
      </TabPanel>

      {/* MODAL 1: NEW PAYROLL RUN */}
      <NewPayrollRunModal
        isOpen={isNewRunModalOpen}
        onClose={() => setIsNewRunModalOpen(false)}
        employees={employees}
        userFullName={userFullName}
        onCreatePayrollRun={onCreatePayrollRun}
      />

      {/* MODAL 2: PAYSLIP DETAIL */}
      <PayslipDetailModal
        isOpen={!!selectedPayslip}
        onClose={() => setSelectedPayslip(null)}
        payslip={selectedPayslip}
        periodLabel={selectedPeriodLabel}
      />

      {/* MODAL 3: CREATE EMPLOYEE */}
      <CreateEmployeeModal
        isOpen={isCreateEmployeeOpen}
        onClose={() => setIsCreateEmployeeOpen(false)}
        departments={departments}
        onAddEmployee={onAddEmployee}
      />

      {/* MODAL 4: LEAVE REQUEST */}
      <LeaveRequestModal
        isOpen={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        employees={employees}
        onSubmitLeave={onSubmitLeave}
      />
    </div>
  );
}
