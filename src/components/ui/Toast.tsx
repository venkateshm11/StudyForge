import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Award, Info, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  const toneStyles = {
    neutral: { border: 'border-[var(--border-strong)]', icon: <Info className="h-4 w-4 text-[var(--text-secondary)] shrink-0" /> },
    success: { border: 'border-[#5F9A76]', icon: <CheckCircle2 className="h-4 w-4 text-[#8AC4A0] shrink-0" /> },
    warning: { border: 'border-[#C9914C]', icon: <AlertTriangle className="h-4 w-4 text-[#DEB173] shrink-0" /> },
    danger: { border: 'border-[#B85C5C]', icon: <XCircle className="h-4 w-4 text-[#E09A9A] shrink-0" /> },
    gold: { border: 'border-[#D9A65B]', icon: <Award className="h-4 w-4 text-[#D9A65B] shrink-0" /> },
  };

  return (
    <div
      className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const s = toneStyles[t.tone];
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 bg-[#22252A] border ${s.border} rounded-[6px] px-3.5 py-3 animate-sf-fade-in`}
          >
            <div className="mt-0.5">{s.icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#F3F0E9]">{t.title}</p>
              {t.description && (
                <p className="text-xs text-[#A7A9AF] mt-0.5">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-[#767A84] hover:text-[#F3F0E9] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
