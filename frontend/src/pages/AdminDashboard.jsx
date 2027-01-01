import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Clock,
  RefreshCw,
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

export default function AdminDashboard({
  stats,
  rows,
  loading,
  error,
  onRefresh,
}) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const total = stats.total || 0;
  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);

  const recentSubmissions = useMemo(() => {
    return [...rows]
      .filter((r) => r.submitted_ip && (r.submission_updated_at || r.submitted_at))
      .sort(
        (a, b) =>
          new Date(b.submission_updated_at || b.submitted_at) -
          new Date(a.submission_updated_at || a.submitted_at)
      )
      .slice(0, 6);
  }, [rows]);

  const overviewRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => statusFilter === 'ALL' || r.validation_status === statusFilter)
      .filter((r) =>
        q
          ? [r.ae_title, r.device_name, r.description, r.pacs_ip, r.submitted_ip]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q)
          : true
      )
      .slice(0, 8);
  }, [rows, search, statusFilter]);

  if (loading && rows.length === 0) {
    return <LoadingState text="Loading dashboard metrics…" />;
  }

  if (error && rows.length === 0) {
    return <ErrorState message={error} onRetry={onRefresh} />;
  }

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">System Status</p>
          <h1>Modality Network Health</h1>
          <p className="muted">
            Monitor live PACS reference mappings against user-submitted machine IPs.
          </p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn-secondary" onClick={onRefresh}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => navigate('/modalities')}
          >
            <Server size={15} /> Modalities
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => navigate('/ip-validation')}
          >
            <ShieldCheck size={15} /> IP Validation
          </button>
        </div>
      </section>

      <section className="stat-grid">
        <StatCard
          label="Total Modalities"
          value={stats.total}
          tone="gold"
          icon={<Server />}
          hint="Registered PACS endpoints"
          onClick={() => navigate('/modalities')}
        />
        <StatCard
          label="Matched IPs"
          value={stats.matched}
          tone="green"
          icon={<CheckCircle2 />}
          hint={`${pct(stats.matched)}% verified`}
          onClick={() => navigate('/ip-validation')}
        />
        <StatCard
          label="Mismatched IPs"
          value={stats.mismatched}
          tone="red"
          icon={<CircleAlert />}
          hint={`${pct(stats.mismatched)}% require review`}
          onClick={() => navigate('/ip-validation')}
        />
        <StatCard
          label="Pending Submissions"
          value={stats.pending}
          tone="gold"
          icon={<Clock />}
          hint={`${pct(stats.pending)}% awaiting IP`}
          onClick={() => navigate('/ip-validation')}
        />
        <StatCard
          label="Duplicate AE_TITLE"
          value={stats.duplicate_ae_title || 0}
          tone="red"
          icon={<CircleAlert />}
          hint="Affected modality records"
          onClick={() => navigate('/modalities')}
        />
        <StatCard
          label="Duplicate IP Addresses"
          value={stats.duplicate_ip_address || 0}
          tone="red"
          icon={<CircleAlert />}
          hint="PACS, submitted, or cross-reference conflicts"
          onClick={() => navigate('/modalities')}
        />
      </section>

      <div className="dashboard-grid">
        <section className="panel panel-gold">
          <div className="panel-head">
            <div>
              <h3>Validation Summary</h3>
              <p className="muted">Live breakdown across all modalities</p>
            </div>
            <Activity size={17} className="gold-text" />
          </div>
          <div className="panel-body">
            <div className="summary-bars">
              <div>
                <div className="summary-row-head">
                  <span className="green-text">Matched</span>
                  <span className="mono">
                    {stats.matched} / {total} ({pct(stats.matched)}%)
                  </span>
                </div>
                <div className="summary-bar-track">
                  <div
                    className="summary-bar-fill green"
                    style={{ width: `${pct(stats.matched)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="summary-row-head">
                  <span className="red-text">Mismatched</span>
                  <span className="mono">
                    {stats.mismatched} / {total} ({pct(stats.mismatched)}%)
                  </span>
                </div>
                <div className="summary-bar-track">
                  <div
                    className="summary-bar-fill red"
                    style={{ width: `${pct(stats.mismatched)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="summary-row-head">
                  <span className="gold-text">Pending Submission</span>
                  <span className="mono">
                    {stats.pending} / {total} ({pct(stats.pending)}%)
                  </span>
                </div>
                <div className="summary-bar-track">
                  <div
                    className="summary-bar-fill gold"
                    style={{ width: `${pct(stats.pending)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Recent Activity</h3>
              <p className="muted">Latest user IP submissions</p>
            </div>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => navigate('/ip-validation')}
            >
              View all <ArrowRight size={14} />
            </button>
          </div>
          <div className="panel-body">
            {recentSubmissions.length === 0 ? (
              <EmptyState
                title="No recent submissions"
                subtitle="Submissions will appear here as users enter machine IPs."
              />
            ) : (
              <div className="activity-list">
                {recentSubmissions.map((r) => (
                  <div key={r.id} className="activity-item">
                    <div className="activity-main">
                      <b>{r.ae_title}</b>
                      <span>
                        {r.device_name} · Submitted by {r.submitted_by || 'user'}
                      </span>
                    </div>
                    <div className="activity-meta">
                      <StatusBadge value={r.validation_status} />
                      <small>{formatRelative(r.submission_updated_at || r.submitted_at)}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Modality IP Overview</h3>
            <p className="muted">Quick view of PACS vs user-submitted IP records</p>
          </div>
          <div className="toolbar">
            <div className="search-box">
              <Search size={15} />
              <input
                placeholder="Search AE Title, device, IP…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search modalities"
              />
            </div>
            <select
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by validation status"
            >
              <option value="ALL">All Statuses</option>
              <option value="MATCH">MATCH</option>
              <option value="MISMATCH">MISMATCH</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>
        </div>

        {overviewRows.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>AE Title</th>
                  <th>Device Name</th>
                  <th>PACS IP</th>
                  <th>User Submitted IP</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {overviewRows.map((r) => (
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-foot">
          <span>
            Showing top <b>{overviewRows.length}</b> of <b>{rows.length}</b> modalities
          </span>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => navigate('/modalities')}
          >
            Open full dataset <ArrowRight size={14} />
          </button>
        </div>
      </section>
    </>
  );
}
