import React, { useState } from 'react';
import {
  Plus,
  Search,
  AlertCircle,
  CheckCircle2,
  User,
  Building2,
  Briefcase,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Surface } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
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
  const overdueCount = tasks.filter((t) => t.status !== 'COMPLETED' && t.dueDate < todayStr).length;

  return (
    <div className="space-y-5">
      <Surface>
        <div className="px-5 py-4 border-b border-[#EEF2F6] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8393A7]" />
            <input
              type="text"
              placeholder="Search tasks, customers, or assignees..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] pl-9 pr-3 text-[12.5px] text-[#0F172A] placeholder-[#8393A7] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] px-3 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:outline-none"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus size={14} />
              <span>Add Task</span>
            </Button>
          </div>
        </div>

        <div className="px-5 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SectionTabs
            variant="segmented"
            activeId={statusFilter}
            onChange={setStatusFilter}
            items={[
              { id: 'ALL', label: 'All' },
              { id: 'PENDING', label: 'Pending' },
              { id: 'IN_PROGRESS', label: 'In Progress' },
              { id: 'COMPLETED', label: 'Completed' },
            ]}
          />
          <div className="flex items-center gap-4 text-[12.5px] text-[#64748B]">
            <span className="tabular-nums">
              Pending: <strong className="text-[#0F172A]">{pendingCount}</strong>
            </span>
            {overdueCount > 0 && (
              <span className="text-[#C42B0F] font-semibold inline-flex items-center gap-1 tabular-nums">
                <AlertCircle size={13} /> {overdueCount} overdue
              </span>
            )}
          </div>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          {filteredTasks.length === 0 ? (
            <div className="py-16 text-center text-[13px] text-[#64748B]">
              No action tasks match your filters.
            </div>
          ) : (
            filteredTasks.map((task) => {
              const isCompleted = task.status === 'COMPLETED';
              const isOverdue = !isCompleted && task.dueDate < todayStr;
              return (
                <div
                  key={task.id}
                  className={`px-5 py-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isCompleted ? 'bg-[#F8FAFC]/80 opacity-70' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start gap-3.5 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleTaskStatus(task.id)}
                      aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
                      className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        isCompleted
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-[#CBD5E1] hover:border-[#E03616] bg-white'
                      }`}
                    >
                      {isCompleted && <CheckCircle2 size={13} />}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[13.5px] font-semibold ${
                            isCompleted ? 'line-through text-[#64748B]' : 'text-[#0F172A]'
                          }`}
                        >
                          {task.title}
                        </span>
                        <Badge
                          variant={
                            task.priority === 'URGENT'
                              ? 'bloodOrange'
                              : task.priority === 'HIGH'
                              ? 'slateBlue'
                              : 'frost'
                          }
                        >
                          {task.priority}
                        </Badge>
                        {isOverdue && <Badge variant="danger">Overdue</Badge>}
                      </div>

                      {task.description && (
                        <p className="text-[12.5px] text-[#64748B] leading-relaxed">
                          {task.description}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11.5px] text-[#64748B] pt-0.5 flex-wrap">
                        {task.customerName && (
                          <button
                            type="button"
                            onClick={() => {
                              const c = customers.find((cust) => cust.id === task.customerId);
                              if (c && onSelectCustomer) onSelectCustomer(c);
                            }}
                            className="inline-flex items-center gap-1 font-medium text-[#1B2436] hover:text-[#E03616] cursor-pointer"
                          >
                            <Building2 size={11} /> {task.customerName}
                          </button>
                        )}
                        {task.dealTitle && (
                          <span className="inline-flex items-center gap-1">
                            <Briefcase size={11} /> {task.dealTitle}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <User size={11} /> {task.assignedToName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-[#8393A7]">Due</div>
                      <div
                        className={`font-mono text-[12px] font-semibold ${
                          isOverdue ? 'text-[#C42B0F]' : 'text-[#0F172A]'
                        }`}
                      >
                        {task.dueDate}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onToggleTaskStatus(task.id)}
                    >
                      {isCompleted ? 'Reopen' : 'Done'}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Surface>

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
