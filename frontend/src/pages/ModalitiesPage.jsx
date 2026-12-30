import React, { useMemo, useState } from 'react';
import { ArrowUpDown, RefreshCw, Search } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatusBadge,
} from '../components/StatusBadge.jsx';

export default function ModalitiesPage({ rows, loading, error, onRefresh }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState('ae_title');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  }

  const processed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.validation_status !== statusFilter) return false;
      if (!q) return true;
      return [r.ae_title, r.device_name, r.description, r.pacs_ip, r.submitted_ip]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      const av = a[sortKey] ?? '';
      const bv = b[sortKey] ?? '';
      if (sortKey === 'port' || sortKey === 'source_serial_no') {
        const diff = (Number(av) || 0) - (Number(bv) || 0);
        return sortDir === 'asc' ? diff : -diff;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, search, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processed.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = processed.slice((safePage - 1) * pageSize, safePage * pageSize);

  const renderSort = (label, key) => (
    <th
      className="sortable"
      onClick={() => toggleSort(key)}
      title={`Sort by ${label}`}
    >
      <span className="th-inner">
        {label}
        <ArrowUpDown
          size={12}
          className={sortKey === key ? 'gold-text' : ''}
        />
      </span>
    </th>
  );

  if (loading && rows.length === 0) return <LoadingState text="Loading modalities…" />;
  if (error && rows.length === 0) return <ErrorState message={error} onRetry={onRefresh} />;

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1>All Modalities</h1>
          <p className="muted">
            Complete modality dataset imported from PACS reference with live submission status.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onRefresh}>
          <RefreshCw size={15} /> Refresh
        </button>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div className="chip-group" role="group" aria-label="Filter by status">
            {['ALL', 'MATCH', 'MISMATCH', 'PENDING'].map((s) => (
              <button
                key={s}
                type="button"
                className={`chip${statusFilter === s ? ' active' : ''}`}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
              >
                {s === 'ALL' ? `All (${rows.length})` : s}
              </button>
            ))}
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
              aria-label="Search by AE Title or device name"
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
                  <th>S.No</th>
                  {renderSort('AE Title', 'ae_title')}
                  {renderSort('Device Name', 'device_name')}
                  {renderSort('Description', 'description')}
                  {renderSort('PACS IP', 'pacs_ip')}
                  {renderSort('User Submitted IP', 'submitted_ip')}
                  {renderSort('Port', 'port')}
                  {renderSort('Validation Status', 'validation_status')}
                </tr>
              </thead>
              <tbody>
                {paged.map((r, idx) => (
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
                    <td className="mono">{(safePage - 1) * pageSize + idx + 1}</td>
                    <td className="strong">{r.ae_title}</td>
                    <td>{r.device_name}</td>
                    <td className="description">{r.description || '—'}</td>
                    <td className="mono">{r.pacs_ip}</td>
                    <td className="mono">{r.submitted_ip || '—'}</td>
                    <td className="mono">{r.port ?? '—'}</td>
                    <td>
                      <StatusBadge value={r.validation_status} />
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
          total={processed.length}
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
