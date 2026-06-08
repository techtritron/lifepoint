import Link from "next/link";
import React from "react";

const toolbarBaseStyle: React.CSSProperties = {
  boxSizing: "border-box",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  height: 38,
  minHeight: 38,
  padding: "0 12px",
  margin: 0,
  borderRadius: 8,
  border: "2px solid #1e293b",
  backgroundColor: "#1e293b",
  color: "#ffffff",
  cursor: "pointer",
  textDecoration: "none",
  flexShrink: 0,
  lineHeight: 1,
  fontSize: 13,
  fontWeight: 600,
  whiteSpace: "nowrap",
};

const toolbarActiveStyle: React.CSSProperties = {
  ...toolbarBaseStyle,
  backgroundColor: "#0d9488",
  borderColor: "#0d9488",
  color: "#ffffff",
};

const cardBaseStyle: React.CSSProperties = {
  boxSizing: "border-box",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 34,
  height: 34,
  minWidth: 34,
  minHeight: 34,
  padding: 0,
  margin: 0,
  borderRadius: 6,
  border: "1px solid #1e293b",
  backgroundColor: "#1e293b",
  color: "#ffffff",
  cursor: "pointer",
  textDecoration: "none",
  lineHeight: 1,
};

function iconColor(active?: boolean, card?: boolean) {
  if (card || active) return "#ffffff";
  return "#ffffff";
}

function SvgGrid({ color }: { color: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" stroke={color} strokeWidth="2" />
      <rect x="14" y="3" width="7" height="7" rx="1" stroke={color} strokeWidth="2" />
      <rect x="3" y="14" width="7" height="7" rx="1" stroke={color} strokeWidth="2" />
      <rect x="14" y="14" width="7" height="7" rx="1" stroke={color} strokeWidth="2" />
    </svg>
  );
}

function SvgList({ color }: { color: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function SvgRefresh({ color }: { color: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 11a8.1 8.1 0 0 0-15.5-2m-.5-4v4h4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SvgEye({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" stroke={color} strokeWidth="2" />
      <circle cx="12" cy="12" r="3" stroke={color} strokeWidth="2" />
    </svg>
  );
}

function SvgEdit({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SvgTrash({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PatientToolbarLink({
  href,
  active,
  label,
  icon,
}: {
  href: string;
  active?: boolean;
  label: string;
  icon: "grid" | "list";
}) {
  const color = iconColor(active);
  const style = active ? toolbarActiveStyle : toolbarBaseStyle;
  return (
    <Link href={href} className={active ? "lp-icon-toolbar-btn is-active" : "lp-icon-toolbar-btn"} style={style} aria-label={label} title={label}>
      {icon === "grid" ? <SvgGrid color={color} /> : <SvgList color={color} />}
      <span className="lp-icon-toolbar-label">{icon === "grid" ? "Grid" : "List"}</span>
    </Link>
  );
}

export function PatientToolbarButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label: string;
}) {
  const color = iconColor(false);
  return (
    <button type="button" className="lp-icon-toolbar-btn" style={toolbarBaseStyle} onClick={onClick} aria-label={label} title={label}>
      <SvgRefresh color={color} />
      <span className="lp-icon-toolbar-label">Refresh</span>
    </button>
  );
}

export function PatientCardLink({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: "eye" | "edit";
}) {
  return (
    <Link href={href} className="lp-icon-card-btn" style={cardBaseStyle} aria-label={label} title={label}>
      {icon === "eye" ? <SvgEye color="#ffffff" /> : <SvgEdit color="#ffffff" />}
    </Link>
  );
}

export function PatientCardButton({
  onClick,
  label,
  modalTarget,
}: {
  onClick: () => void;
  label: string;
  modalTarget?: string;
}) {
  return (
    <button
      type="button"
      className="lp-icon-card-btn"
      style={cardBaseStyle}
      onClick={onClick}
      aria-label={label}
      title={label}
      data-bs-toggle={modalTarget ? "modal" : undefined}
      data-bs-target={modalTarget}
    >
      <SvgTrash color="#ffffff" />
    </button>
  );
}
