import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Search,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { formatRelative } from '../api.js';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatCard,
  StatusBadge,
} from '../components/StatusBadge.jsx';

export default function UserDashboard({ rows, loading, error, onRefresh }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const submittedCount = useMemo(() => rows.filter((r) => r.submitted_ip).length, [rows]);
  const pendingCount = rows.length - submittedCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) =>
        q
          ? [r.ae_title, r.device_name, r.description]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q)
          : true
      )
      .slice(0, 8);
  }, [rows, search]);

  if (loading && rows.length === 0) return <LoadingState text="Loading modalities…" />;
  if (error && rows.length === 0) return <ErrorState message={error} onRetry={onRefresh} />;

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">User Portal</p>
          <h1>Modality IP Registration</h1>
          <p className="muted">
            Track your modality IP submissions. PACS reference details remain hidden.
          </p>
        </div>
        <div className="head-actions">
          <span className="user-tip">
            <ShieldCheck size={15} /> Reference IPs are protected
          </span>
          <button
            type="button"
            className="btn-primary"
            onClick={() => navigate('/modalities')}
          >
            Submit / Update IPs <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <section className="stat-grid cols-3">
        <StatCard
          label="Total Modalities"
          value={rows.length}
          tone="gold"
          icon={<Server />}
          hint="Available for IP entry"
          onClick={() => navigate('/modalities')}
        />
        <StatCard
          label="Submitted"
          value={submittedCount}
          tone="green"
          icon={<CheckCircle2 />}
          hint="IP address recorded"
          onClick={() => navigate('/modalities')}
        />
        <StatCard
          label="Pending Entry"
          value={pendingCount}
          tone="gold"
          icon={<Clock />}
          hint="Awaiting IP address"
          onClick={() => navigate('/modalities')}
        />
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Quick Overview</h3>
            <p className="muted">Search by AE Title or Device Name</p>
          </div>
          <div className="search-box">
            <Search size={15} />
            <input
              placeholder="Search AE Title or device…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search modalities"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>AE Title</th>
                  <th>Device Name</th>
                  <th>Description</th>
                  <th>Submitted IP</th>
                  <th>Submission Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="strong">{r.ae_title}</td>
                    <td>{r.device_name}</td>
                    <td className="description">{r.description || '—'}</td>
                    <td className="mono">{r.submitted_ip || '—'}</td>
                    <td>
                      <StatusBadge value={r.submitted_ip ? 'SUBMITTED' : 'PENDING'} />
                    </td>
                    <td className="mono">{formatRelative(r.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-foot">
          <span>
            Showing <b>{filtered.length}</b> of <b>{rows.length}</b> modalities
          </span>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => navigate('/modalities')}
          >
            Open IP Submission Form <ArrowRight size={14} />
          </button>
        </div>
      </section>
    </>
  );
}
