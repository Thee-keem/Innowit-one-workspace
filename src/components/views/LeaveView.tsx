import React, { useState, useCallback, useEffect, FormEvent } from 'react';
import {
  Plus,
  Eye,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  XCircle,
  Calendar,
  Filter,
  ChevronDown,
  ChevronUp,
  User,
  Edit2,
  Trash2,
  FileText,
  Users,
  Clock,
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
import { apiClient, ApiError } from '@/services/api/apiClient';
import { UserRole } from '@/types';
import { hasPermission } from '@/modules/auth/rbac';

type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
type LeaveAdjustmentType = 'ACCRUAL' | 'USAGE' | 'CARRY_FORWARD' | 'ADJUSTMENT' | 'EXPIRY' | 'REVERSAL';

const REQUEST_STATUS_LABELS: Record<LeaveRequestStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

const REQUEST_BADGE_VARIANT: Record<LeaveRequestStatus, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'outline'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
};

const ADJUSTMENT_TYPE_LABELS: Record<LeaveAdjustmentType, string> = {
  ACCRUAL: 'Accrual',
  USAGE: 'Usage',
  CARRY_FORWARD: 'Carry Forward',
  ADJUSTMENT: 'Adjustment',
  EXPIRY: 'Expiry',
  REVERSAL: 'Reversal',
};

interface LeaveType {
  id: string;
  code: string;
  name: string;
  annualEntitlementDays: string | number;
  isPaid: boolean;
  requiresApproval: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface LeaveBalance {
  id: string;
  employeeId: string;
  employeeName?: string;
  leaveTypeId: string;
  leaveTypeCode?: string;
  leaveTypeName?: string;
  year: number;
  entitledDays: string | number;
  carriedForwardDays: string | number;
  adjustmentDays: string | number;
  usedDays: string | number;
  pendingDays: string | number;
  availableDays?: string | number;
  createdAt: string;
  updatedAt: string;
}

interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName?: string;
  leaveTypeId: string;
  leaveTypeCode?: string;
  leaveTypeName?: string;
  requestNumber: string;
  startDate: string;
  endDate: string;
  daysRequested: string | number;
  reason: string | null;
  status: LeaveRequestStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNotes: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface LeaveAdjustment {
  id: string;
  employeeId: string;
  employeeName?: string;
  leaveTypeId: string;
  leaveTypeCode?: string;
  leaveTypeName?: string;
  type: LeaveAdjustmentType;
  days: string | number;
  reason: string | null;
  referenceType: string | null;
  referenceId: string | null;
  createdBy: string | null;
  createdAt: string;
}

export function LeaveView({ userRole }: { userRole: UserRole }) {
  const canManage = hasPermission(userRole, 'HR_PAYROLL', 'APPROVE');
  const canCreate = hasPermission(userRole, 'HR_PAYROLL', 'CREATE');
  const canView = hasPermission(userRole, 'HR_PAYROLL', 'VIEW');

  const [activeTab, setActiveTab] = useState<
    'myRequests' | 'teamRequests' | 'leaveTypes' | 'balances' | 'adjustments'
  >('myRequests');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // My Requests tab
  const [myRequests, setMyRequests] = useState<LeaveRequest[]>([]);
  const [myRequestsPagination, setMyRequestsPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [myRequestForm, setMyRequestForm] = useState({
    leaveTypeId: '',
    startDate: '',
    endDate: '',
    reason: '',
  });
  const [newRequestModalOpen, setNewRequestModalOpen] = useState(false);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);

  // Team Requests tab
  const [teamRequests, setTeamRequests] = useState<LeaveRequest[]>([]);
  const [teamRequestsPagination, setTeamRequestsPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [teamFilters, setTeamFilters] = useState({
    employeeId: '',
    status: '',
    leaveTypeId: '',
    startDate: '',
    endDate: '',
  });
  const [employees, setEmployees] = useState<{ id: string; fullName: string; employeeCode: string }[]>([]);

  // Leave Types tab
  const [leaveTypesList, setLeaveTypesList] = useState<LeaveType[]>([]);
  const [leaveTypesPagination, setLeaveTypesPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [leaveTypeForm, setLeaveTypeForm] = useState({
    code: '',
    name: '',
    annualEntitlementDays: '',
    isPaid: true,
    requiresApproval: true,
    isActive: true,
  });
  const [editingLeaveType, setEditingLeaveType] = useState<LeaveType | null>(null);
  const [leaveTypeModalOpen, setLeaveTypeModalOpen] = useState(false);

  // Balances tab
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [balancesPagination, setBalancesPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [balanceFilters, setBalanceFilters] = useState({
    employeeId: '',
    leaveTypeId: '',
    year: new Date().getFullYear().toString(),
  });

  // Adjustments tab
  const [adjustments, setAdjustments] = useState<LeaveAdjustment[]>([]);
  const [adjustmentsPagination, setAdjustmentsPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [adjustmentForm, setAdjustmentForm] = useState({
    leaveBalanceId: '',
    type: 'ACCRUAL' as LeaveAdjustmentType,
    days: '',
    reason: '',
    referenceType: '',
    referenceId: '',
  });
  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false);
  const [leaveBalancesForAdjustment, setLeaveBalancesForAdjustment] = useState<LeaveBalance[]>([]);

  // Load leave types for dropdowns
  useEffect(() => {
    loadLeaveTypesForDropdown();
  }, []);

  // Load employees for filters
  useEffect(() => {
    if (canManage) loadEmployees();
  }, [canManage]);

  const loadLeaveTypesForDropdown = async () => {
    try {
      const res = await apiClient.getLeaveTypes({ isActive: true, limit: 100 });
      setLeaveTypes(res.data);
    } catch (err) {
      console.error('Failed to load leave types:', err);
    }
  };

  const loadEmployees = async () => {
    try {
      const res = await apiClient.getEmployees({ limit: 100 });
      setEmployees(res.data);
    } catch (err) {
      console.error('Failed to load employees:', err);
    }
  };

  // My Requests
  const loadMyRequests = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await apiClient.getLeaveRequests({
        page,
        limit: myRequestsPagination.limit,
      });
      setMyRequests(res.data);
      setMyRequestsPagination(res.pagination);
    } catch (err) {
      console.error('Failed to load my requests:', err);
    } finally {
      setLoading(false);
    }
  }, [myRequestsPagination.limit]);

  useEffect(() => {
    loadMyRequests(1);
  }, []);

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await apiClient.createLeaveRequest({
        leaveTypeId: myRequestForm.leaveTypeId,
        startDate: myRequestForm.startDate,
        endDate: myRequestForm.endDate,
        reason: myRequestForm.reason || undefined,
      });
      setNewRequestModalOpen(false);
      setMyRequestForm({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });
      loadMyRequests(1);
    } catch (err: any) {
      setError(err.message || 'Failed to submit request');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelMyRequest = async (requestId: string) => {
    if (!window.confirm('Cancel this leave request?')) return;
    try {
      setLoading(true);
      await apiClient.cancelLeaveRequest(requestId);
      loadMyRequests(myRequestsPagination.page);
    } catch (err: any) {
      setError(err.message || 'Failed to cancel request');
    } finally {
      setLoading(false);
    }
  };

  // Team Requests
  const loadTeamRequests = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await apiClient.getLeaveRequests({
        ...teamFilters,
        employeeId: teamFilters.employeeId || undefined,
        status: (teamFilters.status || undefined) as LeaveRequestStatus | undefined,
        leaveTypeId: teamFilters.leaveTypeId || undefined,
        startDate: teamFilters.startDate || undefined,
        endDate: teamFilters.endDate || undefined,
        page,
        limit: teamRequestsPagination.limit,
      });
      setTeamRequests(res.data);
      setTeamRequestsPagination(res.pagination);
    } catch (err) {
      console.error('Failed to load team requests:', err);
    } finally {
      setLoading(false);
    }
  }, [teamFilters, teamRequestsPagination.limit]);

  useEffect(() => {
    if (canManage) loadTeamRequests(1);
  }, [teamFilters, canManage]);

  const handleApproveRequest = async (requestId: string) => {
    if (!window.confirm('Approve this leave request?')) return;
    try {
      setLoading(true);
      await apiClient.approveLeaveRequest(requestId);
      loadTeamRequests(teamRequestsPagination.page);
    } catch (err: any) {
      setError(err.message || 'Failed to approve request');
    } finally {
      setLoading(false);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    const notes = window.prompt('Rejection reason (optional):');
    if (notes === null) return;
    try {
      setLoading(true);
      await apiClient.rejectLeaveRequest(requestId, notes || undefined);
      loadTeamRequests(teamRequestsPagination.page);
    } catch (err: any) {
      setError(err.message || 'Failed to reject request');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelTeamRequest = async (requestId: string) => {
    if (!window.confirm('Cancel this leave request?')) return;
    try {
      setLoading(true);
      await apiClient.cancelLeaveRequest(requestId);
      loadTeamRequests(teamRequestsPagination.page);
    } catch (err: any) {
      setError(err.message || 'Failed to cancel request');
    } finally {
      setLoading(false);
    }
  };

  // Leave Types
  const loadLeaveTypesList = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await apiClient.getLeaveTypes({
        page,
        limit: leaveTypesPagination.limit,
      });
      setLeaveTypesList(res.data);
      setLeaveTypesPagination(res.pagination);
    } catch (err) {
      console.error('Failed to load leave types:', err);
    } finally {
      setLoading(false);
    }
  }, [leaveTypesPagination.limit]);

  useEffect(() => {
    if (canManage) loadLeaveTypesList(1);
  }, [canManage]);

  const openLeaveTypeModal = (type?: LeaveType) => {
    if (type) {
      setEditingLeaveType(type);
      setLeaveTypeForm({
        code: type.code,
        name: type.name,
        annualEntitlementDays: type.annualEntitlementDays.toString(),
        isPaid: type.isPaid,
        requiresApproval: type.requiresApproval,
        isActive: type.isActive,
      });
    } else {
      setEditingLeaveType(null);
      setLeaveTypeForm({
        code: '',
        name: '',
        annualEntitlementDays: '',
        isPaid: true,
        requiresApproval: true,
        isActive: true,
      });
    }
    setLeaveTypeModalOpen(true);
  };

  const handleLeaveTypeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      const entitlementDays = leaveTypeForm.annualEntitlementDays ? parseFloat(leaveTypeForm.annualEntitlementDays) : 0;
      if (editingLeaveType) {
        await apiClient.updateLeaveType(editingLeaveType.id, {
          name: leaveTypeForm.name,
          annualEntitlementDays: entitlementDays,
          isPaid: leaveTypeForm.isPaid,
          requiresApproval: leaveTypeForm.requiresApproval,
          isActive: leaveTypeForm.isActive,
        });
      } else {
        await apiClient.createLeaveType({
          code: leaveTypeForm.code,
          name: leaveTypeForm.name,
          annualEntitlementDays: entitlementDays,
          isPaid: leaveTypeForm.isPaid,
          requiresApproval: leaveTypeForm.requiresApproval,
          isActive: leaveTypeForm.isActive,
        });
      }
      setLeaveTypeModalOpen(false);
      loadLeaveTypesList(1);
      loadLeaveTypesForDropdown();
    } catch (err: any) {
      setError(err.message || 'Failed to save leave type');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteLeaveType = async (id: string) => {
    if (!window.confirm('Delete this leave type? This cannot be undone.')) return;
    try {
      setLoading(true);
      await apiClient.deleteLeaveType(id);
      loadLeaveTypesList(1);
      loadLeaveTypesForDropdown();
    } catch (err: any) {
      setError(err.message || 'Failed to delete leave type');
    } finally {
      setLoading(false);
    }
  };

  // Balances
  const loadBalances = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await apiClient.getLeaveBalances({
        ...balanceFilters,
        employeeId: balanceFilters.employeeId || undefined,
        leaveTypeId: balanceFilters.leaveTypeId || undefined,
        year: balanceFilters.year ? parseInt(balanceFilters.year) : undefined,
        page,
        limit: balancesPagination.limit,
      });
      setBalances(res.data);
      setBalancesPagination(res.pagination);
    } catch (err) {
      console.error('Failed to load balances:', err);
    } finally {
      setLoading(false);
    }
  }, [balanceFilters, balancesPagination.limit]);

  useEffect(() => {
    loadBalances(1);
  }, []);

  // Adjustments
  const loadAdjustments = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await apiClient.getLeaveAdjustments({
        page,
        limit: adjustmentsPagination.limit,
      });
      setAdjustments(res.data);
      setAdjustmentsPagination(res.pagination);
    } catch (err) {
      console.error('Failed to load adjustments:', err);
    } finally {
      setLoading(false);
    }
  }, [adjustmentsPagination.limit]);

  const loadLeaveBalancesForAdjustment = async () => {
    try {
      const res = await apiClient.getLeaveBalances({ limit: 200 });
      setLeaveBalancesForAdjustment(res.data);
    } catch (err) {
      console.error('Failed to load leave balances for adjustment:', err);
    }
  };

  useEffect(() => {
    if (canManage) {
      loadAdjustments(1);
      loadLeaveBalancesForAdjustment();
    }
  }, [canManage]);

  const openAdjustmentModal = () => {
    setAdjustmentForm({
      leaveBalanceId: '',
      type: 'ACCRUAL',
      days: '',
      reason: '',
      referenceType: '',
      referenceId: '',
    });
    setAdjustmentModalOpen(true);
  };

  const handleAdjustmentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      const selectedBalance = leaveBalancesForAdjustment.find(b => b.id === adjustmentForm.leaveBalanceId);
      await apiClient.createLeaveAdjustment({
        leaveBalanceId: adjustmentForm.leaveBalanceId,
        employeeId: selectedBalance?.employeeId || '',
        leaveTypeId: selectedBalance?.leaveTypeId || '',
        type: adjustmentForm.type,
        days: parseFloat(adjustmentForm.days),
        reason: adjustmentForm.reason || undefined,
        referenceType: adjustmentForm.referenceType || undefined,
        referenceId: adjustmentForm.referenceId || undefined,
      });
      setAdjustmentModalOpen(false);
      loadAdjustments(1);
    } catch (err: any) {
      setError(err.message || 'Failed to create adjustment');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (iso: string) => new Date(iso).toLocaleDateString();

  const formatDays = (val: string | number) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    return num.toFixed(2);
  };

  // ============================================================
  // Table Columns
  // ============================================================

  const myRequestsColumns: Column<LeaveRequest>[] = [
    {
      key: 'requestNumber',
      header: 'Request #',
      width: '110px',
      accessor: (r) => r.requestNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'leaveType',
      header: 'Type',
      width: '120px',
      accessor: (r) => (
        <span className="text-sm text-[#334155]">{r.leaveTypeCode || r.leaveTypeName || r.leaveTypeId}</span>
      ),
    },
    {
      key: 'period',
      header: 'Period',
      width: '140px',
      accessor: (r) => (
        <span className="text-sm text-[#334155]">{formatDate(r.startDate)} – {formatDate(r.endDate)}</span>
      ),
    },
    {
      key: 'days',
      header: 'Days',
      width: '80px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{formatDays(r.daysRequested)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      align: 'center',
      accessor: (r) => (
        <Badge variant={REQUEST_BADGE_VARIANT[r.status]} className="text-[10px]">
          {REQUEST_STATUS_LABELS[r.status]}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      width: '100px',
      align: 'center',
      accessor: (r) => (
        <div className="flex items-center justify-center gap-1">
          {r.status === 'PENDING' && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => handleCancelMyRequest(r.id)}
            >
              <XCircle className="w-4 h-4 mr-1" /> Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  const teamRequestsColumns: Column<LeaveRequest>[] = [
    {
      key: 'requestNumber',
      header: 'Request #',
      width: '110px',
      accessor: (r) => r.requestNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'employee',
      header: 'Employee',
      width: '150px',
      accessor: (r) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{r.employeeName}</div>
          <div className="text-[10px] text-[#64748B] font-mono">{r.employeeId}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'leaveType',
      header: 'Type',
      width: '120px',
      accessor: (r) => (
        <span className="text-sm text-[#334155]">{r.leaveTypeCode || r.leaveTypeName || r.leaveTypeId}</span>
      ),
    },
    {
      key: 'period',
      header: 'Period',
      width: '140px',
      accessor: (r) => (
        <span className="text-sm text-[#334155]">{formatDate(r.startDate)} – {formatDate(r.endDate)}</span>
      ),
    },
    {
      key: 'days',
      header: 'Days',
      width: '80px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{formatDays(r.daysRequested)}</span>
      ),
    },
    {
      key: 'tstatus',
      header: 'Status',
      width: '100px',
      align: 'center',
      accessor: (r) => (
        <Badge variant={REQUEST_BADGE_VARIANT[r.status]} className="text-[10px]">
          {REQUEST_STATUS_LABELS[r.status]}
        </Badge>
      ),
    },
    {
      key: 'tactions',
      header: 'Actions',
      width: '140px',
      align: 'center',
      accessor: (r) => (
        <div className="flex items-center justify-center gap-1">
          {r.status === 'PENDING' && canManage && (
            <Button variant="primary" size="sm" onClick={() => handleApproveRequest(r.id)}>
              <CheckCircle2 className="w-4 h-4 mr-1" /> Approve
            </Button>
          )}
          {r.status === 'PENDING' && canManage && (
            <Button variant="destructive" size="sm" onClick={() => handleRejectRequest(r.id)}>
              <XCircle className="w-4 h-4 mr-1" /> Reject
            </Button>
          )}
          {(r.status === 'PENDING' || r.status === 'APPROVED') && canManage && (
            <Button variant="destructive" size="sm" onClick={() => handleCancelTeamRequest(r.id)}>
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  const leaveTypeColumns: Column<LeaveType>[] = [
    {
      key: 'code',
      header: 'Code',
      width: '100px',
      accessor: (t) => t.code,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'name',
      header: 'Name',
      width: '160px',
      accessor: (t) => t.name,
    },
    {
      key: 'entitlement',
      header: 'Annual Entitlement',
      width: '120px',
      align: 'right',
      accessor: (t) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{t.annualEntitlementDays} days</span>
      ),
    },
    {
      key: 'isPaid',
      header: 'Paid',
      width: '80px',
      align: 'center',
      accessor: (t) => (
        <Badge variant={t.isPaid ? 'success' : 'neutral'} className="text-[10px]">
          {t.isPaid ? 'Yes' : 'No'}
        </Badge>
      ),
    },
    {
      key: 'requiresApproval',
      header: 'Requires Approval',
      width: '100px',
      align: 'center',
      accessor: (t) => (
        <Badge variant={t.requiresApproval ? 'warning' : 'neutral'} className="text-[10px]">
          {t.requiresApproval ? 'Yes' : 'No'}
        </Badge>
      ),
    },
    {
      key: 'isActive',
      header: 'Active',
      width: '80px',
      align: 'center',
      accessor: (t) => (
        <Badge variant={t.isActive ? 'success' : 'danger'} className="text-[10px]">
          {t.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'ltActions',
      header: 'Actions',
      width: '120px',
      align: 'center',
      accessor: (t) => (
        <div className="flex items-center justify-center gap-1">
          <Button variant="outline" size="sm" onClick={() => openLeaveTypeModal(t)}>
            <Edit2 className="w-4 h-4 mr-1" /> Edit
          </Button>
          <Button variant="destructive" size="sm" onClick={() => handleDeleteLeaveType(t.id)}>
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  const balanceColumns: Column<LeaveBalance>[] = [
    {
      key: 'employee',
      header: 'Employee',
      width: '150px',
      accessor: (b) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{b.employeeName}</div>
          <div className="text-[10px] text-[#64748B] font-mono">{b.employeeId}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'leaveType',
      header: 'Leave Type',
      width: '140px',
      accessor: (b) => (
        <span className="text-sm text-[#334155]">{b.leaveTypeName || b.leaveTypeCode || b.leaveTypeId}</span>
      ),
    },
    {
      key: 'year',
      header: 'Year',
      width: '80px',
      align: 'center',
      accessor: (b) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{b.year}</span>
      ),
    },
    {
      key: 'entitled',
      header: 'Entitled',
      width: '90px',
      align: 'right',
      accessor: (b) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{formatDays(b.entitledDays)}</span>
      ),
    },
    {
      key: 'used',
      header: 'Used',
      width: '80px',
      align: 'right',
      accessor: (b) => (
        <span className="font-mono tabular-nums text-[#54657E]">{formatDays(b.usedDays)}</span>
      ),
    },
    {
      key: 'available',
      header: 'Available',
      width: '90px',
      align: 'right',
      accessor: (b) => (
        <span className="font-mono tabular-nums font-bold text-[#047857]">
          {formatDays(Number(b.availableDays ?? (Number(b.entitledDays ?? 0) - Number(b.usedDays ?? 0))))}
        </span>
      ),
    },
  ];

  const adjustmentColumns: Column<LeaveAdjustment>[] = [
    {
      key: 'employee',
      header: 'Employee',
      width: '150px',
      accessor: (a) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{a.employeeName}</div>
          <div className="text-[10px] text-[#64748B] font-mono">{a.employeeId}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'leaveType',
      header: 'Leave Type',
      width: '140px',
      accessor: (a) => (
        <span className="text-sm text-[#334155]">{a.leaveTypeName || a.leaveTypeCode || a.leaveTypeId}</span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      width: '100px',
      accessor: (a) => (
        <span className="text-sm text-[#334155]">{ADJUSTMENT_TYPE_LABELS[a.type]}</span>
      ),
    },
    {
      key: 'days',
      header: 'Days',
      width: '80px',
      align: 'right',
      accessor: (a) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{formatDays(a.days)}</span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      width: '150px',
      accessor: (a) => (
        <span className="text-sm text-[#334155]">{a.reason || '—'}</span>
      ),
    },
    {
      key: 'created',
      header: 'Created',
      width: '110px',
      accessor: (a) => (
        <span className="font-mono text-[11px] text-[#54657E]">{new Date(a.createdAt).toLocaleDateString()}</span>
      ),
    },
  ];

  if (!canView) {
    return (
      <Alert variant="danger" title="Insufficient permissions" description="Required: HR_PAYROLL:VIEW to access Leave Management." />
    );
  }

  return (
    <div className="space-y-6">
      {/* Loading State */}
      {loading && (
        <div className="rounded-xl border border-[#D8E2EC] bg-white p-6 shadow-xs">
          <div className="h-8 w-3/4 animate-pulse rounded-full bg-[#E8EEF5]" />
          <div className="h-6 w-1/2 mt-2 animate-pulse rounded-full bg-[#E8EEF5]" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-xl border border-[#D8E2EC] bg-white p-4 shadow-xs">
                <div className="h-4 w-2/3 mb-2 animate-pulse rounded-full bg-[#E8EEF5]" />
                <div className="h-6 w-full animate-pulse rounded-full bg-[#E8EEF5]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <Alert
          variant="danger"
          title="Failed to load leave data"
          description={error}
          dismissible
          onDismiss={() => {
            error;
          }}
          action={
            <Button variant="outline" size="sm" onClick={() => setError(null)}>
              Dismiss
            </Button>
          }
        />
      )}

      {/* Header */}
      {!loading && !error && (
        <>
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <Users className="text-[#E03616]" size={22} />
              Leave Management
            </h1>
          </div>

          {/* Tabs Navigation */}
          <Tabs
            tabs={[
              { id: 'myRequests', label: 'My Requests', icon: <Clock size={14} /> },
              { id: 'teamRequests', label: 'Team Requests', icon: <Users size={14} />, disabled: !canManage },
              { id: 'leaveTypes', label: 'Leave Types', icon: <FileText size={14} />, disabled: !canManage },
              { id: 'balances', label: 'Balances', icon: <Clock size={14} /> },
              { id: 'adjustments', label: 'Adjustments', icon: <Edit2 size={14} />, disabled: !canManage },
            ]}
            activeTab={activeTab}
            onChange={(tabId: string) => setActiveTab(tabId as 'myRequests' | 'teamRequests' | 'leaveTypes' | 'balances' | 'adjustments')}
            variant="underline"
            fullWidth
          />

          {/* My Requests Tab */}
          <TabPanel id="myRequests" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-medium text-[#0F172A]">My Leave Requests</h2>
                {leaveTypes.length > 0 && (
                  <Button onClick={() => setNewRequestModalOpen(true)}>
                    <Plus className="w-4 h-4 mr-1" /> New Request
                  </Button>
                )}
              </div>

              {myRequests.length === 0 ? (
                <EmptyState
                  icon={<Clock className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No leave requests yet"
                  description="Click 'New Request' to submit one."
                  action={{
                    label: 'New Request',
                    onClick: () => setNewRequestModalOpen(true),
                  }}
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={myRequestsColumns}
                    data={myRequests}
                    keyAccessor={(r) => r.id}
                    isLoading={false}
                    emptyMessage="No leave requests found"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              )}
            </div>
          </TabPanel>

          {/* Team Requests Tab */}
          <TabPanel id="teamRequests" activeTab={activeTab}>
            <div className="space-y-4">
              {canManage && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="relative w-64">
                      <Filter
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                      />
                      <Select
                        value={teamFilters.status}
                        onChange={(e) => setTeamFilters({ ...teamFilters, status: e.target.value as LeaveRequestStatus })}
                        options={[
                          { value: '', label: 'All Statuses' },
                          { value: 'PENDING', label: 'Pending' },
                          { value: 'APPROVED', label: 'Approved' },
                          { value: 'REJECTED', label: 'Rejected' },
                          { value: 'CANCELLED', label: 'Cancelled' },
                        ]}
                        className="w-48"
                      />
                    </div>
                    <div className="relative w-64">
                      <Select
                        value={teamFilters.employeeId}
                        onChange={(e) => setTeamFilters({ ...teamFilters, employeeId: e.target.value })}
                        options={[
                          { value: '', label: 'All Employees' },
                          ...employees.map((e) => ({ value: e.id, label: `${e.fullName} (${e.employeeCode})` })),
                        ]}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                <Table
                  columns={teamRequestsColumns}
                  data={teamRequests}
                  keyAccessor={(r) => r.id}
                  isLoading={false}
                  emptyMessage="No team requests found"
                  showBorders={true}
                  stickyHeader={true}
                />
              </div>
            </div>
          </TabPanel>

          {/* Leave Types Tab */}
          <TabPanel id="leaveTypes" activeTab={activeTab}>
            <div className="space-y-4">
              {canManage && (
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-medium text-[#0F172A]">Leave Types</h2>
                  <Button onClick={() => openLeaveTypeModal()}>
                    <Plus className="w-4 h-4 mr-1" /> Add Leave Type
                  </Button>
                </div>
              )}

              <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                <Table
                  columns={leaveTypeColumns}
                  data={leaveTypesList}
                  keyAccessor={(t) => t.id}
                  isLoading={false}
                  emptyMessage="No leave types found"
                  showBorders={true}
                  stickyHeader={true}
                />
              </div>
            </div>
          </TabPanel>

          {/* Balances Tab */}
          <TabPanel id="balances" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-64">
                  <Filter
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                  />
                  <Select
                    value={balanceFilters.employeeId}
                    onChange={(e) => setBalanceFilters({ ...balanceFilters, employeeId: e.target.value })}
                    options={[
                      { value: '', label: 'All Employees' },
                      ...employees.map((e) => ({ value: e.id, label: `${e.fullName} (${e.employeeCode})` })),
                    ]}
                    className="w-full"
                  />
                </div>
                <div className="relative w-64">
                  <Select
                    value={balanceFilters.leaveTypeId}
                    onChange={(e) => setBalanceFilters({ ...balanceFilters, leaveTypeId: e.target.value })}
                    options={[
                      { value: '', label: 'All Leave Types' },
                      ...leaveTypes.map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` })),
                    ]}
                    className="w-full"
                  />
                </div>
                <Input
                  type="number"
                  placeholder="Year"
                  value={balanceFilters.year}
                  onChange={(e) => setBalanceFilters({ ...balanceFilters, year: e.target.value })}
                  className="w-40 font-mono"
                />
              </div>

              <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                <Table
                  columns={balanceColumns}
                  data={balances}
                  keyAccessor={(b) => b.id}
                  isLoading={false}
                  emptyMessage="No leave balances found"
                  showBorders={true}
                  stickyHeader={true}
                />
              </div>
            </div>
          </TabPanel>

          {/* Adjustments Tab */}
          <TabPanel id="adjustments" activeTab={activeTab}>
            <div className="space-y-4">
              {canManage && (
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-medium text-[#0F172A]">Leave Adjustments</h2>
                  <Button onClick={openAdjustmentModal}>
                    <Plus className="w-4 h-4 mr-1" /> Add Adjustment
                  </Button>
                </div>
              )}

              <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                <Table
                  columns={adjustmentColumns}
                  data={adjustments}
                  keyAccessor={(a) => a.id}
                  isLoading={false}
                  emptyMessage="No adjustments found"
                  showBorders={true}
                  stickyHeader={true}
                />
              </div>
            </div>
          </TabPanel>
        </>
      )}
      {/* New Request Modal */}
    <Modal
      isOpen={newRequestModalOpen}
      onClose={() => setNewRequestModalOpen(false)}
      title="New Leave Request"
      description="Submit a leave request for approval."
      maxWidth="md"
    >
      <form onSubmit={handleSubmitRequest} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Leave Type <span className="text-[#E03616]">*</span>
            </label>
            <Select
              required
              value={myRequestForm.leaveTypeId}
              onChange={(e) => setMyRequestForm({ ...myRequestForm, leaveTypeId: e.target.value })}
              options={[
                { value: '', label: 'Select leave type' },
                ...leaveTypes.map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` })),
              ]}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Start Date <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="date"
              value={myRequestForm.startDate}
              onChange={(e) => setMyRequestForm({ ...myRequestForm, startDate: e.target.value })}
              className="w-full font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              End Date <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="date"
              value={myRequestForm.endDate}
              onChange={(e) => setMyRequestForm({ ...myRequestForm, endDate: e.target.value })}
              className="w-full font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
            Reason
          </label>
          <textarea
            rows={3}
            placeholder="Reason for leave request..."
            value={myRequestForm.reason}
            onChange={(e) => setMyRequestForm({ ...myRequestForm, reason: e.target.value })}
            className="block w-full rounded-md border border-[#D8E2EC] bg-white text-[#0F172A] transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#E03616] focus:border-transparent py-2.5 text-[13px] border-[#D8E2EC] hover:border-[#C4D2E0]"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8E2EC]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setNewRequestModalOpen(false)}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Submit Request
          </Button>
        </div>
      </form>
    </Modal>

    {/* Leave Type Modal */}
    <Modal
      isOpen={leaveTypeModalOpen}
      onClose={() => setLeaveTypeModalOpen(false)}
      title={editingLeaveType ? 'Edit Leave Type' : 'Add Leave Type'}
      description={editingLeaveType ? 'Modify leave type configuration.' : 'Create a new leave type.'}
      maxWidth="md"
    >
      <form onSubmit={handleLeaveTypeSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Code <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="text"
              placeholder="e.g. ANNUAL"
              value={leaveTypeForm.code}
              onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, code: e.target.value.toUpperCase() })}
              className="w-full font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Name <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="text"
              placeholder="e.g. Annual Leave"
              value={leaveTypeForm.name}
              onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, name: e.target.value })}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Annual Entitlement (Days) <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="number"
              min="0"
              step="0.5"
              value={leaveTypeForm.annualEntitlementDays}
              onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, annualEntitlementDays: e.target.value })}
              className="w-full font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center gap-2">
            <input
              id="isPaid"
              type="checkbox"
              checked={leaveTypeForm.isPaid}
              onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, isPaid: e.target.checked })}
              className="rounded border-[#D8E2EC] text-[#E03616] focus:ring-[#E03616]"
            />
            <label htmlFor="isPaid" className="text-sm text-[#0F172A] ml-2">
              Is Paid
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="requiresApproval"
              type="checkbox"
              checked={leaveTypeForm.requiresApproval}
              onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, requiresApproval: e.target.checked })}
              className="rounded border-[#D8E2EC] text-[#E03616] focus:ring-[#E03616]"
            />
            <label htmlFor="requiresApproval" className="text-sm text-[#0F172A] ml-2">
              Requires Approval
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="isActive"
              type="checkbox"
              checked={leaveTypeForm.isActive}
              onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, isActive: e.target.checked })}
              className="rounded border-[#D8E2EC] text-[#E03616] focus:ring-[#E03616]"
            />
            <label htmlFor="isActive" className="text-sm text-[#0F172A] ml-2">
              Is Active
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8E2EC]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLeaveTypeModalOpen(false)}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            {editingLeaveType ? 'Update' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>

    {/* Adjustment Modal */}
    <Modal
      isOpen={adjustmentModalOpen}
      onClose={() => setAdjustmentModalOpen(false)}
      title="Create Leave Adjustment"
      description="Adjust leave balance for an employee."
      maxWidth="md"
    >
      <form onSubmit={handleAdjustmentSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Employee Balance <span className="text-[#E03616]">*</span>
            </label>
            <Select
              required
              value={adjustmentForm.leaveBalanceId}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, leaveBalanceId: e.target.value })}
              options={[
                { value: '', label: 'Select balance' },
                ...leaveBalancesForAdjustment.map((b) => ({
                  value: b.id,
                  label: `${b.employeeName} - ${b.leaveTypeName || b.leaveTypeCode}`,
                })),
              ]}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Adjustment Type <span className="text-[#E03616]">*</span>
            </label>
            <Select
              required
              value={adjustmentForm.type}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, type: e.target.value as LeaveAdjustmentType })}
              options={[
                { value: 'ACCRUAL', label: 'Accrual' },
                { value: 'USAGE', label: 'Usage' },
                { value: 'CARRY_FORWARD', label: 'Carry Forward' },
                { value: 'ADJUSTMENT', label: 'Adjustment' },
                { value: 'EXPIRY', label: 'Expiry' },
                { value: 'REVERSAL', label: 'Reversal' },
              ]}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Days <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="number"
              step="0.5"
              value={adjustmentForm.days}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, days: e.target.value })}
              className="w-full font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
            Reason
          </label>
          <textarea
            rows={3}
            placeholder="Reason for adjustment..."
            value={adjustmentForm.reason}
            onChange={(e) => setAdjustmentForm({ ...adjustmentForm, reason: e.target.value })}
            className="block w-full rounded-md border border-[#D8E2EC] bg-white text-[#0F172A] transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#E03616] focus:border-transparent py-2.5 text-[13px] border-[#D8E2EC] hover:border-[#C4D2E0]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Reference Type
            </label>
            <Input
              type="text"
              placeholder="e.g. Payroll Run"
              value={adjustmentForm.referenceType}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, referenceType: e.target.value })}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Reference ID
            </label>
            <Input
              type="text"
              placeholder="e.g. PR-2026-001"
              value={adjustmentForm.referenceId}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, referenceId: e.target.value })}
              className="w-full"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8E2EC]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAdjustmentModalOpen(false)}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Create Adjustment
          </Button>
        </div>
      </form>
    </Modal>
  </div>
  );
}
