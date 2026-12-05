'use client';

import React from 'react';
import revision from '../../data/javaRevision.json';

/** The one subject that has a revision sheet so far. */
export const REVISION_SUBJECT = 'reva-s3-oop-java';

/** The 30 viva/interview questions with short answers, grouped by unit. */
export const RevisionSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-fg">
    <button type="button" onClick={onClose} className="text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer">
      ← Back to Exams
    </button>
    <h1 className="font-display text-3xl">Java · Revision sheet</h1>
    {revision.units.map((title, unit) => (
      <section key={title} className="space-y-3">
        <h2 className="text-sm font-semibold text-fg-muted">{title}</h2>
        {revision.questions.map((item, n) =>
          item.unit !== unit + 1 ? null : (
            <article key={item.question} className="rounded-2xl border border-line bg-surface-2 p-4">
              <h3 className="text-sm font-semibold">
                {n + 1}. {item.question}
              </h3>
              <p className="mt-1 text-sm text-fg-body">{item.answer}</p>
              {item.killConfusion && (
                <p className="mt-2 rounded-lg border border-gold bg-surface-1 px-3 py-2 text-sm">
                  <strong>Kill Confusion:</strong> {item.killConfusion}
                </p>
              )}
            </article>
          ),
        )}
      </section>
    ))}
  </div>
);
