import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { TaskRecord, CustomerRecord, DealRecord, SalesRepRecord } from '@/types';
import { CheckSquare, Calendar, Flag, User, Building2, Briefcase } from 'lucide-react';

interface CreateTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTask: (task: TaskRecord) => void;
  customers: CustomerRecord[];
  deals: DealRecord[];
  salesReps: SalesRepRecord[];
  initialCustomer?: CustomerRecord | null;
}

export function CreateTaskModal({
  isOpen,
  onClose,
  onCreateTask,
  customers,
  deals,
  salesReps,
  initialCustomer,
}: CreateTaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskRecord['priority']>('HIGH');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [assignedToId, setAssignedToId] = useState(salesReps[0]?.id || '');
  const [customerId, setCustomerId] = useState(initialCustomer?.id || '');
  const [dealId, setDealId] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const selectedRep = salesReps.find((r) => r.id === assignedToId) || salesReps[0];
    const selectedCust = customers.find((c) => c.id === customerId);
    const selectedDeal = deals.find((d) => d.id === dealId);

    const newTask: TaskRecord = {
      id: `task_${Date.now()}`,
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      status: 'PENDING',
      dueDate,
      assignedToId: selectedRep.id,
      assignedToName: selectedRep.name,
      customerId: selectedCust?.id,
      customerName: selectedCust?.name,
      dealId: selectedDeal?.id,
      dealTitle: selectedDeal?.title,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    onCreateTask(newTask);
    onClose();

    // Reset
    setTitle('');
    setDescription('');
  };

  const priorityOptions = [
    { value: 'URGENT', label: 'Urgent (Immediate)' },
    { value: 'HIGH', label: 'High Priority' },
    { value: 'MEDIUM', label: 'Medium Priority' },
    { value: 'LOW', label: 'Low Priority' },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Commercial Action Task"
      description="Schedule cross-departmental follow-up, quotation dispatch, or client milestone."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
            Task Title <span className="text-[#E03616]">*</span>
          </label>
          <Input
            required
            type="text"
            placeholder="e.g. Follow up on Twiga Cold-Chain Pilot SLA"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            leftIcon={<CheckSquare size={14} />}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
            Task Description / Instructions
          </label>
          <textarea
            rows={2}
            placeholder="Key talking points, deliverables, or executive notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="block w-full rounded-md border bg-white text-[#0F172A] transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#E03616] focus:border-transparent disabled:bg-[#F0F4F8] disabled:text-[#64748B] disabled:cursor-not-allowed py-2.5 text-[13px] border-[#D8E2EC] hover:border-[#C4D2E0]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Priority Level
            </label>
            <Select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskRecord['priority'])}
              options={[
                { value: 'URGENT', label: 'Urgent (Immediate)' },
                { value: 'HIGH', label: 'High Priority' },
                { value: 'MEDIUM', label: 'Medium Priority' },
                { value: 'LOW', label: 'Low Priority' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Due Date
            </label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              leftIcon={<Calendar size={14} />}
              className="font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
            Assign To Sales Rep
          </label>
          <Select
            value={assignedToId}
            onChange={(e) => setAssignedToId(e.target.value)}
            options={salesReps.map((r) => ({ value: r.id, label: `${r.name} (${r.role})` }))}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Related Customer (Optional)
            </label>
            <Select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              options={[
                { value: '', label: 'None / General Task' },
                ...customers.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Related Deal (Optional)
            </label>
            <Select
              value={dealId}
              onChange={(e) => setDealId(e.target.value)}
              options={[
                { value: '', label: 'None / General Deal' },
                ...deals.map((d) => ({ value: d.id, label: d.title })),
              ]}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8E2EC]">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Create Task
          </Button>
        </div>
      </form>
    </Modal>
  );
}