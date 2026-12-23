import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  ShieldAlert,
  ShieldCheck,
  Building2,
  ChevronDown,
  Check,
  RefreshCw,
  Menu,
  Layers,
} from 'lucide-react';
import { Branch, UserSessionPayload, SystemNotification, ProductTier } from '@/types';
import { ROLE_METADATA } from '@/modules/auth/rbac';
import { PRODUCT_TIERS, PRODUCT_TIER_LIST } from '@/modules/tier/config';

interface TopBarProps {
  onOpenCommandPalette: () => void;
  onOpenRoleSwitcher: () => void;
  onOpenMobileMenu?: () => void;
  branches: Branch[];
  activeBranch: Branch;
  onSelectBranch: (branch: Branch) => void;
  isSandbox: boolean;
  onToggleSandbox: () => void;
  currentUser: UserSessionPayload;
  productTier: ProductTier;
  onSelectTier: (tier: ProductTier) => void;
  notifications?: SystemNotification[];
  onNotificationClick?: (linkHref?: string) => void;
  onClearNotifications?: () => void;
}

export function TopBar({
  onOpenCommandPalette,
  onOpenRoleSwitcher,
  onOpenMobileMenu,
  branches,
  activeBranch,
  onSelectBranch,
  isSandbox,
  onToggleSandbox,
  currentUser,
  productTier,
  onSelectTier,
  notifications = [],
  onNotificationClick,
  onClearNotifications,
}: TopBarProps) {
  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const [tierDropdownOpen, setTierDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const branchRef = useRef<HTMLDivElement>(null);
  const tierRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) {
        setBranchDropdownOpen(false);
      }
      if (tierRef.current && !tierRef.current.contains(e.target as Node)) {
        setTierDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBranchDropdownOpen(false);
        setTierDropdownOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="flex h-16 w-full items-center justify-between gap-3 border-b border-[#E6ECF2] bg-white/95 backdrop-blur-md px-3 sm:px-5 lg:px-8 relative z-20 shrink-0 text-[#0F172A] min-w-0">
      {/* Left: Mobile Menu + Branch Context */}
      <div className="flex items-center gap-2 min-w-0 shrink">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer shrink-0"
          >
            <Menu size={19} />
          </button>
        )}

        {productTier === 'STARTER' ? (
          <div className="flex items-center gap-2 rounded-xl px-2.5 sm:px-3 h-9 text-[12.5px] text-[#334155] bg-[#F8FAFC] border border-[#E6ECF2] max-w-full min-w-0">
            <Building2 size={14} className="text-[#E03616] shrink-0" />
            <span className="font-semibold text-[#0F172A] truncate max-w-[110px] sm:max-w-[180px]">
              {activeBranch.name}
            </span>
          </div>
        ) : (
          <div className="relative min-w-0" ref={branchRef}>
            <button
              type="button"
              onClick={() => setBranchDropdownOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={branchDropdownOpen}
              aria-label={`Active branch: ${activeBranch.name}. Click to switch branch`}
              className={`flex items-center gap-2 rounded-xl px-2.5 sm:px-3 h-9 text-[12.5px] text-[#334155] border transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer max-w-full min-w-0 ${
                branchDropdownOpen
                  ? 'bg-white border-[#BAC9D9] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.08)]'
                  : 'bg-[#F8FAFC] border-[#E6ECF2] hover:bg-white hover:border-[#CAD6E2]'
              }`}
            >
              <Building2 size={14} className="text-[#E03616] shrink-0" />
              <span className="font-semibold text-[#0F172A] truncate max-w-[96px] sm:max-w-[180px] md:max-w-[220px]">
                {activeBranch.name}
              </span>
              <ChevronDown
                size={13}
                className={`text-[#8393A7] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  branchDropdownOpen ? 'rotate-180 text-[#0F172A]' : 'rotate-0'
                }`}
              />
            </button>

            {branchDropdownOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-2 w-[min(17.5rem,calc(100vw-1rem))] rounded-xl border border-[#D8E2EC] bg-white py-1.5 shadow-[0_20px_44px_-12px_rgba(15,23,42,0.2)] z-30 animate-surface-in-left"
              >
                <div className="px-3.5 py-2 text-[11px] font-medium text-[#64748B] border-b border-[#F1F5F9]">
                  Select active branch
                </div>
                {branches.map((b) => {
                  const isActive = b.id === activeBranch.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectBranch(b);
                        setBranchDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[12.5px] transition-colors duration-150 cursor-pointer gap-2 ${
                        isActive ? 'bg-[#F8FAFC]' : 'hover:bg-[#F5F8FC]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F172A] truncate">{b.name}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{b.address}</div>
                      </div>
                      {isActive && <Check size={14} className="text-[#E03616] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Middle: Global Command Search */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        aria-label="Open command search (Ctrl+K)"
        className="hidden md:flex h-9 flex-1 max-w-md items-center justify-between rounded-xl border border-[#E6ECF2] bg-[#F8FAFC] px-3.5 text-[12.5px] text-[#64748B] hover:border-[#C2D0DE] hover:bg-white hover:text-[#334155] transition-all cursor-pointer min-w-0"
      >
        <span className="flex items-center gap-2 truncate min-w-0">
          <Search size={14} className="text-[#8393A7] shrink-0" />
          <span className="truncate">Search accounts, invoices, deals, stock...</span>
        </span>
        <kbd className="hidden lg:inline-block rounded-md bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#64748B] border border-[#E2E8F0] shrink-0 ml-2">
          Ctrl+K
        </kbd>
      </button>

      {/* Right: Mobile Search, eTIMS Mode, Notifications & User Role Switcher */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search workspace"
          className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer shrink-0"
        >
          <Search size={16} />
        </button>

        {/* Product Tier Switcher */}
        <div className="relative" ref={tierRef}>
          <button
            type="button"
            onClick={() => setTierDropdownOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={tierDropdownOpen}
            aria-label={`Product tier: ${PRODUCT_TIERS[productTier].name}. Click to switch tier`}
            className="inline-flex items-center gap-1.5 h-8 rounded-lg px-2 sm:px-2.5 text-[11.5px] font-semibold bg-[#1B2436] text-white border border-[#24324B] shadow-[0_1px_2px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#24324B] hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.98] transition-[background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shrink-0"
          >
            <Layers size={13} className="text-[#F15A3B] shrink-0" />
            <span>{PRODUCT_TIERS[productTier].name}</span>
            <ChevronDown
              size={12}
              className={`text-slate-300 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                tierDropdownOpen ? 'rotate-180 text-white' : 'rotate-0'
              }`}
            />
          </button>

          {tierDropdownOpen && (
            <div
              role="menu"
              className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[min(18.5rem,calc(100vw-1rem))] rounded-xl border border-[#D8E2EC] bg-white py-1.5 shadow-[0_20px_44px_-12px_rgba(15,23,42,0.22)] z-30 animate-surface-in-right"
            >
              <div className="px-3.5 py-2 text-[11px] font-medium text-[#64748B] border-b border-[#F1F5F9]">
                Switch product tier
              </div>
              {PRODUCT_TIER_LIST.map((tierId) => {
                const meta = PRODUCT_TIERS[tierId];
                const active = productTier === tierId;
                return (
                  <button
                    key={tierId}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectTier(tierId);
                      setTierDropdownOpen(false);
                    }}
                    className={`flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                      active ? 'bg-[#F8FAFC]' : 'hover:bg-[#F5F8FC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#0F172A]">
                        {meta.name}{' '}
                        <span className="font-normal text-[#64748B]">· {meta.tagline}</span>
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                        {meta.audience}
                      </div>
                    </div>
                    {active && <Check size={14} className="text-[#E03616] shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* eTIMS Sandbox / Live Mode Control (Enterprise only) */}
        {productTier === 'ENTERPRISE' && (
          <button
            type="button"
            onClick={onToggleSandbox}
            className={`inline-flex items-center gap-1.5 h-8 rounded-lg px-2 sm:px-2.5 text-[11.5px] font-medium transition-all cursor-pointer shrink-0 border ${
              isSandbox
                ? 'bg-[#F8FAFC] text-[#334155] border-[#D8E2EC] hover:bg-[#EDF2F7]'
                : 'bg-[#E03616]/[0.08] text-[#C42B0F] border-[#E03616]/25 hover:bg-[#E03616]/[0.12]'
            }`}
            title="Click to switch eTIMS Sandbox / Live Environment status"
            aria-label={isSandbox ? 'eTIMS Sandbox Mode active' : 'eTIMS Live Production active'}
          >
            {isSandbox ? (
              <>
                <ShieldAlert size={13} className="text-[#475569] shrink-0" />
                <span className="sm:hidden">SBX</span>
                <span className="hidden sm:inline lg:hidden">Sandbox</span>
                <span className="hidden lg:inline">eTIMS Sandbox</span>
              </>
            ) : (
              <>
                <ShieldCheck size={13} className="text-[#E03616] shrink-0" />
                <span className="sm:hidden">Live</span>
                <span className="hidden sm:inline lg:hidden">eTIMS Live</span>
                <span className="hidden lg:inline">eTIMS Production</span>
              </>
            )}
          </button>
        )}

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotificationsOpen((v) => !v)}
            aria-expanded={notificationsOpen}
            aria-label={`System notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer"
            title="Notifications"
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#E03616] text-white text-[9px] font-mono font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[min(22rem,calc(100vw-1rem))] rounded-2xl border border-[#D8E2EC] bg-white shadow-[0_20px_44px_-12px_rgba(15,23,42,0.22)] z-30 overflow-hidden animate-surface-in-right">
              <div className="flex items-center justify-between border-b border-[#EEF2F6] px-4 py-3 bg-[#F8FAFC]">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#0F172A]">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="text-[11px] text-[#E03616] font-semibold tabular-nums">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {onClearNotifications && notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearNotifications}
                    className="text-[11.5px] font-medium text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#F1F5F9] max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#64748B]">No notifications</div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (onNotificationClick && n.linkHref) {
                          onNotificationClick(n.linkHref);
                          setNotificationsOpen(false);
                        }
                      }}
                      className={`w-full px-4 py-3 text-left hover:bg-[#F5F8FC] transition-colors cursor-pointer ${
                        !n.read ? 'bg-[#F8FAFC]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold text-[#0F172A] truncate">
                          {n.title}
                        </span>
                        <span className="text-[10.5px] text-[#8393A7] font-mono shrink-0">
                          {n.timestamp}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] text-[#64748B] leading-snug">{n.message}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile & Role Switcher */}
        <button
          type="button"
          onClick={onOpenRoleSwitcher}
          aria-label={`Switch active user role (currently ${ROLE_METADATA[currentUser.role]?.label || currentUser.role})`}
          className="flex items-center gap-2.5 border-l border-[#E6ECF2] pl-2.5 sm:pl-3.5 py-1 text-left hover:bg-[#F8FAFC] rounded-lg pr-1.5 h-10 transition-colors cursor-pointer group shrink-0"
          title="Switch active role (12 RBAC profiles)"
        >
          <div className="h-8 w-8 rounded-full bg-[#1B2436] text-white flex items-center justify-center font-semibold text-xs shrink-0 ring-2 ring-[#E6ECF2]">
            {currentUser.avatarInitials}
          </div>
          <div className="hidden lg:block text-left text-xs">
            <div className="font-semibold text-[#0F172A] leading-tight">
              {currentUser.fullName.split(' ')[0]}
            </div>
            <div className="text-[11px] text-[#64748B] flex items-center gap-1 leading-tight mt-0.5">
              <span className="truncate max-w-[130px]">
                {ROLE_METADATA[currentUser.role]?.label || currentUser.role}
              </span>
              <RefreshCw
                size={10}
                className="text-[#8393A7] group-hover:text-[#E03616] group-hover:rotate-180 transition-all duration-300 shrink-0"
              />
            </div>
          </div>
        </button>
      </div>
    </header>
  );
}
