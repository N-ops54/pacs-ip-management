import React, { useMemo, useState } from 'react';
import { ArrowUpDown, History, RefreshCw, Search, X } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatusBadge,
} from '../components/StatusBadge.jsx';

export default function ModalitiesPage({ rows, loading, error, onRefresh, onLoadHistory }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [duplicateFilter, setDuplicateFilter] = useState('ALL');
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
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

  async function openHistory(row) {
    setHistory({ ae_title: row.ae_title, rows: [], error: '' });
    setHistoryLoading(true);
    try {
      const result = await onLoadHistory(row.id);
      setHistory({ ae_title: row.ae_title, rows: result.history || [], error: '' });
    } catch (loadError) {
      setHistory({ ae_title: row.ae_title, rows: [], error: loadError.message || 'Unable to load history' });
    } finally {
      setHistoryLoading(false);
    }
  }

  const processed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.validation_status !== statusFilter) return false;
      const duplicateFlags = [r.ae_title_duplicate, r.pacs_ip_duplicate, r.submitted_ip_duplicate, r.cross_reference_ip_conflict];
      if (duplicateFilter === 'ANY' && !duplicateFlags.includes('DUPLICATE')) return false;
      if (duplicateFilter === 'AE_TITLE' && r.ae_title_duplicate !== 'DUPLICATE') return false;
      if (duplicateFilter === 'IP' && !duplicateFlags.slice(1).includes('DUPLICATE')) return false;
      if (!q) return true;
      return [r.ae_title, r.device_name, r.description, r.pacs_ip, r.submitted_ip, r.location]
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
  }, [rows, search, statusFilter, duplicateFilter, sortKey, sortDir]);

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
          <select className="filter-select" value={duplicateFilter} onChange={(e) => { setDuplicateFilter(e.target.value); setPage(1); }} aria-label="Filter duplicate records">
            <option value="ALL">All duplicate states</option>
            <option value="ANY">Any duplicate</option>
            <option value="AE_TITLE">Duplicate AE_TITLE</option>
            <option value="IP">Duplicate IP</option>
          </select>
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
                  {renderSort('Location', 'location')}
                  {renderSort('AE_TITLE Duplicate', 'ae_title_duplicate')}
                  {renderSort('PACS IP Duplicate', 'pacs_ip_duplicate')}
                  {renderSort('Submitted IP Duplicate', 'submitted_ip_duplicate')}
                  {renderSort('Cross Reference Conflict', 'cross_reference_ip_conflict')}
                  {renderSort('Port', 'port')}
                  {renderSort('Validation Status', 'validation_status')}
                  <th>History</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((r, idx) => (
                  <tr
                    key={r.id}
                    className={`${[
                      r.validation_status === 'MATCH'
                        ? 'match-row'
                        : r.validation_status === 'MISMATCH'
                          ? 'mismatch-row'
                          : 'pending-row'
                    ].join(' ')} ${[r.ae_title_duplicate, r.pacs_ip_duplicate, r.submitted_ip_duplicate, r.cross_reference_ip_conflict].includes('DUPLICATE') ? 'duplicate-row' : ''}`}
                  >
                    <td className="mono">{(safePage - 1) * pageSize + idx + 1}</td>
                    <td className="strong">{r.ae_title}</td>
                    <td>{r.device_name}</td>
                    <td className="description">{r.description || '—'}</td>
                    <td className="mono">{r.pacs_ip}</td>
                    <td className="mono">{r.submitted_ip || '—'}</td>
                    <td>{r.location || 'Not Provided'}</td>
                    <td><StatusBadge value={r.ae_title_duplicate} title={`AE_TITLE duplicate status: ${r.ae_title_duplicate}`} /></td>
                    <td><StatusBadge value={r.pacs_ip_duplicate} title={`PACS IP duplicate status: ${r.pacs_ip_duplicate}`} /></td>
                    <td><StatusBadge value={r.submitted_ip_duplicate} title={`Submitted IP duplicate status: ${r.submitted_ip_duplicate}`} /></td>
                    <td><StatusBadge value={r.cross_reference_ip_conflict} title={`Cross-reference status: ${r.cross_reference_ip_conflict}`} /></td>
                    <td className="mono">{r.port ?? '—'}</td>
                    <td>
                      <StatusBadge value={r.validation_status} />
                    </td>
                    <td><button type="button" className="btn-secondary btn-sm" onClick={() => openHistory(r)}><History size={14} /> View</button></td>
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
      {history && <div className="modal-backdrop" role="presentation" onClick={() => setHistory(null)}><section className="history-dialog panel" role="dialog" aria-modal="true" aria-label={`Submission history for ${history.ae_title}`} onClick={(e) => e.stopPropagation()}><div className="panel-head"><h3>Submission History · {history.ae_title}</h3><button type="button" className="icon-btn" onClick={() => setHistory(null)} aria-label="Close history"><X size={17} /></button></div>{historyLoading ? <p className="panel-body muted">Loading history…</p> : history.rows.length ? <div className="table-scroll"><table><thead><tr><th>IP Address</th><th>Location</th><th>Submitted By</th><th>Action</th><th>Date</th></tr></thead><tbody>{history.rows.map((entry) => <tr key={entry.id}><td className="mono">{entry.submitted_ip}</td><td>{entry.location || 'Not Provided'}</td><td>{entry.submitted_by}</td><td>{entry.action}</td><td>{new Date(entry.created_at).toLocaleString()}</td></tr>)}</tbody></table></div> : <p className="panel-body muted">No submission history.</p>}</section></div>}
    </>
  );
}
