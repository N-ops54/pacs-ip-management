import React from 'react';
import { LogOut, ShieldCheck, User } from 'lucide-react';

export default function SettingsPage({ user, onLogout }) {
  const isAdmin = user.role === 'ADMIN';
  const initial = (user.username || 'U').slice(0, 1).toUpperCase();

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">Account</p>
          <h1>Settings</h1>
          <p className="muted">Review your account details and active session.</p>
        </div>
      </section>

      <div className="settings-grid">
        <section className="panel panel-gold">
          <div className="panel-head">
            <div>
              <h3>Account Information</h3>
              <p className="muted">Authenticated portal identity</p>
            </div>
            <User size={18} className="gold-text" />
          </div>
          <div className="panel-body">
            <div className="settings-profile-head">
              <div className="avatar lg">{initial}</div>
              <div>
                <h3>{user.username}</h3>
                <span className="role-pill">{user.role}</span>
              </div>
            </div>
            <div className="info-list">
              <div className="info-row">
                <span>Username</span>
                <b>{user.username}</b>
              </div>
              <div className="info-row">
                <span>Assigned Role</span>
                <b className="gold-text">{user.role}</b>
              </div>
              <div className="info-row">
                <span>User ID</span>
                <b className="mono">{user.id ?? '—'}</b>
              </div>
              <div className="info-row">
                <span>Session Status</span>
                <b className="green-text">Active</b>
              </div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Access Scope & Session</h3>
              <p className="muted">Permissions enforced by the backend API</p>
            </div>
            <ShieldCheck size={18} className="gold-text" />
          </div>
          <div className="panel-body">
            <div className="info-list">
              <div className="info-row">
                <span>Role Permissions</span>
                <b>{isAdmin ? 'Full Audit & Reference' : 'Modality IP Submission'}</b>
              </div>
              <div className="info-row">
                <span>PACS Reference Visibility</span>
                <b>{isAdmin ? 'Allowed' : 'Restricted'}</b>
              </div>
              <div className="info-row">
                <span>Authentication</span>
                <b>JWT Bearer Token</b>
              </div>
            </div>

            <div style={{ marginTop: 20 }}>
              <button type="button" className="btn-danger full" onClick={onLogout}>
                <LogOut size={16} /> Sign out of portal
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
