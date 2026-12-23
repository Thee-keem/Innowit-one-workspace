import React, { useEffect, useState, useCallback } from 'react';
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
  ChevronDown,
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

interface FloatingTooltip {
  label: string;
  sublabel?: string;
  top: number;
  left: number;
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

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [tooltip, setTooltip] = useState<FloatingTooltip | null>(null);

  const isTierNativePath = (href: string) =>
    href.startsWith('/starter/') || href.startsWith('/growth/');

  // Ensure the section containing the current route is always visible when navigating
  useEffect(() => {
    const owner = activeSections.find((sec) => sec.items.some((item) => item.href === currentPath));
    if (owner && collapsedSections[owner.title]) {
      setCollapsedSections((prev) => ({ ...prev, [owner.title]: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPath, productTier]);

  // Clear tooltip whenever sidebar expands or scrolls
  useEffect(() => {
    if (!collapsed) setTooltip(null);
  }, [collapsed]);

  // Escape key closes mobile drawer
  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const handleNavClick = (href: string) => {
    setTooltip(null);
    onNavigate(href);
    if (onCloseMobile) onCloseMobile();
  };

  const showRailTooltip = useCallback(
    (el: HTMLElement, label: string, sublabel?: string) => {
      if (!collapsed || mobileOpen) return;
      const rect = el.getBoundingClientRect();
      setTooltip({
        label,
        sublabel,
        top: rect.top + rect.height / 2,
        left: rect.right + 10,
      });
    },
    [collapsed, mobileOpen]
  );

  const hideRailTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  return (
    <>
      {/* Coordinated Mobile Backdrop Fade */}
      <div
        className={`fixed inset-0 z-30 bg-[#0F172A]/55 backdrop-blur-[2px] lg:hidden transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#1F2A3F] bg-[#111827] select-none shrink-0 text-slate-200 w-[272px] max-w-[85vw] transition-[transform,width,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] lg:static lg:z-20 lg:translate-x-0 will-change-[width,transform] ${
          mobileOpen
            ? 'translate-x-0 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.5)] pointer-events-auto'
            : '-translate-x-full shadow-none lg:pointer-events-auto pointer-events-none'
        } ${collapsed ? 'lg:w-[72px]' : 'lg:w-[258px]'}`}
      >
        {/* Brand Header */}
        <div
          className={`flex h-16 items-center border-b border-white/[0.07] shrink-0 transition-[padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            collapsed ? 'px-4 lg:px-0 lg:justify-center' : 'px-4 justify-between'
          }`}
        >
          <div className={`flex items-center min-w-0 ${collapsed ? 'lg:justify-center' : 'gap-3'}`}>
            <button
              type="button"
              onClick={collapsed ? onToggleCollapse : undefined}
              aria-label={collapsed ? 'Expand sidebar navigation' : undefined}
              onMouseEnter={(e) =>
                collapsed && showRailTooltip(e.currentTarget, 'Innowit One', 'Click to expand sidebar')
              }
              onMouseLeave={hideRailTooltip}
              onFocus={(e) =>
                collapsed && showRailTooltip(e.currentTarget, 'Innowit One', 'Click to expand sidebar')
              }
              onBlur={hideRailTooltip}
              className={`h-8 w-8 rounded-lg bg-[#E03616] flex items-center justify-center font-bold text-white text-xs shadow-[0_4px_14px_rgba(224,54,22,0.36),inset_0_1px_0_rgba(255,255,255,0.2)] shrink-0 transition-transform duration-150 ${
                collapsed ? 'lg:cursor-pointer lg:hover:scale-[1.06] lg:active:scale-[0.96]' : 'cursor-default'
              }`}
            >
              IN
            </button>

            <div
              className={`flex flex-col min-w-0 overflow-hidden transition-[opacity,transform,max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                collapsed
                  ? 'lg:opacity-0 lg:-translate-x-2 lg:max-w-0 lg:pointer-events-none'
                  : 'opacity-100 translate-x-0 max-w-[160px]'
              }`}
            >
              <span className="font-bold tracking-[-0.02em] text-white text-[14.5px] leading-none whitespace-nowrap">
                Innowit <span className="text-[#F15A3B]">One</span>
              </span>
              <span className="text-[11px] text-slate-400 mt-1 whitespace-nowrap">
                {PRODUCT_TIERS[productTier].badgeText}
              </span>
            </div>
          </div>

          {/* Desktop Collapse Button (visible when expanded) */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`hidden lg:flex items-center justify-center rounded-lg h-7 w-7 text-slate-400 hover:bg-white/[0.09] hover:text-white active:scale-[0.92] transition-[background-color,color,transform,opacity] duration-150 cursor-pointer shrink-0 ${
              collapsed ? 'lg:hidden' : ''
            }`}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            aria-expanded={!collapsed}
          >
            <ChevronLeft size={15} />
          </button>

          {/* Mobile Drawer Close Button */}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="flex lg:hidden items-center justify-center rounded-lg p-1.5 min-h-[36px] min-w-[36px] text-slate-300 hover:bg-white/[0.09] hover:text-white active:scale-[0.92] transition-[background-color,color,transform] duration-150 cursor-pointer ml-auto"
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav
          onScroll={hideRailTooltip}
          className={`flex-1 overflow-y-auto overflow-x-hidden py-4 no-scrollbar transition-[padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            collapsed ? 'px-3 lg:px-2 space-y-3' : 'px-3 space-y-5'
          }`}
        >
          {activeSections.map((section, sectionIdx) => {
            const isSectionCollapsed = Boolean(collapsedSections[section.title]);
            const canCollapseSection = activeSections.length > 1;
            const showAccordionOpen = collapsed || !isSectionCollapsed;

            return (
              <div key={section.title} className="space-y-1">
                {/* Divider between sections when collapsed */}
                {collapsed && sectionIdx > 0 && (
                  <div
                    aria-hidden="true"
                    className="hidden lg:block mx-2.5 mb-2 border-t border-white/[0.08]"
                  />
                )}

                {/* Collapsible Section Header */}
                {canCollapseSection ? (
                  <button
                    type="button"
                    onClick={() => toggleSection(section.title)}
                    aria-expanded={!isSectionCollapsed}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-medium tracking-[0.015em] text-slate-400/85 hover:text-slate-200 hover:bg-white/[0.04] transition-[color,background-color,opacity,max-height] duration-150 cursor-pointer group ${
                      collapsed ? 'lg:hidden' : ''
                    }`}
                  >
                    <span className="truncate">{toSectionLabel(section.title)}</span>
                    <ChevronDown
                      size={13}
                      className={`shrink-0 text-slate-500 group-hover:text-slate-300 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isSectionCollapsed ? '-rotate-90' : 'rotate-0'
                      }`}
                    />
                  </button>
                ) : (
                  <h3
                    className={`px-2.5 pb-1 text-[11px] font-medium tracking-[0.015em] text-slate-400/85 ${
                      collapsed ? 'lg:hidden' : ''
                    }`}
                  >
                    {toSectionLabel(section.title)}
                  </h3>
                )}

                {/* Section Items Accordion */}
                <div className="accordion-panel" data-open={showAccordionOpen ? 'true' : 'false'}>
                  <div className="accordion-panel-inner space-y-0.5 pt-0.5">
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
                          aria-label={
                            collapsed
                              ? `${item.label}${!isAllowed ? ` (Locked for ${userRole})` : ''}`
                              : undefined
                          }
                          onMouseEnter={(e) =>
                            showRailTooltip(
                              e.currentTarget,
                              item.label,
                              !isAllowed ? `Restricted for ${userRole}` : undefined
                            )
                          }
                          onMouseLeave={hideRailTooltip}
                          onFocus={(e) =>
                            showRailTooltip(
                              e.currentTarget,
                              item.label,
                              !isAllowed ? `Restricted for ${userRole}` : undefined
                            )
                          }
                          onBlur={hideRailTooltip}
                          className={`relative flex h-10 lg:h-9 w-full items-center rounded-lg text-[13px] transition-[background-color,color,box-shadow,transform,padding] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] text-left group cursor-pointer ${
                            collapsed ? 'px-2.5 justify-between lg:px-0 lg:justify-center' : 'px-2.5 justify-between'
                          } ${
                            isActive
                              ? 'bg-white/[0.11] text-white font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]'
                              : isAllowed
                              ? 'text-slate-300/90 font-medium hover:bg-white/[0.06] hover:text-white'
                              : 'text-slate-500 font-medium hover:bg-white/[0.04] hover:text-slate-400 opacity-65'
                          }`}
                        >
                          {/* Subtle active accent marker */}
                          <span
                            aria-hidden="true"
                            className={`absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-r-full bg-[#E03616] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isActive ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-50'
                            }`}
                          />

                          <div
                            className={`flex items-center min-w-0 ${
                              collapsed ? 'lg:justify-center' : ''
                            }`}
                          >
                            <Icon
                              size={16}
                              className={`shrink-0 transition-[color,transform] duration-150 ${
                                collapsed ? 'mr-2.5 lg:mr-0' : 'mr-2.5'
                              } ${
                                isActive
                                  ? 'text-[#F15A3B]'
                                  : 'text-slate-400 group-hover:text-slate-200 group-hover:scale-[1.06]'
                              }`}
                            />
                            <span
                              className={`truncate transition-[opacity,transform,max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                collapsed
                                  ? 'lg:opacity-0 lg:-translate-x-1 lg:max-w-0 lg:overflow-hidden lg:pointer-events-none'
                                  : 'opacity-100 translate-x-0 max-w-[180px]'
                              }`}
                            >
                              {item.label}
                            </span>
                          </div>

                          {!isAllowed && (
                            <Lock
                              size={12}
                              className={`text-slate-500 ml-1 shrink-0 transition-opacity duration-150 ${
                                collapsed ? 'lg:hidden' : ''
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Toggle Rail Strip on Desktop Collapsed State + Organization Footer */}
        <div className="border-t border-white/[0.07] shrink-0">
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              onMouseEnter={(e) => showRailTooltip(e.currentTarget, 'Expand sidebar')}
              onMouseLeave={hideRailTooltip}
              onFocus={(e) => showRailTooltip(e.currentTarget, 'Expand sidebar')}
              onBlur={hideRailTooltip}
              aria-label="Expand sidebar"
              aria-expanded={false}
              className="hidden lg:flex w-full h-11 items-center justify-center text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors duration-150 cursor-pointer"
            >
              <ChevronLeft size={16} className="rotate-180 transition-transform duration-200" />
            </button>
          )}

          <div
            className={`px-4 py-3.5 text-[11px] text-slate-400 overflow-hidden transition-[opacity,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed ? 'lg:hidden' : 'opacity-100'
            }`}
          >
            <div className="font-medium text-slate-200 truncate">Innowit Technologies Ltd</div>
            <div className="font-mono text-[10.5px] text-slate-400 flex items-center justify-between mt-1">
              <span>PIN: P051234567Z</span>
              <span className="text-slate-300">KE · KES</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Refined Floating Tooltip for Collapsed Desktop Rail (escapes overflow clipping) */}
      {collapsed && !mobileOpen && tooltip && (
        <div
          role="tooltip"
          style={{ top: tooltip.top, left: tooltip.left }}
          className="hidden lg:flex fixed z-50 -translate-y-1/2 items-center pointer-events-none animate-tooltip-in"
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rotate-45 bg-[#141D2E] border-l border-b border-[#2D3C57] -mr-1 shrink-0"
          />
          <div className="rounded-lg border border-[#2D3C57] bg-[#141D2E] px-2.5 py-1.5 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.55)]">
            <div className="text-[12px] font-medium text-white whitespace-nowrap leading-tight">
              {tooltip.label}
            </div>
            {tooltip.sublabel && (
              <div className="text-[10.5px] text-slate-400 whitespace-nowrap mt-0.5 leading-tight">
                {tooltip.sublabel}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
