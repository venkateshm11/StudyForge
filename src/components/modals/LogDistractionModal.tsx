import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button, FieldLabel, Input, Textarea } from '../ui/Primitives';
import { DISTRACTION_CATEGORIES } from '../../lib/constants';
import { useApp } from '../../context/AppContext';

export const LogDistractionModal: React.FC = () => {
  const { distractionModalOpen, setDistractionModalOpen, logDistraction } = useApp();
  const [category, setCategory] = useState<string>(DISTRACTION_CATEGORIES[0]);
  const [durationMinutes, setDurationMinutes] = useState<string>('10');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await logDistraction({
        category,
        durationMinutes: Math.max(0, Number(durationMinutes) || 0),
        note,
      });
      setNote('');
      setDurationMinutes('10');
      setDistractionModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={distractionModalOpen}
      onClose={() => setDistractionModalOpen(false)}
      title="Log Distraction"
      subtitle="Record interruptions honestly in seconds. No blame, pure data."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <FieldLabel>Category</FieldLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DISTRACTION_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`text-left px-3 py-2.5 text-xs font-medium rounded-[5px] border transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#3B3124] border-[#D9A65B] text-[#F3F0E9]'
                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="dist-duration">Estimated Minutes Lost</FieldLabel>
          <Input
            id="dist-duration"
            type="number"
            min={0}
            max={720}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            required
          />
        </div>

        <div>
          <FieldLabel htmlFor="dist-note">Optional Note (trigger / context)</FieldLabel>
          <Textarea
            id="dist-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Checked phone after Quant mock section"
            rows={2}
          />
        </div>

        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          Note: As a web PWA, STUDYFORGE logs and tracks distractions without claiming OS-level app/website blocking.
        </p>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="ghost" onClick={() => setDistractionModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Record Distraction
          </Button>
        </div>
      </form>
    </Modal>
  );
};
