import React, { useState, useEffect } from 'react';
import { BarChart3, Users, Briefcase, CheckSquare } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionTabs } from '@/components/ui/SectionTabs';
import {
  UserRole,
  CustomerRecord,
  CustomerContact,
  DealRecord,
  TaskRecord,
  ActivityLogRecord,
  DealStage,
} from '@/types';
import { loadCrmState, saveCrmState, CrmState } from '@/modules/crm/store';

import { CrmDashboardView } from '@/components/crm/CrmDashboardView';
import { CustomersDirectoryView } from '@/components/crm/CustomersDirectoryView';
import { DealsKanbanView } from '@/components/crm/DealsKanbanView';
import { TasksManagerView } from '@/components/crm/TasksManagerView';

interface CrmViewProps {
  userFullName: string;
  userRole: UserRole;
  currentPath?: string;
  onNavigate?: (path: string) => void;
  onSyncCustomers?: (customers: CustomerRecord[]) => void;
}

type CrmSubTab = 'dashboard' | 'customers' | 'deals' | 'tasks';

export function CrmView({
  userFullName,
  currentPath = '/crm/dashboard',
  onNavigate,
  onSyncCustomers,
}: CrmViewProps) {
  const [crmState, setCrmState] = useState<CrmState>(() => loadCrmState());

  const getTabFromPath = (path: string): CrmSubTab => {
    if (path.includes('/customers')) return 'customers';
    if (path.includes('/deals')) return 'deals';
    if (path.includes('/tasks')) return 'tasks';
    return 'dashboard';
  };

  const [activeTab, setActiveTab] = useState<CrmSubTab>(() => getTabFromPath(currentPath));
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);

  useEffect(() => {
    setActiveTab(getTabFromPath(currentPath));
  }, [currentPath]);

  const handleTabChange = (tab: CrmSubTab) => {
    setActiveTab(tab);
    if (onNavigate) {
      if (tab === 'dashboard') onNavigate('/crm/dashboard');
      if (tab === 'customers') onNavigate('/crm/customers');
      if (tab === 'deals') onNavigate('/crm/deals');
      if (tab === 'tasks') onNavigate('/crm/tasks');
    }
  };

  const updateStateAndPersist = (updater: (prev: CrmState) => CrmState) => {
    setCrmState((prev) => {
      const updated = updater(prev);
      saveCrmState(updated);
      if (onSyncCustomers) onSyncCustomers(updated.customers);
      return updated;
    });
  };

  const handleCreateCustomer = (newCust: CustomerRecord) => {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const newActivity: ActivityLogRecord = {
      id: `act_${Date.now()}`,
      entityType: 'CUSTOMER',
      entityId: newCust.id,
      entityName: newCust.name,
      title: 'Customer Account Created',
      description: `Registered ${newCust.name} (PIN: ${newCust.kraPin}) with credit limit of KES ${(newCust.creditLimitKes || 0).toLocaleString()}.`,
      user: userFullName,
      timestamp,
      type: 'STAGE_CHANGE',
    };

    updateStateAndPersist((prev) => ({
      ...prev,
      customers: [newCust, ...prev.customers],
      activityLogs: [newActivity, ...prev.activityLogs],
    }));
  };

  const handleAddContact = (newContact: CustomerContact) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      contacts: [...prev.contacts, newContact],
    }));
  };

  const handleCreateDeal = (newDeal: DealRecord) => {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const newActivity: ActivityLogRecord = {
      id: `act_${Date.now()}`,
      entityType: 'DEAL',
      entityId: newDeal.id,
      entityName: newDeal.title,
      title: 'New Deal Added to Pipeline',
      description: `Created opportunity "${newDeal.title}" for ${newDeal.customerName} valued at KES ${newDeal.value.toLocaleString()}.`,
      user: userFullName,
      timestamp,
      type: 'STAGE_CHANGE',
    };

    updateStateAndPersist((prev) => ({
      ...prev,
      deals: [newDeal, ...prev.deals],
      activityLogs: [newActivity, ...prev.activityLogs],
    }));
  };

  const handleUpdateDealStage = (
    dealId: string,
    newStage: DealStage,
    lostReason?: string,
    lostNotes?: string,
    generateQuotation?: boolean
  ) => {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16);

    updateStateAndPersist((prev) => {
      let movedDealTitle = '';
      let movedCustomerName = '';
      let dealVal = 0;

      const updatedDeals = prev.deals.map((d) => {
        if (d.id !== dealId) return d;
        movedDealTitle = d.title;
        movedCustomerName = d.customerName;
        dealVal = d.value;

        let prob = d.winProbability;
        if (newStage === 'NEW_LEAD') prob = 20;
        if (newStage === 'CONTACTED') prob = 40;
        if (newStage === 'QUALIFIED') prob = 60;
        if (newStage === 'PROPOSAL') prob = 75;
        if (newStage === 'NEGOTIATION') prob = 90;
        if (newStage === 'CLOSED_WON') prob = 100;
        if (newStage === 'CLOSED_LOST') prob = 0;

        return {
          ...d,
          stage: newStage,
          winProbability: prob,
          lostReason: newStage === 'CLOSED_LOST' ? lostReason : undefined,
          lostNotes: newStage === 'CLOSED_LOST' ? lostNotes : undefined,
          wonQuotationNumber:
            newStage === 'CLOSED_WON' && generateQuotation
              ? `QUO-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`
              : d.wonQuotationNumber,
          updatedAt: timestamp.slice(0, 10),
        };
      });

      let updatedReps = [...prev.salesReps];
      if (newStage === 'CLOSED_WON') {
        const targetDeal = prev.deals.find((d) => d.id === dealId);
        if (targetDeal) {
          updatedReps = updatedReps.map((r) =>
            r.id === targetDeal.assignedToId
              ? { ...r, achievedRevenueKes: r.achievedRevenueKes + targetDeal.value }
              : r
          );
        }
      }

      const activity: ActivityLogRecord = {
        id: `act_${Date.now()}`,
        entityType: 'DEAL',
        entityId: dealId,
        entityName: movedDealTitle,
        title: `Deal Stage Updated to ${newStage.replace('_', ' ')}`,
        description:
          newStage === 'CLOSED_LOST'
            ? `Deal closed lost for ${movedCustomerName}. Reason: ${lostReason}.`
            : newStage === 'CLOSED_WON'
            ? `Deal WON! KES ${dealVal.toLocaleString()} added to realized sales revenue.`
            : `Opportunity advanced to ${newStage.replace('_', ' ')}.`,
        user: userFullName,
        timestamp,
        type: 'STAGE_CHANGE',
      };

      return {
        ...prev,
        deals: updatedDeals,
        salesReps: updatedReps,
        activityLogs: [activity, ...prev.activityLogs],
      };
    });
  };

  const handleCreateTask = (newTask: TaskRecord) => {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const activity: ActivityLogRecord = {
      id: `act_${Date.now()}`,
      entityType: 'TASK',
      entityId: newTask.id,
      entityName: newTask.title,
      title: 'Action Task Scheduled',
      description: `Task "${newTask.title}" assigned to ${newTask.assignedToName} (Due: ${newTask.dueDate}).`,
      user: userFullName,
      timestamp,
      type: 'NOTE',
    };

    updateStateAndPersist((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      activityLogs: [activity, ...prev.activityLogs],
    }));
  };

  const handleToggleTaskStatus = (taskId: string) => {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16);

    updateStateAndPersist((prev) => {
      const updatedTasks = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextStatus = t.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
        return {
          ...t,
          status: nextStatus as TaskRecord['status'],
          completedAt: nextStatus === 'COMPLETED' ? timestamp : undefined,
        };
      });

      return { ...prev, tasks: updatedTasks };
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="CRM & Sales"
        meta={`${crmState.customers.length} accounts · ${crmState.deals.length} deals`}
        title="Sales Pipeline & Accounts"
        description="Manage enterprise customer accounts, KRA PIN records, 6-stage commercial deals, and follow-up activities."
      />

      <SectionTabs
        variant="underline"
        activeId={activeTab}
        onChange={handleTabChange}
        items={[
          { id: 'dashboard', label: 'Overview', icon: <BarChart3 size={14} /> },
          {
            id: 'customers',
            label: 'Customers',
            count: crmState.customers.length,
            icon: <Users size={14} />,
          },
          {
            id: 'deals',
            label: 'Deals Pipeline',
            count: crmState.deals.length,
            icon: <Briefcase size={14} />,
          },
          {
            id: 'tasks',
            label: 'Tasks & Activities',
            count: crmState.tasks.length,
            icon: <CheckSquare size={14} />,
          },
        ]}
      />

      {activeTab === 'dashboard' && (
        <CrmDashboardView
          customers={crmState.customers}
          deals={crmState.deals}
          tasks={crmState.tasks}
          salesReps={crmState.salesReps}
          activities={crmState.activityLogs}
          onNavigateTab={handleTabChange}
          onSelectCustomer={(c) => {
            setSelectedCustomer(c);
            handleTabChange('customers');
          }}
        />
      )}

      {activeTab === 'customers' && (
        <CustomersDirectoryView
          customers={crmState.customers}
          contacts={crmState.contacts}
          deals={crmState.deals}
          tasks={crmState.tasks}
          activities={crmState.activityLogs}
          salesReps={crmState.salesReps}
          onCreateCustomer={handleCreateCustomer}
          onAddContact={handleAddContact}
          onCreateDeal={handleCreateDeal}
          onCreateTask={handleCreateTask}
          selectedCustomer={selectedCustomer}
          onSelectCustomer={setSelectedCustomer}
        />
      )}

      {activeTab === 'deals' && (
        <DealsKanbanView
          deals={crmState.deals}
          customers={crmState.customers}
          salesReps={crmState.salesReps}
          onCreateDeal={handleCreateDeal}
          onUpdateDealStage={handleUpdateDealStage}
          onSelectCustomer={(c) => {
            setSelectedCustomer(c);
            handleTabChange('customers');
          }}
        />
      )}

      {activeTab === 'tasks' && (
        <TasksManagerView
          tasks={crmState.tasks}
          customers={crmState.customers}
          deals={crmState.deals}
          salesReps={crmState.salesReps}
          onCreateTask={handleCreateTask}
          onToggleTaskStatus={handleToggleTaskStatus}
          onSelectCustomer={(c) => {
            setSelectedCustomer(c);
            handleTabChange('customers');
          }}
        />
      )}
    </div>
  );
}
