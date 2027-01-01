import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { request } from './api.js';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import ModalitiesPage from './pages/ModalitiesPage.jsx';
import IpValidationPage from './pages/IpValidationPage.jsx';
import ReferenceDataPage from './pages/ReferenceDataPage.jsx';
import UserDashboard from './pages/UserDashboard.jsx';
import UserModalitiesPage from './pages/UserModalitiesPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pacs_session') || 'null');
    } catch {
      return null;
    }
  });
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({ total: 0, matched: 0, mismatched: 0, pending: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message, type = 'success') => {
      const id = ++toastId.current;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('pacs_session');
    setSession(null);
    setRows([]);
    setStats({ total: 0, matched: 0, mismatched: 0, pending: 0 });
    setError('');
  }, []);

  const handleLogin = useCallback(
    (newSession) => {
      localStorage.setItem('pacs_session', JSON.stringify(newSession));
      setSession(newSession);
      pushToast(`Signed in as ${newSession.user.username}`, 'success');
    },
    [pushToast]
  );

  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    request('/api/auth/me', session.token)
      .then(({ user }) => {
        if (!active || user.role === session.user.role) return;
        const refreshed = { ...session, user };
        localStorage.setItem('pacs_session', JSON.stringify(refreshed));
        setSession(refreshed);
      })
      .catch(() => {
        if (active) logout();
      });
    return () => { active = false; };
  }, [session, logout]);

  const loadData = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      if (session.user.role === 'ADMIN') {
        const [dashData, modData] = await Promise.all([
          request('/api/admin/dashboard', session.token),
          request('/api/admin/modalities', session.token),
        ]);
        setStats(dashData);
        setRows(modData.modalities || []);
      } else {
        const data = await request('/api/user/modalities', session.token);
        setRows(data.modalities || []);
      }
    } catch (err) {
      setError(err.message);
      if (err.status === 401) {
        pushToast('Session expired. Please sign in again.', 'error');
        logout();
      } else {
        pushToast(err.message, 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [session, logout, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveIp = useCallback(
    async (id, ip, location, aeTitle) => {
      try {
        const saved = await request(`/api/user/modalities/${id}/ip`, session.token, {
          method: 'PUT',
          body: JSON.stringify({ ip, location }),
        });
        pushToast(`IP address and Location saved for ${aeTitle}.`, 'success');
        await loadData();
        return saved;
      } catch (err) {
        pushToast(err.message, 'error');
        if (err.status === 401) logout();
      }
    },
    [session, pushToast, loadData, logout]
  );

  const handleCheckDuplicates = useCallback((id, ip) => request(
    `/api/user/modalities/${id}/duplicate-check`, session.token, {
      method: 'POST',
      body: JSON.stringify({ ip }),
    }
  ), [session]);

  const handleLoadHistory = useCallback((id) => request(
    `/api/admin/modalities/${id}/history`, session.token
  ), [session]);

  if (!session) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const isAdmin = session.user.role === 'ADMIN';
  const isBme = session.user.role === 'BME';
  if (!isAdmin && !isBme) return <LoginPage onLogin={handleLogin} />;

  return (
    <Layout
      user={session.user}
      onLogout={logout}
      onRefresh={loadData}
      refreshing={loading}
      toasts={toasts}
      onDismissToast={dismissToast}
    >
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/dashboard"
          element={
            isAdmin ? (
              <AdminDashboard
                stats={stats}
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
              />
            ) : (
              <UserDashboard
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
              />
            )
          }
        />
        <Route
          path="/modalities"
          element={
            isAdmin ? (
              <ModalitiesPage
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
                onLoadHistory={handleLoadHistory}
              />
            ) : (
              <UserModalitiesPage
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
                onSaveIp={handleSaveIp}
                onCheckDuplicates={handleCheckDuplicates}
              />
            )
          }
        />
        <Route
          path="/ip-validation"
          element={
            isAdmin ? (
              <IpValidationPage
                stats={stats}
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
              />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />
        <Route
          path="/reference-data"
          element={
            isAdmin ? (
              <ReferenceDataPage
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
              />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />
        <Route
          path="/settings"
          element={<SettingsPage user={session.user} onLogout={logout} />}
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}
