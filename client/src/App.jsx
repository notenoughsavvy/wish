import { useState } from 'react'
import Auth from './Auth.jsx'
import ChatApp from './ChatApp.jsx'
import LandingPage from './Landing.jsx'

const hasLandingQuery = () => new URLSearchParams(window.location.search).get('landing') === '1'

export default function App() {
  const [authMode, setAuthMode] = useState(null)
  const [landingMode, setLandingMode] = useState(hasLandingQuery)
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('wishUser')
    const token = localStorage.getItem('wishToken')

    if (!savedUser || !token) {
      return null
    }

    try {
      return JSON.parse(savedUser)
    } catch {
      localStorage.removeItem('wishUser')
      localStorage.removeItem('wishToken')
      return null
    }
  })

  const openApp = () => {
    const url = new URL(window.location.href)
    url.searchParams.delete('landing')
    window.history.replaceState({}, '', url)
    setLandingMode(false)
    setAuthMode(null)
  }

  const handleLogin = (userData) => {
    setUser(userData)
    openApp()
  }

  const handleLogout = () => {
    localStorage.removeItem('wishUser')
    localStorage.removeItem('wishToken')
    setUser(null)
  }

  if (user && landingMode) {
    return <LandingPage onSignIn={openApp} onGetStarted={openApp} />
  }

  if (!user) {
    if (authMode) return <Auth onLogin={handleLogin} initialMode={authMode} onBack={() => setAuthMode(null)} />
    return <LandingPage onSignIn={() => setAuthMode('login')} onGetStarted={() => setAuthMode('register')} />
  }

  return (
    <ChatApp
      user={user}
      onLogout={handleLogout}
    />
  )
}