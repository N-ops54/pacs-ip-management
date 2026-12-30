import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Database, RefreshCw, Search } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
} from '../components/StatusBadge.jsx';

export default function ReferenceDataPage({ rows, loading, error, onRefresh }) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('ae_title');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  function toggleSort(key) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  }

  const processed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? rows.filter((r) =>
          [r.ae_title, r.device_name, r.description, r.pacs_ip, r.port]
            .filter((v) => v !== null && v !== undefined)
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : rows;

    return [...list].sort((a, b) => {
      const av = a[sortKey] ?? '';
      const bv = b[sortKey] ?? '';
      if (sortKey === 'port') {
        const diff = (Number(av) || 0) - (Number(bv) || 0);
        return sortDir === 'asc' ? diff : -diff;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, search, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processed.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = processed.slice((safePage - 1) * pageSize, safePage * pageSize);

  const renderSort = (label, key) => (
    <th className="sortable" onClick={() => toggleSort(key)}>
      <span className="th-inner">
        {label}
        <ArrowUpDown size={12} className={sortKey === key ? 'gold-text' : ''} />
      </span>
    </th>
  );

  if (loading && rows.length === 0) return <LoadingState text="Loading reference data…" />;
  if (error && rows.length === 0) return <ErrorState message={error} onRetry={onRefresh} />;

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">Administration · Restricted</p>
          <h1>Reference Data</h1>
          <p className="muted">
            Authoritative PACS modality records imported from Excel. Visible to ADMIN only.
          </p>
        </div>
        <div className="head-actions">
          <span className="user-tip">
            <Database size={15} /> {rows.length} reference records
          </span>
          <button type="button" className="btn-secondary" onClick={onRefresh}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>PACS Reference Mapping</h3>
            <p className="muted">Read-only reference IP and port definitions</p>
          </div>
          <div className="search-box">
            <Search size={15} />
            <input
              placeholder="Search reference data…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search reference data"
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
                  {renderSort('AE Title', 'ae_title')}
                  {renderSort('Device Name', 'device_name')}
                  {renderSort('Description', 'description')}
                  {renderSort('PACS IP', 'pacs_ip')}
                  {renderSort('Port', 'port')}
                </tr>
              </thead>
              <tbody>
                {paged.map((r) => (
                  <tr key={r.id}>
                    <td className="strong">{r.ae_title}</td>
                    <td>{r.device_name}</td>
                    <td className="description">{r.description || '—'}</td>
                    <td className="mono gold-text">{r.pacs_ip}</td>
                    <td className="mono">{r.port ?? '—'}</td>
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
