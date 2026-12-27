import React from 'react';
import { Cloud, CloudOff, RefreshCw, AlertCircle, Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const SyncIndicator: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { syncState, pendingSyncCount, retrySync } = useApp();

  const meta = {
    online: { label: 'Online', color: 'text-[#8AC4A0]', dot: 'bg-[#5F9A76]', icon: Cloud },
    synced: { label: 'Synced', color: 'text-[#8AC4A0]', dot: 'bg-[#5F9A76]', icon: Check },
    syncing: { label: 'Synchronizing', color: 'text-[#D9A65B]', dot: 'bg-[#D9A65B]', icon: RefreshCw },
    offline: { label: 'Offline', color: 'text-[#DEB173]', dot: 'bg-[#C9914C]', icon: CloudOff },
    error: { label: 'Sync Failed', color: 'text-[#E09A9A]', dot: 'bg-[#B85C5C]', icon: AlertCircle },
  }[syncState];

  const Icon = meta.icon;

  return (
    <button
      type="button"
      onClick={() => retrySync()}
      title={pendingSyncCount > 0 ? `${pendingSyncCount} pending item(s). Click to retry sync.` : `Status: ${meta.label}. Click to sync.`}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-strong)] text-xs cursor-pointer transition-colors"
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${meta.color} ${syncState === 'syncing' ? 'animate-spin' : ''}`}
      />
      {!compact && <span className={`${meta.color} font-medium`}>{meta.label}</span>}
      {pendingSyncCount > 0 && (
        <span className="px-1.5 py-0.2 bg-[#362B1E] text-[#DEB173] rounded-[3px] text-[10px] font-mono tabular-nums">
          {pendingSyncCount}
        </span>
      )}
    </button>
  );
};
