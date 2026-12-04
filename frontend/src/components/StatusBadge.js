"use client";

export function StatusBadge({ value }) {
  const label = (value || "").replace(/_/g, " ");
  return <span className={`badge badge-${value}`}>{label}</span>;
}
