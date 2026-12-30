import React, { useState } from 'react';
import { Activity, Loader2 } from 'lucide-react';
import { request } from '../api.js';

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const data = await request('/api/auth/login', null, {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      onLogin({ token: data.token, user: data.user });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-wrap">
      <div className="login-card">
        <div className="brand-mark">
          <Activity size={22} />
        </div>
        <p className="eyebrow">Hospital Imaging Infrastructure</p>
        <h1>PACS IP Portal</h1>
        <p className="muted">Sign in to access modality IP management.</p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="login-username">
            Username
            <input
              id="login-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="Enter username"
              required
            />
          </label>
          <label htmlFor="login-password">
            Password
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Enter password"
              required
            />
          </label>
          {error && <p className="error-text" role="alert">{error}</p>}
          <button type="submit" className="btn-primary full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 size={16} className="spin" /> Signing in…
              </>
            ) : (
              'Sign in'
            )}
          </button>
        </form>

        <p className="tiny muted">
          Access and permissions are enforced by your assigned database role.
        </p>
      </div>
    </main>
  );
}
