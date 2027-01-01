import React from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  RefreshCw,
} from 'lucide-react';

export function StatCard({ label, value, icon, tone = 'gold', hint, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`stat-card stat-${tone}${onClick ? ' stat-clickable' : ''}`}
      onClick={onClick}
    >
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className={`stat-icon ${tone}`}>{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </Tag>
  );
}

export function StatusBadge({ value, title }) {
  const v = String(value || 'PENDING').toUpperCase();
  const cls =
    v === 'MATCH' || v === 'SUBMITTED' || v === 'UNIQUE'
      ? 'green'
      : v === 'MISMATCH' || v === 'DUPLICATE' || v.startsWith('DUPLICATE_') || v === 'MULTIPLE_ISSUES'
        ? 'red'
        : 'gold';
  return (
    <span className={`status-badge ${cls}`} title={title}>
      <i />
      {v}
    </span>
  );
}

export function LoadingState({ text = 'Loading data…' }) {
  return (
    <div className="state-box">
      <Loader2 size={22} className="spin gold-text" />
      <span>{text}</span>
    </div>
  );
}

export function EmptyState({ title = 'No records found', subtitle = 'Try adjusting your search or filter.' }) {
  return (
    <div className="state-box">
      <Inbox size={24} className="muted-icon" />
      <b>{title}</b>
      <span>{subtitle}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-box state-error">
      <AlertTriangle size={24} />
      <b>Unable to load data</b>
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          <RefreshCw size={15} /> Retry
        </button>
      )}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);

  return (
    <div className="table-foot">
      <span>
        Showing <b>{start}</b>–<b>{end}</b> of <b>{total}</b> records
      </span>
      <div className="pagination-controls">
        {onPageSizeChange && (
          <label className="page-size-label">
            Rows
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className="icon-btn page-btn"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="page-indicator">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          className="icon-btn page-btn"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
