import React, { useMemo, useState } from 'react';
import { Loader2, RefreshCw, Save, Search, ShieldCheck } from 'lucide-react';
import { isValidIPv4 } from '../api.js';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatusBadge,
} from '../components/StatusBadge.jsx';

export default function UserModalitiesPage({
  rows,
  loading,
  error,
  onRefresh,
  onSaveIp,
  onCheckDuplicates,
}) {
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState({});
  const [locationDrafts, setLocationDrafts] = useState({});
  const [draftDuplicateFlags, setDraftDuplicateFlags] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? rows.filter((r) =>
          [r.ae_title, r.device_name, r.description]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : rows;
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function handleSave(row) {
    if (saving[row.id]) return;
    const raw = (drafts[row.id] ?? row.submitted_ip ?? '').trim();
    if (!isValidIPv4(raw)) {
      setFieldErrors((prev) => ({
        ...prev,
        [row.id]: 'Enter a valid IPv4 address (e.g. 172.25.36.41)',
      }));
      return;
    }

    setFieldErrors((prev) => ({ ...prev, [row.id]: '' }));
    setSaving((prev) => ({ ...prev, [row.id]: true }));
    try {
      const check = await onCheckDuplicates(row.id, raw);
      const flags = check.duplicate_flags || {};
      setDraftDuplicateFlags((prev) => ({ ...prev, [row.id]: flags }));
      const duplicateLabels = Object.entries(flags)
        .filter(([, value]) => value === 'DUPLICATE')
        .map(([key]) => key.replaceAll('_', ' '));
      if (duplicateLabels.length && !window.confirm(`Duplicate warning: ${duplicateLabels.join(', ')}. Save this IP anyway?`)) return;
      await onSaveIp(row.id, raw, locationDrafts[row.id] ?? row.location ?? '', row.ae_title);
    } catch (error) {
      setFieldErrors((prev) => ({ ...prev, [row.id]: error.message || 'Unable to check or save submission' }));
    } finally {
      setSaving((prev) => ({ ...prev, [row.id]: false }));
    }
  }

  if (loading && rows.length === 0) return <LoadingState text="Loading modalities…" />;
  if (error && rows.length === 0) return <ErrorState message={error} onRetry={onRefresh} />;

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">IP Submission</p>
          <h1>Register / Update Machine IP</h1>
          <p className="muted">
            AE Title, description, and device name are read-only. Enter a valid IPv4 address and optional location to save.
          </p>
        </div>
        <div className="head-actions">
          <span className="user-tip">
            <ShieldCheck size={15} /> IP address and Location are editable
          </span>
          <button type="button" className="btn-secondary" onClick={onRefresh}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </section>

      <section className="panel panel-gold">
        <div className="panel-head">
          <div>
            <h3>Available Modalities</h3>
            <p className="muted">Search by AE Title or Device Name</p>
          </div>
          <div className="search-box">
            <Search size={15} />
            <input
              placeholder="Search AE Title or device…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search modalities"
            />
          </div>
        </div>

        {paged.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="table-scroll">
            <table className="responsive-cards">
              <thead>
                <tr>
                  <th>AE Title</th>
                  <th>Description</th>
                  <th>Device Name</th>
                  <th>IP Address</th>
                  <th>Location</th>
                  <th>Duplicate Warnings</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((r) => {
                  const val = drafts[r.id] ?? r.submitted_ip ?? '';
                  const err = fieldErrors[r.id];
                  const isBusy = Boolean(saving[r.id]);
                  const hasSubmitted = r.submission_status === 'SUBMITTED';
                  const flags = {
                    ae_title_duplicate: r.ae_title_duplicate,
                    pacs_ip_duplicate: r.pacs_ip_duplicate,
                    submitted_ip_duplicate: r.submitted_ip_duplicate,
                    cross_reference_ip_conflict: r.cross_reference_ip_conflict,
                    ...draftDuplicateFlags[r.id],
                  };

                  return (
                    <tr key={r.id}>
                      <td className="strong" data-label="AE Title">{r.ae_title}</td>
                      <td className="description" data-label="Description">{r.description || '—'}</td>
                      <td data-label="Device Name">{r.device_name}</td>
                      <td data-label="IP Address">
                        <div className="ip-cell">
                          <input
                            className={`ip-input${err ? ' invalid' : ''}`}
                            placeholder="e.g. 172.25.36.41"
                            value={val}
                            onChange={(e) => {
                              setDrafts((prev) => ({ ...prev, [r.id]: e.target.value }));
                              if (err) {
                                setFieldErrors((prev) => ({ ...prev, [r.id]: '' }));
                              }
                            }}
                            onBlur={(e) => {
                              const ip = e.target.value.trim();
                              if (!isValidIPv4(ip)) return;
                              onCheckDuplicates(r.id, ip)
                                .then((result) => setDraftDuplicateFlags((prev) => ({ ...prev, [r.id]: result.duplicate_flags })))
                                .catch(() => {});
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSave(r);
                            }}
                            aria-label={`IP address for ${r.ae_title}`}
                          />
                          {err && <span className="field-error">{err}</span>}
                        </div>
                      </td>
                      <td data-label="Location">
                        <input
                          className="location-input"
                          type="text"
                          maxLength={255}
                          placeholder="Enter location"
                          value={locationDrafts[r.id] ?? r.location ?? ''}
                          onChange={(e) => setLocationDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          aria-label={`Location for ${r.ae_title}`}
                        />
                      </td>
                      <td data-label="Duplicate Warnings">
                        <div className="duplicate-warning-list">
                          {Object.entries(flags).filter(([, value]) => value === 'DUPLICATE').map(([key]) => (
                            <span key={key} className="duplicate-warning" title={`Duplicate ${key.replaceAll('_', ' ')}`}>
                              {key.replaceAll('_', ' ')}
                            </span>
                          ))}
                          {!Object.values(flags).some((value) => value === 'DUPLICATE') && <span className="muted">No duplicate warnings</span>}
                        </div>
                      </td>
                      <td data-label="Status">
                        <StatusBadge value={hasSubmitted ? 'SUBMITTED' : 'PENDING'} />
                      </td>
                      <td data-label="Action">
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          disabled={isBusy || !val.trim()}
                          onClick={() => handleSave(r)}
                        >
                          {isBusy ? (
                            <>
                              <Loader2 size={14} className="spin" /> Saving…
                            </>
                          ) : (
                            <>
                              <Save size={14} /> {hasSubmitted ? 'Update IP' : 'Submit IP'}
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
