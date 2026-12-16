import React, { useState } from 'react';
import { Shield, Terminal } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../services/apiService';

export const LoginPage: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('COMMANDER');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { setAuth } = useAuthStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = isLogin
        ? await authApi.login(username, password)
        : await authApi.register(username, password, role);
      setAuth(response);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Authentication failed. Check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const response = await authApi.login('commander-01', 'demo-session');
      setAuth(response);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-grid" />

      <div className="login-card">
        <div className="login-logo">
          <div style={{
            width: 44, height: 44, borderRadius: 8, margin: '0 auto 14px',
            background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8'
          }}>
            <Shield size={22} />
          </div>
          <span className="login-logo-text">TRINETRA</span>
          <span className="login-logo-sub">Airspace Surveillance &amp; C4ISR Platform</span>
        </div>

        <form className="login-form" onSubmit={handleSubmit} id="login-form">
          <div className="form-group">
            <label className="form-label" htmlFor="username-input">Operator ID</label>
            <input
              id="username-input"
              className="form-input"
              type="text"
              placeholder="e.g. commander-01"
              value={username}
              onChange={e => setUsername(e.target.value)}
              required
              autoComplete="off"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password-input">Access Token / Password</label>
            <input
              id="password-input"
              className="form-input"
              type="password"
              placeholder="Enter credentials..."
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>

          {!isLogin && (
            <div className="form-group">
              <label className="form-label" htmlFor="role-select">RBAC Role</label>
              <select
                id="role-select"
                className="form-select"
                value={role}
                onChange={e => setRole(e.target.value)}
              >
                <option value="COMMANDER">COMMANDER</option>
                <option value="PILOT">PILOT</option>
                <option value="ANALYST">ANALYST</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
          )}

          {error && <div className="error-message">{error}</div>}

          <button
            id="auth-submit-btn"
            className="btn-primary"
            type="submit"
            disabled={loading}
          >
            {loading ? 'Authenticating...' : (isLogin ? 'Sign In' : 'Register Operator')}
          </button>

          <button
            type="button"
            className="btn-demo"
            onClick={handleDemoLogin}
            disabled={loading}
          >
            <Terminal size={14} />
            Quick Demo Access (Commander)
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
          >
            {isLogin ? 'Register new operator' : 'Back to sign in'}
          </button>
        </form>

        <div style={{
          marginTop: '18px',
          paddingTop: '14px',
          borderTop: '1px solid rgba(148, 163, 184, 0.12)',
          textAlign: 'center',
          fontFamily: 'var(--font-mono)',
          fontSize: '9px',
          color: 'var(--color-text-dim)',
          letterSpacing: '1px'
        }}>
          TRINETRA C4ISR // CLIENT SIMULATION &amp; TELEMETRY CONSOLE
        </div>
      </div>
    </div>
  );
};
