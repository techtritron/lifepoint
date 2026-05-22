'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';

export default function FertilityCollapseSection({
  title,
  subtitle,
  defaultOpen = true,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="card border-0 shadow-sm mb-3">
      <button
        type="button"
        className="card-header bg-white fw-semibold d-flex justify-content-between align-items-start w-100 border-0 text-start gap-2"
        onClick={() => setOpen(!open)}
      >
        <span>
          {title}
          {subtitle ? (
            <span className="d-block small text-muted fw-normal">{subtitle}</span>
          ) : null}
        </span>
        <span className="badge bg-light text-dark border">{open ? 'Expanded' : 'Collapsed'}</span>
      </button>
      {open ? <div className="card-body border-top">{children}</div> : null}
    </div>
  );
}
