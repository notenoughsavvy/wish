import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import Auth from './Auth.jsx'
import ChatApp from './ChatApp.jsx'
import LandingPage from './Landing.jsx'
import './MobileAppExperience.css'

const hasLandingQuery = () => new URLSearchParams(window.location.search).get('landing') === '1'

function MainstreamOpeningAnimation() {
  return <main className="mainstream-opening" role="status" aria-label="Opening Mainstream">
    <div className="mainstream-opening-mark"><img src="/mainstream-mark.svg" alt="" /></div>
    <div className="mainstream-opening-rings"><i /><i /><i /></div>
    <strong>Mainstream</strong>
    <small>Your little universe</small>
  </main>
}

export default function App() {
  const isNativeApp = Capacitor.isNativePlatform()
  const [authMode, setAuthMode] = useState(null)
  const [landingMode, setLandingMode] = useState(hasLandingQuery)
  const [showOpening, setShowOpening] = useState(isNativeApp)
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

  useEffect(() => {
    if (!isNativeApp) return undefined
    const timer = window.setTimeout(() => setShowOpening(false), 1450)
    return () => window.clearTimeout(timer)
  }, [isNativeApp])

  useEffect(() => {
    if (!isNativeApp) return undefined
    document.documentElement.classList.add('native-mainstream-app')
    return () => document.documentElement.classList.remove('native-mainstream-app')
  }, [isNativeApp])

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

  if (showOpening) return <MainstreamOpeningAnimation />

  if (user && landingMode && !isNativeApp) {
    return <LandingPage onSignIn={openApp} onGetStarted={openApp} />
  }

  if (!user) {
    if (authMode || isNativeApp) return <Auth onLogin={handleLogin} initialMode={authMode || 'login'} onBack={isNativeApp ? undefined : () => setAuthMode(null)} />
    return <LandingPage onSignIn={() => setAuthMode('login')} onGetStarted={() => setAuthMode('register')} />
  }

  return <ChatApp user={user} onLogout={handleLogout} />
}
