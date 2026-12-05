'use client';

import { useEffect, useRef, useState } from 'react';
import { BRANCHES, type ProfileIdentity, type ProfileUpdate } from '@tattva/contracts';

const field = 'mt-1 w-full min-h-11 rounded-lg border border-line-strong bg-surface-2 px-3 text-sm text-fg';

/** Bottom sheet on phones, centred dialog on wider screens. */
export function EditProfileSheet({
  identity,
  onSave,
  onClose,
}: {
  identity: ProfileIdentity;
  onSave: (update: ProfileUpdate) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(identity.name);
  const [college, setCollege] = useState(identity.college ?? '');
  const [branch, setBranch] = useState<string>(identity.branch ?? '');
  const [semester, setSemester] = useState(identity.semester ? String(identity.semester) : '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFailed(false);
    try {
      await onSave({
        displayName: name.trim(),
        college: college.trim(),
        branch: (branch || null) as ProfileUpdate['branch'],
        semester: semester ? Number(semester) : null,
      });
      onClose();
    } catch (error) {
      console.warn('Could not save the profile', error);
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="edit-profile-title"
      className="m-0 mx-auto mt-auto w-full max-w-md rounded-t-2xl border border-line bg-surface-1 p-5 text-fg backdrop:bg-black/50 sm:m-auto sm:rounded-2xl"
    >
      <form onSubmit={submit} className="space-y-3">
        <h2 id="edit-profile-title" className="font-display text-lg font-semibold">
          Edit profile
        </h2>
        <label className="block text-xs text-fg-muted">
          Display name
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} />
        </label>
        <label className="block text-xs text-fg-muted">
          College
          <input className={field} value={college} onChange={(e) => setCollege(e.target.value)} maxLength={100} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-fg-muted">
            Branch
            <select className={field} value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">Select</option>
              {BRANCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-fg-muted">
            Semester
            <select className={field} value={semester} onChange={(e) => setSemester(e.target.value)}>
              <option value="">Select</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        {failed && (
          <p role="alert" className="text-sm text-fg-body">
            Couldn&apos;t save your changes. Try again.
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg px-4 text-sm text-fg-muted hover:text-fg cursor-pointer">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-lg bg-gold px-5 text-sm font-semibold text-gold-ink hover:bg-gold-hover disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
