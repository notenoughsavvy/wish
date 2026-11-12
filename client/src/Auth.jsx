
import { useState } from 'react'
import { apiFetch } from './apiFetch'
import './Auth.css'

const API_BASE = (import.meta.env.VITE_API_URL || 'https://wish-social-5ceg.onrender.com/api').replace(/\/+$/, '')
const API_URL = `${API_BASE}/auth`

export default function Auth({ onLogin, onBack, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const endpoint = mode === 'login' ? '/login' : '/register'

      const response = await apiFetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          email: email.trim().toLowerCase(),
          password,
        }),
      }, { retryNetwork: mode === 'login', timeoutMs: mode === 'login' ? 45000 : 20000 })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong.')
      }

      localStorage.setItem('wishToken', data.token)
      localStorage.setItem('wishUser', JSON.stringify(data.user))

      onLogin(data.user)
    } catch (err) {
      setError(err.message || 'Mainstream is temporarily unreachable. Check your connection and try again shortly.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />

      <section className="auth-card">
        {onBack && <button className="auth-back" type="button" onClick={onBack}>← Back to Mainstream</button>}
        <div className="auth-brand">
          <div className="auth-logo">M</div>
          <h1>Mainstream</h1>
          <p>Your little corner of connection.</p>
        </div>

        <div className="auth-heading">
          <h2>
            {mode === 'login'
              ? 'Welcome back!'
              : 'Create your account'}
          </h2>

          <p>
            {mode === 'login'
              ? 'Your people are just a message away.'
              : 'Start making your own space with Mainstream.'}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>Your name</span>

              <input
                type="text"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          )}

          <label className="auth-field">
            <span>Gmail address</span>

            <input
              type="email"
              placeholder="you@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="auth-field">
            <span>Mainstream password</span>

            <input
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </label>

          {error && (
            <div className="auth-error">
              {error}
            </div>
          )}

          <button
            className="auth-submit"
            type="submit"
            disabled={loading}
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Log in to Mainstream →'
                : 'Create my Mainstream account →'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login'
            ? "Don't have an account?"
            : 'Already have an account?'}

          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError('')
            }}
          >
            {mode === 'login' ? ' Sign up' : ' Log in'}
          </button>
        </div>

        <p className="auth-note">
          Made with a little love and a lot of Mainstream ♡
        </p>
      </section>
    </main>
  )
}
