import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  RefreshCw,
  Search,
} from 'lucide-react';
import { formatDateTime } from '../api.js';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatCard,
  StatusBadge,
} from '../components/StatusBadge.jsx';

export default function IpValidationPage({ stats, rows, loading, error, onRefresh }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.validation_status !== statusFilter) return false;
      if (!q) return true;
      return [r.ae_title, r.device_name, r.pacs_ip, r.submitted_ip, r.submitted_by]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  if (loading && rows.length === 0) return <LoadingState text="Loading validation status…" />;
  if (error && rows.length === 0) return <ErrorState message={error} onRetry={onRefresh} />;

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>IP Validation</h1>
          <p className="muted">
            Compare PACS reference IP addresses with user-submitted machine IPs.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onRefresh}>
          <RefreshCw size={15} /> Refresh
        </button>
      </section>

      <section className="stat-grid cols-3">
        <StatCard
          label="MATCH"
          value={stats.matched}
          tone="green"
          icon={<CheckCircle2 />}
          hint="Click to filter matched records"
          onClick={() => {
            setStatusFilter('MATCH');
            setPage(1);
          }}
        />
        <StatCard
          label="MISMATCH"
          value={stats.mismatched}
          tone="red"
          icon={<CircleAlert />}
          hint="Click to filter mismatches"
          onClick={() => {
            setStatusFilter('MISMATCH');
            setPage(1);
          }}
        />
        <StatCard
          label="PENDING"
          value={stats.pending}
          tone="gold"
          icon={<Clock />}
          hint="Click to filter pending items"
          onClick={() => {
            setStatusFilter('PENDING');
            setPage(1);
          }}
        />
      </section>

      <section className="panel panel-gold">
        <div className="panel-head">
          <div className="chip-group" role="group" aria-label="Validation filter">
            {['ALL', 'MISMATCH', 'PENDING', 'MATCH'].map((s) => (
              <button
                key={s}
                type="button"
                className={`chip${statusFilter === s ? ' active' : ''}`}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="search-box">
            <Search size={15} />
            <input
              placeholder="Search AE Title, device, IP, user…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search validation records"
            />
          </div>
        </div>

        {paged.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>AE Title</th>
                  <th>Device Name</th>
                  <th>PACS Reference IP</th>
                  <th>User Submitted IP</th>
                  <th>Validation Status</th>
                  <th>Submitted By</th>
                  <th>Last Updated</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((r) => (
                  <tr
                    key={r.id}
                    className={
                      r.validation_status === 'MATCH'
                        ? 'match-row'
                        : r.validation_status === 'MISMATCH'
                          ? 'mismatch-row'
                          : 'pending-row'
                    }
                  >
                    <td className="strong">{r.ae_title}</td>
                    <td>{r.device_name}</td>
                    <td className="mono">{r.pacs_ip}</td>
                    <td className="mono">{r.submitted_ip || '—'}</td>
                    <td>
                      <StatusBadge value={r.validation_status} />
                    </td>
                    <td>{r.submitted_by || '—'}</td>
                    <td className="mono">
                      {formatDateTime(r.submission_updated_at || r.submitted_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={safePage}
          pageSize={pageSize}
          total={filtered.length}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </section>
    </>
  );
}
