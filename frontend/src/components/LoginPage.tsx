import React, { useState } from 'react';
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

  return (
    <div className="login-page">
      <div className="login-grid" />

      {/* Animated corner brackets */}
      <div style={{
        position: 'absolute', top: '20%', left: '20%', width: '30px', height: '30px',
        borderTop: '2px solid rgba(0,255,128,0.3)', borderLeft: '2px solid rgba(0,255,128,0.3)'
      }} />
      <div style={{
        position: 'absolute', top: '20%', right: '20%', width: '30px', height: '30px',
        borderTop: '2px solid rgba(0,255,128,0.3)', borderRight: '2px solid rgba(0,255,128,0.3)'
      }} />
      <div style={{
        position: 'absolute', bottom: '20%', left: '20%', width: '30px', height: '30px',
        borderBottom: '2px solid rgba(0,255,128,0.3)', borderLeft: '2px solid rgba(0,255,128,0.3)'
      }} />
      <div style={{
        position: 'absolute', bottom: '20%', right: '20%', width: '30px', height: '30px',
        borderBottom: '2px solid rgba(0,255,128,0.3)', borderRight: '2px solid rgba(0,255,128,0.3)'
      }} />

      <div className="login-card">
        <div className="login-logo">
          <span className="login-logo-text">TRINETRA</span>
          <span className="login-logo-sub">AI Airspace Command Platform</span>
          <div style={{
            width: '60px', height: '2px',
            background: 'linear-gradient(90deg, transparent, #00ff80, transparent)',
            margin: '12px auto 0'
          }} />
        </div>

        <form className="login-form" onSubmit={handleSubmit} id="login-form">
          <div className="form-group">
            <label className="form-label" htmlFor="username-input">Operator ID</label>
            <input
              id="username-input"
              className="form-input"
              type="text"
              placeholder="Enter operator ID..."
              value={username}
              onChange={e => setUsername(e.target.value)}
              required
              autoComplete="off"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password-input">Access Code</label>
            <input
              id="password-input"
              className="form-input"
              type="password"
              placeholder="Enter access code..."
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>

          {!isLogin && (
            <div className="form-group">
              <label className="form-label" htmlFor="role-select">Access Level</label>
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
            {loading ? 'AUTHENTICATING...' : (isLogin ? 'ACCESS SYSTEM' : 'REGISTER OPERATOR')}
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
          >
            {isLogin ? 'Register new operator →' : '← Back to login'}
          </button>
        </form>

        <div style={{
          marginTop: '20px',
          textAlign: 'center',
          fontFamily: 'var(--font-mono)',
          fontSize: '9px',
          color: 'var(--color-text-dim)',
          letterSpacing: '1px'
        }}>
          CLASSIFIED // OPERATION TRINETRA // RESTRICTED ACCESS
        </div>
      </div>
    </div>
  );
};
