import React, { useEffect } from 'react';
import {
  MessageSquare,
  Users,
  Briefcase,
  CheckSquare,
  BookOpen,
  FileText,
  CreditCard,
  Building2,
  Package,
  ShoppingCart,
  TrendingUp,
  UserCheck,
  ShieldCheck,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Layers,
  Lock,
  Shield,
  FolderKanban,
  Zap,
  X,
  LayoutDashboard,
  ShoppingBag,
  Settings,
  Sparkles,
  Globe,
} from 'lucide-react';
import { UserRole, SystemModule, ProductTier } from '@/types';
import { canViewModule } from '@/modules/auth/rbac';
import { PRODUCT_TIERS } from '@/modules/tier/config';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ElementType;
  module: SystemModule;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAVIGATION_SECTIONS: NavSection[] = [
  {
    title: 'COLLABORATION',
    items: [
      { id: 'channels', label: 'Channels & Chat', href: '/collaboration', icon: MessageSquare, module: 'COLLABORATION' },
      { id: 'notes', label: 'Notes & Living Docs', href: '/collaboration/notes', icon: BookOpen, module: 'COLLABORATION' },
      { id: 'files', label: 'Workspace Files & Vault', href: '/collaboration/files', icon: FolderKanban, module: 'COLLABORATION' },
    ],
  },
  {
    title: 'CRM & SALES',
    items: [
      { id: 'crm-dashboard', label: 'CRM Dashboard', href: '/crm/dashboard', icon: BarChart3, module: 'CRM' },
      { id: 'customers', label: 'Customers', href: '/crm/customers', icon: Users, module: 'CRM' },
      { id: 'deals', label: 'Deals Pipeline', href: '/crm/deals', icon: Briefcase, module: 'CRM' },
      { id: 'tasks', label: 'Tasks & Activities', href: '/crm/tasks', icon: CheckSquare, module: 'CRM' },
    ],
  },
  {
    title: 'ERP OPERATIONS',
    items: [
      { id: 'inventory', label: 'Inventory & Stock', href: '/inventory/products', icon: Package, module: 'INVENTORY' },
      { id: 'procurement', label: 'Purchase Orders', href: '/procurement/purchase-orders', icon: ShoppingCart, module: 'PROCUREMENT' },
      { id: 'hr-payroll', label: 'HR & Payroll', href: '/hr/payroll', icon: UserCheck, module: 'HR_PAYROLL' },
    ],
  },
  {
    title: 'BUSINESS INTELLIGENCE & AUTOMATIONS',
    items: [
      { id: 'bi-executive', label: 'Executive BI Dashboard', href: '/bi/executive', icon: TrendingUp, module: 'BI_REPORTS' },
      { id: 'bi-automations', label: 'Workflow Automations', href: '/bi/automations', icon: Zap, module: 'BI_REPORTS' },
    ],
  },
  {
    title: 'ACCOUNTING & FINANCE',
    items: [
      { id: 'chart-of-accounts', label: 'Chart of Accounts', href: '/accounting/chart-of-accounts', icon: Layers, module: 'ACCOUNTING' },
      { id: 'journal-entries', label: 'Journal Entries', href: '/accounting/journal-entries', icon: FileText, module: 'ACCOUNTING' },
      { id: 'invoices', label: 'Sales Invoices', href: '/accounting/invoices', icon: CreditCard, module: 'ACCOUNTING' },
      { id: 'reports', label: 'Financial Reports', href: '/accounting/reports', icon: TrendingUp, module: 'BI_REPORTS' },
    ],
  },
  {
    title: 'TAX COMPLIANCE',
    items: [
      { id: 'etims-config', label: 'eTIMS Setup', href: '/etims/configuration', icon: ShieldCheck, module: 'ETIMS_COMPLIANCE' },
      { id: 'etims-queue', label: 'Submission Queue', href: '/etims/queue', icon: Building2, module: 'ETIMS_COMPLIANCE' },
      { id: 'etims-credit-notes', label: 'Credit Notes', href: '/etims/credit-notes', icon: FileText, module: 'ETIMS_COMPLIANCE' },
      { id: 'etims-reconciliation', label: '3-Way Reconciliation', href: '/etims/reconciliation', icon: CheckSquare, module: 'ETIMS_COMPLIANCE' },
    ],
  },
  {
    title: 'SYSTEM GOVERNANCE & AUDIT',
    items: [
      { id: 'system-audit', label: 'System Audit Trail', href: '/system/audit-logs', icon: Shield, module: 'SYSTEM_ADMIN' },
      { id: 'rbac-matrix', label: '12-Role RBAC Matrix', href: '/system/rbac', icon: ShieldCheck, module: 'SYSTEM_ADMIN' },
      { id: 'system-hardening', label: 'Acceptance & Hardening', href: '/system/hardening', icon: Lock, module: 'SYSTEM_ADMIN' },
    ],
  },
];

export const STARTER_NAV_SECTIONS: NavSection[] = [
  {
    title: 'STARTER RETAIL',
    items: [
      { id: 'starter-dashboard', label: 'Dashboard', href: '/starter/dashboard', icon: LayoutDashboard, module: 'SALES' },
      { id: 'starter-pos', label: 'POS / Sales', href: '/starter/pos', icon: ShoppingBag, module: 'SALES' },
      { id: 'starter-inventory', label: 'Inventory', href: '/inventory/products', icon: Package, module: 'INVENTORY' },
      { id: 'starter-customers', label: 'Customers', href: '/crm/customers', icon: Users, module: 'CRM' },
      { id: 'starter-invoices', label: 'Invoices', href: '/accounting/invoices', icon: CreditCard, module: 'ACCOUNTING' },
      { id: 'starter-reports', label: 'Reports', href: '/starter/reports', icon: BarChart3, module: 'SALES' },
      { id: 'starter-settings', label: 'Settings', href: '/starter/settings', icon: Settings, module: 'SALES' },
    ],
  },
];

export const GROWTH_NAV_SECTIONS: NavSection[] = [
  {
    title: 'RETAIL ESSENTIALS',
    items: [
      { id: 'growth-dashboard', label: 'Dashboard', href: '/growth/dashboard', icon: LayoutDashboard, module: 'SALES' },
      { id: 'growth-pos', label: 'POS / Sales', href: '/starter/pos', icon: ShoppingBag, module: 'SALES' },
      { id: 'growth-inventory', label: 'Inventory', href: '/inventory/products', icon: Package, module: 'INVENTORY' },
      { id: 'growth-customers', label: 'Customers', href: '/crm/customers', icon: Users, module: 'CRM' },
      { id: 'growth-invoices', label: 'Invoices', href: '/accounting/invoices', icon: CreditCard, module: 'ACCOUNTING' },
      { id: 'growth-reports', label: 'Reports', href: '/starter/reports', icon: BarChart3, module: 'SALES' },
      { id: 'growth-settings', label: 'Settings', href: '/starter/settings', icon: Settings, module: 'SALES' },
    ],
  },
  {
    title: 'GROWTH & ONLINE',
    items: [
      { id: 'growth-deals', label: 'CRM & Sales', href: '/crm/deals', icon: Briefcase, module: 'CRM' },
      { id: 'growth-orders', label: 'e-Commerce Orders', href: '/growth/orders', icon: Globe, module: 'SALES' },
      { id: 'growth-automations', label: 'Automations', href: '/bi/automations', icon: Zap, module: 'BI_REPORTS' },
      { id: 'growth-assistant', label: 'Business Assistant', href: '/growth/assistant', icon: Sparkles, module: 'SALES' },
    ],
  },
];

export const ENTERPRISE_NAV_SECTIONS: NavSection[] = [
  {
    title: 'OVERVIEW',
    items: [
      { id: 'enterprise-dashboard', label: 'Executive Dashboard', href: '/enterprise/dashboard', icon: LayoutDashboard, module: 'BI_REPORTS' },
    ],
  },
  ...NAVIGATION_SECTIONS,
];

interface SidebarProps {
  currentPath: string;
  onNavigate: (href: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  userRole: UserRole;
  productTier?: ProductTier;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function toSectionLabel(title: string): string {
  if (title === 'OVERVIEW') return 'Overview';
  if (title === 'STARTER RETAIL') return 'Shop Essentials';
  if (title === 'RETAIL ESSENTIALS') return 'Store & Sales';
  if (title === 'GROWTH & ONLINE') return 'Growth & Online';
  if (title === 'BUSINESS INTELLIGENCE & AUTOMATIONS') return 'BI & Automations';
  if (title === 'CRM & SALES') return 'CRM & Sales';
  if (title === 'ERP OPERATIONS') return 'ERP Operations';
  if (title === 'ACCOUNTING & FINANCE') return 'Accounting & Finance';
  if (title === 'TAX COMPLIANCE') return 'Tax Compliance';
  if (title === 'SYSTEM GOVERNANCE & AUDIT') return 'Governance & Audit';
  return 'Collaboration';
}

export function Sidebar({
  currentPath,
  onNavigate,
  collapsed,
  onToggleCollapse,
  userRole,
  productTier = 'ENTERPRISE',
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const activeSections =
    productTier === 'STARTER'
      ? STARTER_NAV_SECTIONS
      : productTier === 'GROWTH'
      ? GROWTH_NAV_SECTIONS
      : ENTERPRISE_NAV_SECTIONS;

  const isTierNativePath = (href: string) =>
    href.startsWith('/starter/') || href.startsWith('/growth/');
  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleNavClick = (href: string) => {
    onNavigate(href);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#0F172A]/50 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#1F2A3F] bg-[#111827] transition-transform duration-200 select-none shrink-0 text-slate-200 w-[272px] max-w-[85vw] lg:static lg:z-20 lg:translate-x-0 lg:transition-all ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        } ${collapsed ? 'lg:w-[72px]' : 'lg:w-[258px]'}`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-white/[0.07] shrink-0">
          <div className={`flex items-center gap-3 min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
            <div className="h-8 w-8 rounded-lg bg-[#E03616] flex items-center justify-center font-bold text-white text-xs shadow-[0_4px_12px_rgba(224,54,22,0.35)] shrink-0">
              IN
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold tracking-[-0.02em] text-white text-[14.5px] leading-none truncate">
                Innowit <span className="text-[#F15A3B]">One</span>
              </span>
              <span className="text-[11px] text-slate-400 mt-1 truncate">
                {PRODUCT_TIERS[productTier].badgeText}
              </span>
            </div>
          </div>

          {collapsed && (
            <div className="hidden lg:flex h-8 w-8 mx-auto rounded-lg bg-[#E03616] items-center justify-center font-bold text-white text-xs shadow-[0_4px_12px_rgba(224,54,22,0.35)] shrink-0">
              IN
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex items-center justify-center rounded-lg h-7 w-7 text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer shrink-0"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="flex lg:hidden items-center justify-center rounded-lg p-1.5 min-h-[36px] min-w-[36px] text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6 no-scrollbar">
          {activeSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <h3
                className={`px-2.5 pb-1 text-[11px] font-medium tracking-[0.01em] text-slate-500 ${
                  collapsed ? 'lg:hidden' : ''
                }`}
              >
                {toSectionLabel(section.title)}
              </h3>
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentPath === item.href;
                const isAllowed =
                  isTierNativePath(item.href) || canViewModule(userRole, item.module);

                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => handleNavClick(item.href)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex h-10 lg:h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-all duration-150 text-left group cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.11] text-white font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                        : isAllowed
                        ? 'text-slate-300/90 font-medium hover:bg-white/[0.06] hover:text-white'
                        : 'text-slate-500 font-medium hover:bg-white/[0.04] hover:text-slate-400 opacity-65'
                    }`}
                    title={
                      collapsed
                        ? `${item.label}${!isAllowed ? ' (Locked for ' + userRole + ')' : ''}`
                        : !isAllowed
                        ? `Access restricted for role: ${userRole}`
                        : undefined
                    }
                  >
                    <div className="flex items-center min-w-0">
                      <Icon
                        size={16}
                        className={`shrink-0 ${
                          collapsed ? 'mr-3 lg:mx-auto lg:mr-0' : 'mr-2.5'
                        } ${isActive ? 'text-[#F15A3B]' : 'text-slate-400 group-hover:text-slate-200'}`}
                      />
                      <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>
                        {item.label}
                      </span>
                    </div>

                    {!isAllowed && (
                      <Lock
                        size={12}
                        className={`text-slate-500 ml-1 shrink-0 ${collapsed ? 'lg:hidden' : ''}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Organization Footer */}
        <div
          className={`border-t border-white/[0.07] px-4 py-3.5 text-[11px] text-slate-400 shrink-0 ${
            collapsed ? 'lg:hidden' : ''
          }`}
        >
          <div className="font-medium text-slate-200 truncate">Innowit Technologies Ltd</div>
          <div className="font-mono text-[10.5px] text-slate-400 flex items-center justify-between mt-1">
            <span>PIN: P051234567Z</span>
            <span className="text-slate-300">KE · KES</span>
          </div>
        </div>
      </aside>
    </>
  );
}
