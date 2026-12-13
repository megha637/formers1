import { LogOut, MapPin } from 'lucide-react';
import type { Profile } from '../types/database';

export type ActiveTab =
  | 'marketplace'
  | 'buyer_orders'
  | 'farmer_crops'
  | 'farmer_add'
  | 'farmer_orders';

interface NavbarProps {
  profile: Profile;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onSignOut: () => void;
}

export function Navbar({ profile, activeTab, onTabChange, onSignOut }: NavbarProps) {
  const isFarmer = profile.role === 'farmer';

  const navItems: { id: ActiveTab; label: string }[] = isFarmer
    ? [
        { id: 'farmer_crops', label: 'My Crops' },
        { id: 'farmer_add', label: 'Add Crop' },
        { id: 'farmer_orders', label: 'Incoming Orders' },
      ]
    : [
        { id: 'marketplace', label: 'Marketplace' },
        { id: 'buyer_orders', label: 'My Orders' },
      ];

  const locationSummary = [profile.village, profile.district, profile.pincode]
    .filter(Boolean)
    .join(', ');

  return (
    <header className="sticky top-0 z-30 border-b border-[#E3E1D8] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => onTabChange(isFarmer ? 'farmer_crops' : 'marketplace')}
          className="font-display text-lg font-semibold tracking-tight text-[#1A4D2E] whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A4D2E]"
        >
          Local Farmer Market
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A4D2E] ${
                  active
                    ? 'text-[#1A4D2E] font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#1A4D2E]'
                    : 'text-[#525E53] hover:text-[#1C241D]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: User role + location summary and Sign Out action */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#525E53] max-w-[260px]">
            <span className="font-semibold text-[#1A4D2E] whitespace-nowrap shrink-0">
              {isFarmer ? 'Farmer' : 'Buyer'}
            </span>
            <span aria-hidden="true">·</span>
            <MapPin className="h-3.5 w-3.5 text-[#6D7A6E] shrink-0" aria-hidden="true" />
            <span className="truncate">{locationSummary || profile.state}</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#1C241D] transition-colors hover:bg-[#F3F1EA] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A4D2E]"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <div className="flex md:hidden items-center justify-between gap-2 border-t border-[#ECEAE2] px-4 py-2 bg-[#F8F7F3] overflow-x-auto">
        <div className="flex items-center gap-3">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#1A4D2E] text-white'
                    : 'text-[#525E53] hover:bg-[#EAE7DD]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-medium text-[#525E53] truncate max-w-[140px]">
          {isFarmer ? 'Farmer' : 'Buyer'} · {profile.pincode}
        </span>
      </div>
    </header>
  );
}
