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
    async (id, ip, aeTitle) => {
      try {
        await request(`/api/user/modalities/${id}/ip`, session.token, {
          method: 'PUT',
          body: JSON.stringify({ ip }),
        });
        pushToast(`IP address saved for ${aeTitle}.`, 'success');
        await loadData();
      } catch (err) {
        pushToast(err.message, 'error');
        if (err.status === 401) logout();
      }
    },
    [session, pushToast, loadData, logout]
  );

  if (!session) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const isAdmin = session.user.role === 'ADMIN';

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
              />
            ) : (
              <UserModalitiesPage
                rows={rows}
                loading={loading}
                error={error}
                onRefresh={loadData}
                onSaveIp={handleSaveIp}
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
