import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  hideClose?: boolean;
  children: React.ReactNode;
}

/**
 * Accessible modal using the native HTML <dialog> API (showModal / Escape / backdrop click).
 * Strictly opaque solid Warm Premium styling.
 */
export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidth,
  hideClose = false,
  children,
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className="sf-dialog"
      style={maxWidth ? { maxWidth } : undefined}
      onCancel={(e) => {
        if (hideClose) e.preventDefault();
        else onClose();
      }}
      onClick={(e) => {
        if (!hideClose && e.target === ref.current) onClose();
      }}
      aria-labelledby="sf-modal-title"
    >
      <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] rounded-t-[7px]">
        <div className="min-w-0">
          <h2 id="sf-modal-title" className="text-base font-semibold text-[var(--text-primary)]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
          )}
        </div>
        {!hideClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
    </dialog>
  );
};
