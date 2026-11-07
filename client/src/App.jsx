
import { useState } from 'react'
import Auth from './Auth.jsx'
import ChatApp from './ChatApp.jsx'

export default function App() {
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

  const handleLogin = (userData) => {
    setUser(userData)
  }

  const handleLogout = () => {
    localStorage.removeItem('wishUser')
    localStorage.removeItem('wishToken')
    setUser(null)
  }

  if (!user) {
    return <Auth onLogin={handleLogin} />
  }

  return (
    <ChatApp
      user={user}
      onLogout={handleLogout}
    />
  )
}
