import React, { useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Filter,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Clock,
  User,
  Building2,
  Briefcase,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
import { Table, Column } from '@/components/ui/Table';
import { TaskRecord, CustomerRecord, DealRecord, SalesRepRecord } from '@/types';
import { CreateTaskModal } from '@/components/crm/CreateTaskModal';

interface TasksManagerViewProps {
  tasks: TaskRecord[];
  customers: CustomerRecord[];
  deals: DealRecord[];
  salesReps: SalesRepRecord[];
  onCreateTask: (task: TaskRecord) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onSelectCustomer?: (customer: CustomerRecord) => void;
}

export function TasksManagerView({
  tasks,
  customers,
  deals,
  salesReps,
  onCreateTask,
  onToggleTaskStatus,
  onSelectCustomer,
}: TasksManagerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');
  const [sortField, setSortField] = useState<string>('title');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredTasks = tasks.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (t.customerName && t.customerName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      t.assignedToName.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesPriority = priorityFilter === 'ALL' || t.priority === priorityFilter;
    const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;

    return matchesSearch && matchesPriority && matchesStatus;
  });

  const pendingCount = tasks.filter((t) => t.status !== 'COMPLETED').length;
  const overdueCount = tasks.filter(
    (t) => t.status !== 'COMPLETED' && t.dueDate < todayStr
  ).length;
  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length;

  const kpiCards = [
    {
      label: 'Total Tasks',
      value: tasks.length,
      subtitle: `${completedCount} completed · ${pendingCount} active`,
      icon: <CheckSquare size={14} />,
      iconColor: '#1B2436',
    },
    {
      label: 'Pending Action',
      value: pendingCount,
      subtitle: 'Awaiting completion',
      icon: <AlertCircle size={14} />,
      iconColor: '#E03616',
    },
    {
      label: 'Overdue',
      value: overdueCount,
      subtitle: overdueCount > 0 ? 'Requires immediate action' : 'All tasks on track',
      icon: <AlertCircle size={14} />,
      iconColor: overdueCount > 0 ? '#E03616' : '#047857',
    },
  ];

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const columns: Column<TaskRecord>[] = [
    {
      key: 'checkbox',
      header: '',
      accessor: (task) => (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onToggleTaskStatus(task.id)}
          className={`transition-colors ${task.status === 'COMPLETED' ? 'text-emerald-600' : 'text-[#54657E] hover:text-[#0F172A] hover:bg-[#E8EEF5]'}`}
          aria-label={task.status === 'COMPLETED' ? 'Mark Pending' : 'Mark Completed'}
        >
          {task.status === 'COMPLETED' && <CheckCircle2 size={16} />}
        </Button>
      ),
      width: '50px',
    },
    {
      key: 'title',
      header: 'Task',
      accessor: (task) => (
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-bold ${task.status === 'COMPLETED' ? 'line-through text-[#64748B]' : 'text-[#0F172A]'}`}>
              {task.title}
            </span>
            <Badge
              variant={
                task.priority === 'URGENT' ? 'danger' :
                task.priority === 'HIGH' ? 'primary' :
                task.priority === 'MEDIUM' ? 'warning' : 'default'
              }
              className="text-[9px] py-0 font-bold"
            >
              {task.priority}
            </Badge>
            {task.dueDate < todayStr && task.status !== 'COMPLETED' && (
              <span className="text-[10px] font-bold text-[#E03616] bg-red-50 border border-red-200 px-1.5 py-0.2 rounded font-mono">
                OVERDUE
              </span>
            )}
          </div>
          {task.description && (
            <p className="text-xs text-[#54657E] line-clamp-2 leading-relaxed">
              {task.description}
            </p>
          )}
          <div className="flex items-center gap-3 text-[11px] text-[#64748B] pt-0.5 flex-wrap">
            {task.customerName && (
              <span
                onClick={() => {
                  const c = customers.find((cust) => cust.id === task.customerId);
                  if (c && onSelectCustomer) onSelectCustomer(c);
                }}
                className="flex items-center gap-1 font-semibold text-[#1B2436] hover:text-[#E03616] cursor-pointer"
              >
                <Building2 size={11} /> {task.customerName}
              </span>
            )}
            {task.dealTitle && (
              <span className="flex items-center gap-1 text-[#54657E]">
                <Briefcase size={11} /> {task.dealTitle}
              </span>
            )}
            <span className="flex items-center gap-1">
              <User size={11} /> {task.assignedToName}
            </span>
          </div>
        </div>
      ),
      minWidth: '350px',
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      accessor: 'dueDate',
      align: 'right',
      render: (value, task) => (
        <div className="text-right">
          <span className="text-[10px] text-[#64748B] block">Due Date</span>
          <span className={`font-mono text-xs font-semibold ${task.status !== 'COMPLETED' && task.dueDate < todayStr ? 'text-[#E03616] font-bold' : 'text-[#0F172A]'}`}>
            {String(value)}
          </span>
        </div>
      ),
      width: '130px',
    },
    {
      key: 'status',
      header: 'Status',
      accessor: 'status',
      width: '120px',
      align: 'center',
      render: (value) => {
        const strValue = String(value);
        const variants = {
          COMPLETED: 'success',
          IN_PROGRESS: 'primary',
          PENDING: 'warning',
        } as const;
        return (
          <Badge variant={variants[strValue as keyof typeof variants] || 'default'} className="text-[10px]">
            {strValue.replace('_', ' ')}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      accessor: () => null,
      align: 'center',
      render: (_, task) => (
        <Button
          variant={task.status === 'COMPLETED' ? 'outline' : 'primary'}
          size="sm"
          onClick={() => onToggleTaskStatus(task.id)}
          className="text-xs h-7 px-2"
        >
          {task.status === 'COMPLETED' ? 'Reopen' : 'Done'}
        </Button>
      ),
      width: '100px',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3 rounded-xl border border-[#D8E2EC] shadow-xs">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Input
            type="text"
            placeholder="Search tasks, customers, instructions, or assignees..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search size={14} />}
            className="w-full"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Priority Filter */}
          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Priorities' },
              { value: 'URGENT', label: 'Urgent Only' },
              { value: 'HIGH', label: 'High Priority' },
              { value: 'MEDIUM', label: 'Medium Priority' },
              { value: 'LOW', label: 'Low Priority' },
            ]}
            className="w-44"
          />

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap"
          >
            <Plus size={14} /> Add Task
          </Button>
        </div>
      </div>

      {/* KPI & Status Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#F8FAFC] p-3 rounded-xl border border-[#D8E2EC]">
        {/* Status Pills */}
        <div className="flex items-center gap-1.5">
          {(['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED'] as const).map((st) => (
            <Button
              key={st}
              variant={statusFilter === st ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setStatusFilter(st)}
              className="text-xs py-1 h-7"
            >
              {st.replace('_', ' ')}
            </Button>
          ))}
        </div>

        {/* Counter Summary */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-[#54657E]">
            Pending: <strong className="text-[#0F172A]">{pendingCount}</strong>
          </span>
          {overdueCount > 0 && (
            <span className="text-[#E03616] font-bold flex items-center gap-1 bg-red-100/70 px-2 py-0.5 rounded">
              <AlertCircle size={12} /> {overdueCount} Overdue
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <KPICardGrid cards={kpiCards} columns={3} gap={3} />

      {/* Tasks List */}
      <Table
        columns={columns}
        data={filteredTasks}
        keyAccessor={(task) => task.id}
        isLoading={false}
        emptyMessage="No action tasks found matching your filters."
        sortColumn={sortField}
        sortDirection={sortDirection}
        onSort={handleSort}
        showBorders={true}
        stickyHeader={true}
        maxHeight="600px"
        rowClassName={(task) => `transition-colors ${task.status === 'COMPLETED' ? 'bg-[#F8FAFC] opacity-75' : 'hover:bg-[#F8FAFC]'}`}
      />

      {/* Create Task Modal */}
      <CreateTaskModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateTask={onCreateTask}
        customers={customers}
        deals={deals}
        salesReps={salesReps}
      />
    </div>
  );
}