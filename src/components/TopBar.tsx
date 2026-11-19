import React from 'react';
import { Download } from 'lucide-react';

export type StudioView = 'workbench' | 'touchui' | 'code' | 'deploy';

interface TopBarProps {
  activeView: StudioView;
  onSelectView: (view: StudioView) => void;
  onExportBundle: () => void;
}

const NAV_ITEMS: Array<{ id: StudioView; label: string }> = [
  { id: 'workbench', label: 'DSP Workbench' },
  { id: 'touchui', label: 'Touch UI & Q-Links' },
  { id: 'code', label: 'SDK Code & Export' },
  { id: 'deploy', label: 'Deploy Guide' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onSelectView,
  onExportBundle,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-[#242832] bg-[#0C0D10]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('workbench')}
          className="font-display text-lg font-bold tracking-tight text-[#F2F4F8] whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] rounded"
        >
          MPC Plugin Studio
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Primary studio sections"
          className="flex items-center gap-6 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] rounded ${
                  isActive
                    ? 'text-[#F2F4F8]'
                    : 'text-[#8D95A5] hover:text-[#D5DAE3]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#E12D39]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onExportBundle}
            className="inline-flex items-center gap-2 rounded-md bg-[#E12D39] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C9222D] active:translate-y-px whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export SDK Bundle</span>
          </button>
        </div>
      </div>
    </header>
  );
};
