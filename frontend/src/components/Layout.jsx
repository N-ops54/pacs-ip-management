import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';

const ADMIN_META = {
  '/dashboard': { section: 'Workspace', label: 'Dashboard', title: 'PACS IP Overview' },
  '/modalities': { section: 'Workspace', label: 'Modalities', title: 'Modality Inventory' },
  '/ip-validation': { section: 'Administration', label: 'IP Validation', title: 'IP Validation Center' },
  '/reference-data': { section: 'Administration', label: 'Reference Data', title: 'PACS Reference Data' },
  '/settings': { section: 'Account', label: 'Settings', title: 'Portal Settings' },
};

const USER_META = {
  '/dashboard': { section: 'Workspace', label: 'Dashboard', title: 'Registration Dashboard' },
  '/modalities': { section: 'Workspace', label: 'Modalities / IP Submission', title: 'Modality IP Submission' },
  '/settings': { section: 'Account', label: 'Settings', title: 'Portal Settings' },
};

export default function Layout({ user, onLogout, onRefresh, refreshing, toasts, onDismissToast, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isAdmin = user.role === 'ADMIN';
  const metaMap = isAdmin ? ADMIN_META : USER_META;
  const meta = metaMap[location.pathname] || metaMap['/dashboard'];

  const closeDrawer = () => setMobileOpen(false);
  const initial = (user.username || 'U').slice(0, 1).toUpperCase();

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop${mobileOpen ? ' open' : ''}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <aside className={`sidebar${mobileOpen ? ' open' : ''}`} aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark small">
            <Activity size={19} />
          </div>
          <div>
            <b>Shadow PACS</b>
            <span>IP MANAGEMENT</span>
          </div>
          <button
            type="button"
            className="icon-btn sidebar-close"
            onClick={closeDrawer}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="side-group" aria-label="Workspace">
          <div className="side-label">Workspace</div>
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            onClick={closeDrawer}
          >
            <LayoutDashboard size={17} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink
            to="/modalities"
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            onClick={closeDrawer}
          >
            <Server size={17} />
            <span>{isAdmin ? 'Modalities' : 'IP Submission'}</span>
          </NavLink>
        </nav>

        {isAdmin && (
          <nav className="side-group" aria-label="Administration">
            <div className="side-label">Administration</div>
            <NavLink
              to="/ip-validation"
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              onClick={closeDrawer}
            >
              <ShieldCheck size={17} />
              <span>IP Validation</span>
            </NavLink>
            <NavLink
              to="/reference-data"
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              onClick={closeDrawer}
            >
              <Database size={17} />
              <span>Reference Data</span>
            </NavLink>
          </nav>
        )}

        <div className="sidebar-bottom">
          <nav className="side-group" aria-label="Account">
            <NavLink
              to="/settings"
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              onClick={closeDrawer}
            >
              <Settings size={17} />
              <span>Settings</span>
            </NavLink>
          </nav>

          <div className="profile-card">
            <div className="avatar">{initial}</div>
            <div className="profile-meta">
              <b>{user.username}</b>
              <span>{user.role}</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={onLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn menu-toggle"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <div className="breadcrumb">
                {meta.section} / <b>{meta.label}</b>
              </div>
              <h2>{meta.title}</h2>
            </div>
          </div>

          <div className="top-actions">
            <span className="role-pill">{isAdmin ? 'ADMIN ACCESS' : 'USER ACCESS'}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw size={17} className={refreshing ? 'spin' : ''} />
            </button>
            <div className="avatar" title={`${user.username} (${user.role})`}>
              {initial}
            </div>
          </div>
        </header>

        {children}

        <footer>
          PACS IP MANAGEMENT <span>•</span> GOLDEN NEON ENTERPRISE PORTAL
        </footer>
      </main>

      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>
              {t.type === 'error' ? <XCircle size={18} /> : <CheckCircle2 size={18} />}
              <span>{t.message}</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onDismissToast(t.id)}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
