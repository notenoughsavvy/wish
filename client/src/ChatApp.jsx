import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import socket from './socket'
import useVoice from './useVoice'
import VoicePanel from './VoicePanel'
import ThemeCustomizer from './ThemeCustomizer'
import { messageThemes, defaultMessageTheme } from './messageThemes'
import CursorTrail from './CursorTrail'
import CalendarView from './CalendarView'
import GamingAnalysis from './GamingAnalysis'
import MessageWidgets from './MessageWidgets'
import { apiFetch } from './apiFetch'
import { MessageCircle, Users, Mic2, CalendarDays, Gamepad2, Bell, Plus, Smile, Paperclip, Send, ArrowLeft, Phone, Video, MoreHorizontal } from 'lucide-react'
import './App.css'
import './Dribbble.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
const API_ORIGIN = API.replace(/\/api\/?$/, '')
const EmojiPicker = lazy(() => import('emoji-picker-react'))
const MESSAGE_FONT_STYLES = {
  default: {},
  serif: { fontFamily: 'Georgia, "Times New Roman", serif' },
  mono: { fontFamily: 'Consolas, "Courier New", monospace' },
  cursive: { fontFamily: 'cursive' },
  italic: { fontStyle: 'italic' },
}

class ThemePickerBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return <aside className="wish-theme-picker" role="alert"><div className="wish-theme-picker-heading"><div><span>THEME PICKER</span><h3>Could not load themes</h3></div><button aria-label="Close theme settings" onClick={this.props.onClose}>×</button></div><p>Close the theme panel and try again. Your chat is still available.</p><button onClick={() => this.setState({ failed: false })}>Try again</button></aside>
    }
    return this.props.children
  }
}

function Avatar({ person, className = '' }) {
  const [failedImage, setFailedImage] = useState('')
  const image = person?.avatar
    ? person.avatar.startsWith('http')
      ? person.avatar
      : `${API_ORIGIN}${person.avatar}`
    : ''

  return image && failedImage !== image ? (
    <img className={`wish-avatar ${className}`} src={image} alt="" onError={() => setFailedImage(image)} />
  ) : (
    <span className={`wish-avatar wish-avatar-fallback ${className}`}>
      {person?.name?.charAt(0)?.toUpperCase() || 'W'}
    </span>
  )
}

function conversationId(firstId, secondId) {
  return [firstId, secondId].sort().join(':')
}

function WallpaperLayer({ src, motion }) {
  return (
    <div className={`wish-wallpaper-stack ${motion ? 'motion' : ''}`} aria-hidden="true">
      <img key={src} src={src} className="visible" alt="" />
    </div>
  )
}

export default function ChatApp({ user, onLogout }) {
  const token = localStorage.getItem('wishToken')
  const themeUserKey = user?._id || user?.id || 'default'
  const [profile, setProfile] = useState(user || {})
  const [friends, setFriends] = useState([])
  const [unreadCounts, setUnreadCounts] = useState({})
  const [onlineIds, setOnlineIds] = useState(() => new Set())
  const [requests, setRequests] = useState([])
  const [sentRequests, setSentRequests] = useState([])
  const [activeView, setActiveView] = useState('messages')
  const [messageTheme, setMessageTheme] = useState(() => {
    const storedTheme = localStorage.getItem(`wishMessageTheme:${themeUserKey}`)
    return messageThemes.some((item) => item.id === storedTheme) ? storedTheme : defaultMessageTheme
  })
  const [wallpaperSelection, setWallpaperSelection] = useState(() => {
    const stored = localStorage.getItem(`wishWallpaperSelection:${themeUserKey}`)
    const savedTheme = messageThemes.find((item) => item.id === localStorage.getItem(`wishMessageTheme:${themeUserKey}`))
      || messageThemes.find((item) => item.id === defaultMessageTheme)
      || messageThemes[0]
    return savedTheme.wallpaperVariants.some((variant) => variant.id === stored)
      ? stored
      : savedTheme.wallpaperVariants[0].id
  })
  const [wallpaperImageOverride, setWallpaperImageOverride] = useState(() => localStorage.getItem(`wishWallpaperImage:${themeUserKey}`) || '')
  const [ambientMotion, setAmbientMotion] = useState(() => localStorage.getItem(`wishThemeMotion:${themeUserKey}`) !== 'false')
  const [cursorTrail, setCursorTrail] = useState(() => localStorage.getItem(`wishCursorTrail:${themeUserKey}`) === 'true')
  const [cursorEffect, setCursorEffect] = useState(() => localStorage.getItem(`wishCursorEffect:${themeUserKey}`) || 'sparkle')
  const [showThemePicker, setShowThemePicker] = useState(false)
  const [selectedFriend, setSelectedFriend] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [messageFontStyle, setMessageFontStyle] = useState('default')
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false)
  const [gifPickerOpen, setGifPickerOpen] = useState(false)
  const [gifQuery, setGifQuery] = useState('')
  const [gifResults, setGifResults] = useState([])
  const [gifLoading, setGifLoading] = useState(false)
  const [gifError, setGifError] = useState('')
  const [pendingAttachment, setPendingAttachment] = useState(null)
  const [recordingAudio, setRecordingAudio] = useState(false)
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [socketConnected, setSocketConnected] = useState(false)
  const [chatReady, setChatReady] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user?.name || '')
  const [bio, setBio] = useState(user?.bio || '')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [notifications, setNotifications] = useState([])
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [messageToasts, setMessageToasts] = useState([])
  const [calendarTargetEventId, setCalendarTargetEventId] = useState('')
  const messagesEndRef = useRef(null)
  const appRef = useRef(null)
  const notificationWrapRef = useRef(null)
  const friendsRef = useRef(friends)
  const attachmentInputRef = useRef(null)
  const audioRecorderRef = useRef(null)
  const remoteAudioRefs = useRef(new Map())
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false)

  useEffect(() => { friendsRef.current = friends }, [friends])

  // Dismiss the notification popover when the user taps anywhere outside it.
  useEffect(() => {
    if (!notificationOpen) return undefined
    const dismissOnOutsidePointer = (event) => {
      if (!notificationWrapRef.current?.contains(event.target)) setNotificationOpen(false)
    }
    const dismissOnEscape = (event) => {
      if (event.key === 'Escape') setNotificationOpen(false)
    }
    document.addEventListener('pointerdown', dismissOnOutsidePointer)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOnOutsidePointer)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [notificationOpen])

  useEffect(() => {
    if (!gifPickerOpen) return undefined
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setGifLoading(true)
      setGifError('')
      const params = new URLSearchParams({ limit: '24' })
      if (gifQuery.trim()) params.set('q', gifQuery.trim().slice(0, 80))
      try {
        const response = await fetch(`${API}/gifs?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.message || 'GIF search is unavailable right now.')
        setGifResults(Array.isArray(data.data) ? data.data : [])
      } catch (searchError) {
        if (searchError.name !== 'AbortError') {
          setGifResults([])
          setGifError(searchError.message || 'GIF search is unavailable right now.')
        }
      } finally {
        if (!controller.signal.aborted) setGifLoading(false)
      }
    }, gifQuery.trim() ? 300 : 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [gifPickerOpen, gifQuery, token])

  useEffect(() => () => {
    if (audioRecorderRef.current?.state === 'recording') audioRecorderRef.current.stop()
  }, [])

  const myId = profile._id || profile.id
  const activeConversationRef = useRef(null)
  const currentUserIdRef = useRef(myId)
  const voice = useVoice(myId)

  function resumeRemoteAudio() {
    const players = [...remoteAudioRefs.current.values()]
    Promise.all(players.map((player) => player.play().catch(() => false)))
      .then((results) => setAudioPlaybackBlocked(results.some((result) => result === false)))
  }
  const pendingTargetIds = useMemo(
    () => new Set(sentRequests.map((request) => request.to?._id)),
    [sentRequests]
  )

  useEffect(() => {
    if (!messageToasts.length) return undefined
    const timer = window.setTimeout(() => setMessageToasts([]), 6500)
    return () => window.clearTimeout(timer)
  }, [messageToasts])
  const friendIds = useMemo(() => new Set(friends.map((friend) => friend._id)), [friends])

  useEffect(() => {
    activeConversationRef.current = activeView === 'messages' ? selectedFriend?._id || null : null
    currentUserIdRef.current = myId
  }, [activeView, selectedFriend?._id, myId])

  const api = useCallback(async (path, options = {}) => {
    const isForm = options.body instanceof FormData
    const response = await apiFetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.message || `The server returned HTTP ${response.status}. Restart the backend if it was recently updated.`)
    return data
  }, [token])

  async function loadPeople() {
    const [profileData, friendsData, requestsData, sentData, unreadData, notificationData] = await Promise.all([
      api('/users/me'),
      api('/users/friends'),
      api('/users/friends/requests'),
      api('/users/friends/requests/sent'),
      api('/messages/unread'),
      api('/notifications'),
    ])
    const userData = profileData.user || profileData
    setProfile(userData)
    setName(userData.name || '')
    setBio(userData.bio || '')
    setFriends(friendsData.friends || [])
    setUnreadCounts(unreadData.counts || {})
    setRequests(requestsData.requests || [])
    setSentRequests(sentData.requests || [])
    setNotifications(notificationData.notifications || [])
    localStorage.setItem('wishUser', JSON.stringify(userData))
  }

  useEffect(() => {
    let ignore = false
    Promise.all([
      api('/users/me'),
      api('/users/friends'),
      api('/users/friends/requests'),
      api('/users/friends/requests/sent'),
      api('/messages/unread'),
      api('/notifications'),
    ]).then(([profileData, friendsData, requestsData, sentData, unreadData, notificationData]) => {
      if (ignore) return
      const userData = profileData.user || profileData
      setProfile(userData)
      setName(userData.name || '')
      setBio(userData.bio || '')
      setFriends(friendsData.friends || [])
      setUnreadCounts(unreadData.counts || {})
      setRequests(requestsData.requests || [])
      setSentRequests(sentData.requests || [])
      setNotifications(notificationData.notifications || [])
      localStorage.setItem('wishUser', JSON.stringify(userData))
    }).catch((loadError) => {
      if (!ignore) setError(loadError.message)
    })
    return () => { ignore = true }
  // Initial session data is loaded once for this signed-in user.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    socket.auth = { token }
    socket.connect()
    const onConnect = () => {
      setSocketConnected(true)
      setError((current) => current === 'WISH lost connection and is reconnecting. Your chats will resume automatically.' ? '' : current)
    }
    const onDisconnect = () => {
      setSocketConnected(false)
      setChatReady(false)
    }
    const onConnectError = () => {
      setSocketConnected(false)
      setError('WISH lost connection and is reconnecting. Your chats will resume automatically.')
    }
    const onFriendsUpdated = () => {
      loadPeople().catch((loadError) => setError(loadError.message))
    }
    const onReceivedMessage = (message) => {
      if (message.senderId === currentUserIdRef.current) return
      const friendId = message.senderId
      if (activeConversationRef.current === friendId) {
        api(`/messages/${friendId}/read`, { method: 'PATCH' })
          .then(() => setUnreadCounts((current) => ({ ...current, [friendId]: 0 })))
          .catch((loadError) => setError(loadError.message))
      } else {
        setUnreadCounts((current) => ({ ...current, [friendId]: (current[friendId] || 0) + 1 }))
        const sender = friendsRef.current.find((friend) => friend._id === friendId)
        setMessageToasts((current) => {
          const previous = current.find((toast) => toast.senderId === friendId)
          const nextToast = {
            senderId: friendId,
            senderName: sender?.name || 'A friend',
            count: (previous?.count || 0) + 1,
            text: message.text || 'Sent you a message',
          }
          return [...current.filter((toast) => toast.senderId !== friendId), nextToast].slice(-3)
        })
      }
    }
    const onPresenceUpdate = ({ userId: friendId, online }) => {
      setOnlineIds((current) => {
        const next = new Set(current)
        if (online) next.add(friendId)
        else next.delete(friendId)
        return next
      })
    }
    const onNotification = (notification) => setNotifications((current) => [notification, ...current.filter((item) => item._id !== notification._id)].slice(0, 30))
    const onCalendarUpdated = () => window.dispatchEvent(new Event('wish-calendar-updated'))
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.on('friends:updated', onFriendsUpdated)
    socket.on('messages:received', onReceivedMessage)
    socket.on('presence:update', onPresenceUpdate)
    socket.on('notification:new', onNotification)
    socket.on('calendar:updated', onCalendarUpdated)
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('friends:updated', onFriendsUpdated)
      socket.off('messages:received', onReceivedMessage)
      socket.off('presence:update', onPresenceUpdate)
      socket.off('notification:new', onNotification)
      socket.off('calendar:updated', onCalendarUpdated)
      socket.disconnect()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    if (!selectedFriend || !myId || activeView !== 'messages') return undefined
    const friendId = selectedFriend._id
    const chatId = conversationId(myId, friendId)
    let ignore = false
    api(`/messages/${friendId}`)
      .then((data) => {
        if (!ignore) {
          setMessages(data.messages || [])
          api(`/messages/${friendId}/read`, { method: 'PATCH' })
            .then(() => setUnreadCounts((current) => ({ ...current, [friendId]: 0 })))
            .catch((readError) => setError(readError.message))
        }
      })
      .catch((loadError) => {
        if (!ignore) setError(loadError.message)
      })
      .finally(() => {
        if (!ignore) setLoadingMessages(false)
      })

    const joinChat = () => {
      socket.emit('chat:join', { friendId }, (result) => {
        if (ignore) return
        setChatReady(!result?.error)
        if (result?.error) setError(result.error)
      })
    }
    const onIncomingMessage = (message) => {
      if (message.chatId !== chatId) return
      setMessages((current) => current.some((item) => item.id === message.id || item._id === message.id)
        ? current
        : [...current, message])
    }

    socket.on('chat:message', onIncomingMessage)
    socket.on('connect', joinChat)
    if (socket.connected) joinChat()

    return () => {
      ignore = true
      socket.off('chat:message', onIncomingMessage)
      socket.off('connect', joinChat)
    }
  // The active conversation changes only when a friend is selected.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFriend?._id, myId, activeView])

  useEffect(() => {
    const friendIdsForPresence = friends.map((friend) => friend._id)
    if (!friendIdsForPresence.length) return undefined
    const watchFriends = () => socket.emit('presence:watch', friendIdsForPresence, (result) => {
      if (result?.onlineIds) setOnlineIds(new Set(result.onlineIds))
    })
    socket.on('connect', watchFriends)
    if (socket.connected) watchFriends()
    return () => socket.off('connect', watchFriends)
  }, [friends])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (activeView !== 'friends' || query.trim().length < 2) {
      return undefined
    }

    let ignore = false
    const timer = window.setTimeout(() => {
      setSearching(true)
      api(`/users/search?q=${encodeURIComponent(query.trim())}`)
        .then((data) => { if (!ignore) setSearchResults(data.users || []) })
        .catch((searchError) => { if (!ignore) setError(searchError.message) })
        .finally(() => { if (!ignore) setSearching(false) })
    }, 250)
    return () => {
      ignore = true
      window.clearTimeout(timer)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, activeView])

  async function saveProfile(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const data = await api('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ name, bio }),
      })
      const updated = data.user
      setProfile(updated)
      localStorage.setItem('wishUser', JSON.stringify(updated))
      setNotice('Your profile has been updated!')
      setEditing(false)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function uploadAvatar(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('avatar', file)
    setError('')
    try {
      const data = await api('/users/avatar', { method: 'POST', body: formData })
      setProfile(data.user)
      localStorage.setItem('wishUser', JSON.stringify(data.user))
      setNotice('Profile picture updated!')
    } catch (uploadError) {
      setError(uploadError.message)
    }
    event.target.value = ''
  }

  async function sendFriendRequest(person) {
    setBusyId(person._id)
    setError('')
    setNotice('')
    try {
      await api('/users/friends/request', {
        method: 'POST',
        body: JSON.stringify({ identifier: person.wishId || person.email }),
      })
      await loadPeople()
      setNotice(`Friend request sent to ${person.name}.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  async function respondToRequest(request, action) {
    setBusyId(request._id)
    setError('')
    try {
      await api(`/users/friends/requests/${request._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      })
      await loadPeople()
      if (action === 'accept') setNotice(`You and ${request.from?.name} are friends now!`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  async function sendMessage(event) {
    event.preventDefault()
    const text = draft.trim()
    if ((!text && !pendingAttachment) || !selectedFriend || sending) return
    setSending(true)
    setError('')
    try {
      let attachment
      if (pendingAttachment) {
        const formData = new FormData()
        formData.append('file', pendingAttachment)
        formData.append('friendId', selectedFriend._id)
        const uploaded = await api('/messages/attachments', { method: 'POST', body: formData })
        attachment = uploaded.attachment
      }
      const result = await new Promise((resolve) => socket.emit('chat:send', {
        friendId: selectedFriend._id,
        text,
        fontStyle: messageFontStyle,
        ...(attachment ? { attachment } : {}),
      }, resolve))
      if (result?.error) throw new Error(result.error)
      setDraft('')
      setPendingAttachment(null)
      setEmojiPickerOpen(false)
    } catch (sendError) {
      setError(sendError.message || 'Message could not be sent.')
    } finally {
      setSending(false)
    }
  }

  async function sendGif(gif) {
    const remoteGifUrl = gif?.images?.original?.url
    if (!selectedFriend || !remoteGifUrl || sending) return
    setSending(true)
    setError('')
    try {
      const result = await new Promise((resolve) => socket.emit('chat:send', {
        friendId: selectedFriend._id,
        text: '',
        fontStyle: 'default',
        attachment: { url: remoteGifUrl, name: `${gif.title || 'GIPHY GIF'}.gif`, mimeType: 'image/gif', size: 0 },
      }, resolve))
      if (result?.error) throw new Error(result.error)
      setGifPickerOpen(false)
      setGifQuery('')
    } catch (sendError) {
      setError(sendError.message || 'Could not send this GIF.')
    } finally {
      setSending(false)
    }
  }

  function selectMessageAttachment(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 20 * 1024 * 1024) {
      setError('Attachments must be 20 MB or smaller.')
    } else {
      setPendingAttachment(file)
      setError('')
    }
    event.target.value = ''
  }

  async function toggleAudioRecording() {
    if (recordingAudio) {
      audioRecorderRef.current?.stop()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
      const recorder = new MediaRecorder(stream, { mimeType })
      const chunks = []
      recorder.ondataavailable = (recordingEvent) => { if (recordingEvent.data.size) chunks.push(recordingEvent.data) }
      recorder.onstop = () => {
        const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        if (audio.size) setPendingAttachment(new File([audio], `voice-message-${Date.now()}.webm`, { type: audio.type }))
        stream.getTracks().forEach((track) => track.stop())
        audioRecorderRef.current = null
        setRecordingAudio(false)
      }
      recorder.start()
      audioRecorderRef.current = recorder
      setRecordingAudio(true)
      setError('')
    } catch (recordError) {
      setError(recordError.name === 'NotAllowedError'
        ? 'Allow microphone access to record a voice message, or attach an audio file.'
        : 'No microphone is available. You can attach an audio file instead.')
    }
  }

  function openConversation(friend) {
    setEditing(false)
    setMessages([])
    setLoadingMessages(true)
    setChatReady(false)
    setSelectedFriend(friend)
    setActiveView('messages')
    setError('')
    setNotificationOpen(false)
    setMessageToasts((current) => current.filter((toast) => toast.senderId !== friend._id))
  }

  function navigateTo(view) {
    setEditing(false)
    setNotificationOpen(false)
    setShowThemePicker(false)
    setGifPickerOpen(false)
    setEmojiPickerOpen(false)
    setError('')
    setNotice('')
    setActiveView(view)
  }

  function changeTheme(themeId) {
    const nextTheme = messageThemes.find((item) => item.id === themeId)
    const currentTheme = messageThemes.find((item) => item.id === messageTheme)
    setMessageTheme(themeId)
    localStorage.setItem(`wishMessageTheme:${themeUserKey}`, themeId)
    if (nextTheme && nextTheme.wallpaper !== currentTheme?.wallpaper) {
      const nextWallpaper = nextTheme.wallpaperVariants[0].id
      setWallpaperSelection(nextWallpaper)
      setWallpaperImageOverride('')
      localStorage.setItem(`wishWallpaperSelection:${themeUserKey}`, nextWallpaper)
      localStorage.removeItem(`wishWallpaperImage:${themeUserKey}`)
    }
  }

  const changeWallpaperSelection = useCallback((variant) => {
    const variantId = typeof variant === 'string' ? variant : variant.id
    const image = typeof variant === 'string' ? '' : variant.image
    setWallpaperSelection(variantId)
    setWallpaperImageOverride(image)
    try {
      localStorage.setItem(`wishWallpaperSelection:${themeUserKey}`, variantId)
      // Keep generated SVG artwork in the bundled catalog instead of copying it to storage.
      if (/^https?:\/\//i.test(image) || image.startsWith('/wallpapers/')) localStorage.setItem(`wishWallpaperImage:${themeUserKey}`, image)
      else localStorage.removeItem(`wishWallpaperImage:${themeUserKey}`)
    } catch {
      // The selected wallpaper still works for this session if browser storage is full.
    }
  }, [themeUserKey])

  function changeAmbientMotion(enabled) {
    setAmbientMotion(enabled)
    localStorage.setItem(`wishThemeMotion:${themeUserKey}`, String(enabled))
  }

  function changeCursorTrail(enabled) {
    setCursorTrail(enabled)
    localStorage.setItem(`wishCursorTrail:${themeUserKey}`, String(enabled))
  }

  function changeCursorEffect(effect) {
    setCursorEffect(effect)
    localStorage.setItem(`wishCursorEffect:${themeUserKey}`, effect)
  }

  function shareEventInChat(event, friend) {
    socket.emit('chat:send', { friendId: friend._id, eventId: event._id }, (result) => {
      if (result?.error) setError(result.error)
      else { openConversation(friend); setNotice(`Shared “${event.title}” with ${friend.name}.`) }
    })
  }

  function openNotification(notification) {
    if (!notification.readAt) {
      setNotifications((current) => current.map((item) => item._id === notification._id ? { ...item, readAt: new Date().toISOString() } : item))
      api(`/notifications/${notification._id}/read`, { method: 'PATCH' }).catch((readError) => setError(readError.message))
    }
    setNotificationOpen(false)
    setCalendarTargetEventId(notification.eventId)
    navigateTo('calendar')
  }

  const clearCalendarTarget = useCallback(() => setCalendarTargetEventId(''), [])

  const incomingIds = new Set(requests.map((request) => request.from?._id))
  const totalUnread = Object.values(unreadCounts).reduce((total, count) => total + count, 0)
  const activeTheme = messageThemes.find((item) => item.id === messageTheme) || messageThemes[0]
  const selectedWallpaperArt = activeTheme.wallpaperVariants.find((item) => item.id === wallpaperSelection) || activeTheme.wallpaperVariants[0]
  const activeWallpaper = wallpaperImageOverride ? { ...selectedWallpaperArt, image: wallpaperImageOverride } : selectedWallpaperArt
  const unreadNotifications = notifications.filter((item) => !item.readAt).length
  const unreadNotificationTotal = unreadNotifications + totalUnread
  const unreadMessageFriends = friends.filter((friend) => unreadCounts[friend._id] > 0)

  return (
    <div className={`wish-app ${selectedFriend && activeView === 'messages' ? 'chat-open' : ''}`} ref={appRef} data-theme={messageTheme} data-wallpaper={activeTheme.wallpaper} data-motion={ambientMotion ? 'on' : 'off'} data-cursor={cursorTrail ? 'on' : 'off'} style={activeTheme.style}>
      {cursorTrail && activeView === 'messages' && <CursorTrail targetRef={appRef} effect={cursorEffect} />}
      {messageToasts.length > 0 && <div className="wish-message-toast-stack" aria-live="polite" aria-label="New message notifications">{messageToasts.map((toast) => <button key={toast.senderId} className="wish-message-toast" onClick={() => { const friend = friendsRef.current.find((item) => item._id === toast.senderId); if (friend) openConversation(friend) }}><span className="wish-message-toast-icon">✉</span><span><b>{toast.senderName} · {toast.count} new {toast.count === 1 ? 'message' : 'messages'}</b><small>{toast.text}</small></span><i>›</i></button>)}</div>}
      <aside className="wish-sidebar">
        <div className="wish-brand">
          <span className="wish-logo">W</span>
          <div><h1>WISH</h1><p>your little universe</p></div>
        </div>

        <nav className="wish-menu" aria-label="Main navigation">
          <p className="wish-label">YOUR SPACE</p>
          <button className={`wish-menu-item ${activeView === 'messages' ? 'active' : ''}`} onClick={() => navigateTo('messages')}>
            <MessageCircle size={19} /> Messages
            {totalUnread > 0 && <span className="wish-count">{totalUnread}</span>}
          </button>
          <button className={`wish-menu-item ${activeView === 'friends' ? 'active' : ''}`} onClick={() => navigateTo('friends')}>
            <Users size={19} /> Friends & discovery
            {requests.length > 0 && <span className="wish-count">{requests.length}</span>}
          </button>
          <button className={`wish-menu-item ${activeView === 'voice' ? 'active' : ''}`} onClick={() => { navigateTo('voice'); voice.refreshRooms() }}>
            <Mic2 size={19} /> Voice rooms
          </button>
          <button className={`wish-menu-item ${activeView === 'calendar' ? 'active' : ''}`} onClick={() => navigateTo('calendar')}>
            <CalendarDays size={19} /> Calendar
          </button>
          <button className={`wish-menu-item ${activeView === 'gaming' ? 'active' : ''}`} onClick={() => navigateTo('gaming')}>
            <Gamepad2 size={19} /> Gaming Analysis
          </button>

          <div className="wish-sidebar-heading">
            <p className="wish-label">YOUR FRIENDS</p>
            <button aria-label="Find friends" title="Find friends" onClick={() => navigateTo('friends')}>＋</button>
          </div>
          <div className="wish-friend-list">
            {friends.length ? friends.map((friend) => (
              <button
                className={`wish-chat-item ${selectedFriend?._id === friend._id && activeView === 'messages' ? 'selected' : ''}`}
                key={friend._id}
                onClick={() => openConversation(friend)}
              >
                <span className="wish-avatar-wrap"><Avatar person={friend} /><i className={`wish-status-dot ${onlineIds.has(friend._id) ? 'online' : ''}`} /></span>
                <span><strong>{friend.name}</strong><small>{onlineIds.has(friend._id) ? 'Online now' : friend.wishId || friend.email}</small></span>
                {unreadCounts[friend._id] > 0 && <span className="wish-unread-count">{unreadCounts[friend._id]}</span>}
              </button>
            )) : <p className="wish-empty-sidebar">Add friends to start chatting.</p>}
          </div>
        </nav>

        <button className="wish-account-card" onClick={() => { setEditing(true); setError(''); setNotice('') }}>
          <Avatar person={profile} />
          <span className="wish-user-info"><strong>{profile.name || 'WISH User'}</strong><small>My profile</small></span>
          <span aria-hidden="true">⚙️</span>
        </button>
      </aside>

      <main className="wish-main">
        <WallpaperLayer src={activeWallpaper.image} motion={ambientMotion} />
        <header className="wish-header">
          <div>
            <span className="wish-eyebrow">YOUR PEOPLE, YOUR SPACE</span>
            <h2>{activeView === 'friends' ? 'Find your people' : activeView === 'voice' ? 'Voice rooms' : activeView === 'calendar' ? 'Friends calendar' : activeView === 'gaming' ? 'Gaming Analysis' : selectedFriend?.name || 'Messages'}</h2>
            <p>{activeView === 'friends'
              ? 'Discover friends by name, email, or WISH ID.'
              : activeView === 'voice' ? 'Talk live with friends while you play.'
                : activeView === 'calendar' ? 'Plan events together and keep everyone in the loop.'
                : activeView === 'gaming' ? 'Your crew’s hardware and live gaming stats.'
                : selectedFriend ? `A little corner just for you and ${selectedFriend.name}.` : 'Connect with a friend to start a conversation.'}</p>
          </div>
          <div className="wish-header-actions">
            <div className="wish-notification-wrap" ref={notificationWrapRef}>
              <button className="wish-notification-button" aria-label={`Notifications${unreadNotificationTotal ? `, ${unreadNotificationTotal} unread` : ''}`} aria-expanded={notificationOpen} onClick={() => setNotificationOpen((open) => !open)}><Bell size={19} />{unreadNotificationTotal > 0 && <i>{unreadNotificationTotal}</i>}</button>
              {notificationOpen && <aside className="wish-notification-popper"><div><strong>Notifications</strong><span>{unreadNotificationTotal} unread</span></div>{unreadMessageFriends.map((friend) => <button className="wish-message-notification unread" key={`message-${friend._id}`} onClick={() => openConversation(friend)}><Avatar person={friend} /><span><b>{friend.name}</b><small>{unreadCounts[friend._id]} new {unreadCounts[friend._id] === 1 ? 'message' : 'messages'}</small></span><i>›</i></button>)}{notifications.map((item) => <button className={!item.readAt ? 'unread' : ''} key={item._id} onClick={() => openNotification(item)}><b>{item.title}</b><span>{item.message}</span><small>Created by {item.createdByName} · {new Date(item.startsAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></button>)}{!unreadMessageFriends.length && !notifications.length && <p>You’re all caught up.</p>}</aside>}
            </div>
            {selectedFriend && activeView === 'messages' && <span className={`wish-connection ${socketConnected ? 'online' : ''}`}>{socketConnected ? 'Live chat' : 'Connecting…'}</span>}
            {activeView === 'messages' && <button className={`wish-theme-trigger ${showThemePicker ? 'active' : ''}`} aria-expanded={showThemePicker} onClick={() => setShowThemePicker((shown) => !shown)}>✦ Themes</button>}
            <button className="wish-profile-button" onClick={() => { setEditing(true); setError(''); setNotice('') }}>My Profile</button>
          </div>
        </header>

        {showThemePicker && activeView === 'messages' && (
          <ThemePickerBoundary onClose={() => setShowThemePicker(false)}>
          <ThemeCustomizer
            theme={messageTheme}
            onThemeChange={changeTheme}
            wallpaperSelection={wallpaperSelection}
            onWallpaperSelectionChange={changeWallpaperSelection}
            userKey={themeUserKey}
            motion={ambientMotion}
            onMotionChange={changeAmbientMotion}
            cursorTrail={cursorTrail}
            onCursorTrailChange={changeCursorTrail}
            cursorEffect={cursorEffect}
            onCursorEffectChange={changeCursorEffect}
            onClose={() => setShowThemePicker(false)}
          />
          </ThemePickerBoundary>
        )}

        {(error || notice || (voice.error && activeView !== 'voice')) && (
          <div className={`wish-alert ${error || voice.error ? 'error' : 'success'}`} role="status">
            {error || voice.error || notice}
            <button aria-label="Dismiss" onClick={() => { setError(''); setNotice(''); voice.clearError() }}>×</button>
          </div>
        )}

        {editing ? (
          <section className="wish-profile-panel">
            <div className="wish-panel-heading">
              <div><span>YOUR IDENTITY</span><h2>My Profile ✨</h2></div>
              <button aria-label="Close profile" onClick={() => setEditing(false)}>✕</button>
            </div>
            <form onSubmit={saveProfile}>
              <div className="wish-avatar-editor">
                <Avatar person={profile} className="wish-large-avatar" />
                <label className="wish-upload-button">Change picture<input type="file" accept="image/*" onChange={uploadAvatar} hidden /></label>
              </div>
              <label htmlFor="profile-name">Your name</label>
              <input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={40} />
              <label htmlFor="profile-bio">Your bio</label>
              <textarea id="profile-bio" value={bio} onChange={(event) => setBio(event.target.value)} maxLength={160} rows={4} />
              <label>Your unique WISH ID</label>
              <div className="wish-id-box"><span>{profile.wishId || 'Not assigned'}</span><button type="button" onClick={() => { if (profile.wishId) { navigator.clipboard.writeText(profile.wishId); setNotice('WISH ID copied!') } }}>Copy</button></div>
              <div className="wish-profile-actions">
                <button type="button" className="wish-cancel" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="wish-save" disabled={saving}>{saving ? 'Saving...' : 'Save profile ✨'}</button>
              </div>
            </form>
            <div className="wish-profile-logout">
              <button type="button" onClick={onLogout}>Log out of WISH</button>
            </div>
          </section>
        ) : activeView === 'calendar' ? (
          <CalendarView api={api} friends={friends} userId={myId} onShare={shareEventInChat} jumpToEventId={calendarTargetEventId} onJumpConsumed={clearCalendarTarget} />
        ) : activeView === 'voice' ? (
          <VoicePanel voice={voice} />
        ) : activeView === 'gaming' ? (
          <GamingAnalysis api={api} friends={friends} userId={myId} />
        ) : activeView === 'friends' ? (
          <section className="wish-discovery-view">
            <div className="wish-discovery-card">
              <div className="wish-section-heading"><div><span>DISCOVERY</span><h3>Find a friend</h3></div><span className="wish-sparkle">✦</span></div>
              <div className="wish-search-box"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, Gmail, or WISH ID" aria-label="Search people" /><button onClick={() => setQuery('')} disabled={!query}>Clear</button></div>
              {query.trim().length < 2 ? <p className="wish-help-text">Type at least 2 characters to discover people.</p> : searching ? <p className="wish-help-text">Looking for your people…</p> : (
                <div className="wish-person-list">
                  {searchResults.filter((person) => !friendIds.has(person._id)).map((person) => {
                    const hasIncoming = incomingIds.has(person._id)
                    const isPending = pendingTargetIds.has(person._id)
                    return (
                      <article className="wish-person-row" key={person._id}>
                        <Avatar person={person} />
                        <div className="wish-person-details"><strong>{person.name}</strong><span>{person.wishId || person.email}</span>{person.bio && <small>{person.bio}</small>}</div>
                        {hasIncoming ? <button className="wish-secondary-action" onClick={() => { navigateTo('friends'); document.getElementById('incoming-requests')?.scrollIntoView({ behavior: 'smooth' }) }}>Respond to request</button>
                          : <button className="wish-add-button" disabled={isPending || busyId === person._id} onClick={() => sendFriendRequest(person)}>{isPending ? 'Request sent' : busyId === person._id ? 'Sending…' : '＋ Add friend'}</button>}
                      </article>
                    )
                  })}
                  {!searchResults.length && <p className="wish-help-text">No people found. Try a name, Gmail address, or WISH ID.</p>}
                </div>
              )}
            </div>

            <div className="wish-request-grid">
              <div className="wish-discovery-card" id="incoming-requests">
                <div className="wish-section-heading"><div><span>WAITING FOR YOU</span><h3>Friend requests <b className="wish-inline-count">{requests.length}</b></h3></div></div>
                {requests.length ? <div className="wish-person-list">{requests.map((request) => (
                  <article className="wish-person-row compact" key={request._id}>
                    <Avatar person={request.from} />
                    <div className="wish-person-details"><strong>{request.from?.name || 'WISH friend'}</strong><span>{request.from?.wishId || request.from?.email}</span></div>
                    <div className="wish-request-actions"><button className="wish-add-button" disabled={busyId === request._id} onClick={() => respondToRequest(request, 'accept')}>Accept</button><button className="wish-decline-button" disabled={busyId === request._id} onClick={() => respondToRequest(request, 'reject')}>Decline</button></div>
                  </article>
                ))}</div> : <p className="wish-help-text">No new requests right now. You’re all caught up.</p>}
              </div>

              <div className="wish-discovery-card">
                <div className="wish-section-heading"><div><span>ON THEIR WAY</span><h3>Sent requests</h3></div></div>
                {sentRequests.length ? <div className="wish-person-list">{sentRequests.map((request) => (
                  <article className="wish-person-row compact" key={request._id}>
                    <Avatar person={request.to} />
                    <div className="wish-person-details"><strong>{request.to?.name || 'WISH friend'}</strong><span>{request.to?.wishId || request.to?.email}</span></div>
                    <span className="wish-pending-label">Pending</span>
                  </article>
                ))}</div> : <p className="wish-help-text">Requests you send will show up here.</p>}
              </div>
            </div>

            <div className="wish-discovery-card wish-existing-friends">
              <div className="wish-section-heading"><div><span>YOUR CIRCLE</span><h3>Friends <b className="wish-inline-count">{friends.length}</b></h3></div></div>
              {friends.length ? <div className="wish-friends-grid">{friends.map((friend) => (
                <article className="wish-friend-card" key={friend._id}>
                  <Avatar person={friend} className="wish-friend-card-avatar" />
                  <strong>{friend.name}</strong><span>{friend.wishId || friend.email}</span>
                  {friend.bio && <p>{friend.bio}</p>}
                  <button className="wish-add-button" onClick={() => openConversation(friend)}>Message ✦</button>
                </article>
              ))}</div> : <p className="wish-help-text">Your circle starts with a friend request. Search above to find someone.</p>}
            </div>
          </section>
        ) : (
          <section className="wish-chat-area">
            {selectedFriend ? (
              <>
                <div className="wish-conversation-heading"><button type="button" className="wish-chat-back" aria-label="Back to conversations" onClick={() => { setSelectedFriend(null); setMessages([]); setError('') }}><ArrowLeft size={21} /></button><Avatar person={selectedFriend} /><div className="wish-conversation-person"><strong>{selectedFriend.name}</strong><span>{selectedFriend.bio || (onlineIds.has(selectedFriend._id) ? 'Online now' : selectedFriend.wishId || selectedFriend.email)}</span></div><div className="wish-chat-actions"><button className="wish-call-button" aria-label="Voice call" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startCall(selectedFriend)}><Phone size={18} /></button><button className="wish-listen-button" aria-label="Listen-only call" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startCall(selectedFriend, true)}><Video size={18} /></button><button className="wish-chat-more" aria-label="View friends" onClick={() => navigateTo('friends')}><MoreHorizontal size={20} /></button></div></div><button className="wish-call-button" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startCall(selectedFriend)}>♩ Voice call</button><button className="wish-listen-button" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startCall(selectedFriend, true)}>Call listen-only</button><button onClick={() => navigateTo('friends')}>View friends</button></div>
                <div className="wish-messages" aria-live="polite">
                  {loadingMessages ? <div className="wish-chat-empty"><span>✦</span><p>Opening your conversation…</p></div>
                    : messages.length ? messages.map((item) => {
                      const mine = item.senderId === myId || item.senderId?.toString() === myId?.toString()
                      const attachmentUrl = item.attachment?.url?.startsWith('/') ? `${API_ORIGIN}${item.attachment.url}` : item.attachment?.url || ''
                      const isImage = item.attachment?.mimeType?.startsWith('image/')
                      const isRemoteGif = isImage && /^https:\/\/(?:media\d*|i)\.giphy\.com\//i.test(item.attachment.url)
                      const isAudio = item.attachment?.mimeType?.startsWith('audio/')
                      return <div className={`wish-message ${mine ? 'mine' : 'theirs'} ${item.type === 'event' ? 'wish-event-message' : ''}`} key={item.id || item._id}>
                        <span>{mine ? 'You' : selectedFriend.name}</span>
                        {item.type === 'event' ? <article className="wish-chat-event-card"><small>🗓 SHARED EVENT</small><h4>{item.eventTitle}</h4><time>{item.eventStartsAt && new Date(item.eventStartsAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time><p>{item.eventDescription || 'No description added.'}</p><small>Created by {item.eventCreatorName}</small></article> : <>
                          {attachmentUrl && (isImage
                            ? <><a className="wish-message-image-link" href={attachmentUrl} target="_blank" rel="noreferrer"><img className={`wish-message-image ${isRemoteGif ? 'wish-message-gif' : ''}`} src={attachmentUrl} alt={item.attachment.name || 'Shared image'} loading="lazy" /></a>{isRemoteGif && <a className="wish-gif-attribution" href="https://giphy.com" target="_blank" rel="noreferrer">GIF via GIPHY</a>}</>
                            : isAudio
                              ? <audio className="wish-message-audio" src={attachmentUrl} controls preload="metadata" />
                              : <a className="wish-message-file" href={attachmentUrl} target="_blank" rel="noreferrer" download={item.attachment.name}>📎 {item.attachment.name || 'Download file'}</a>)}
                          {item.text && <p style={MESSAGE_FONT_STYLES[item.fontStyle] || MESSAGE_FONT_STYLES.default}>{item.text}</p>}
                        </>}
                        <time>{new Date(item.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
                      </div>
                    }) : <div className="wish-chat-empty"><span>🌷</span><h3>Say hello to {selectedFriend.name}</h3><p>Your messages will stay here so you can pick up anytime.</p></div>}
                  <span className="wish-messages-end" ref={messagesEndRef} />
                </div>
                <input ref={attachmentInputRef} type="file" accept="image/*,.pdf,.txt,.csv,.docx,.xlsx,.pptx,.mp3,.wav,.ogg,.m4a,.webm" onChange={selectMessageAttachment} hidden />
                {emojiPickerOpen && <div className="wish-emoji-picker"><Suspense fallback={<p className="wish-gif-status">Loading emoji keyboard…</p>}><EmojiPicker onEmojiClick={(emoji) => setDraft((current) => `${current}${emoji.emoji}`)} colorScheme="dark" width="100%" height={360} searchPlaceHolder="Search thousands of emojis" previewConfig={{ showPreview: false }} suggestedEmojisMode="frequent" lazyLoadEmojis /></Suspense></div>}
                {gifPickerOpen && <section className="wish-gif-picker" aria-label="Search GIFs" aria-busy={gifLoading}>
                  <div className="wish-gif-heading"><div><strong>Find a GIF</strong><a href="https://giphy.com" target="_blank" rel="noreferrer">Powered by GIPHY ↗</a></div><button type="button" aria-label="Close GIF picker" onClick={() => setGifPickerOpen(false)}>×</button></div>
                  <input className="wish-gif-search" type="search" value={gifQuery} onChange={(event) => setGifQuery(event.target.value)} placeholder="Search reactions, games, memes…" aria-label="Search GIFs online" />
                  {gifLoading ? <p className="wish-gif-status">Finding GIFs…</p>
                    : gifError ? <p className="wish-gif-status error">{gifError}</p>
                      : gifResults.length ? <div className="wish-gif-results">{gifResults.map((gif) => <button type="button" key={gif.id} className="wish-gif-result" title={`Send ${gif.title || 'GIF'}`} disabled={sending} onClick={() => sendGif(gif)}><img src={gif.images?.fixed_width_small?.url || gif.images?.preview_gif?.url} alt={gif.title || 'GIF result'} loading="lazy" /></button>)}</div>
                        : <p className="wish-gif-status">No GIFs found. Try another search.</p>}
                </section>}
                {pendingAttachment && <div className="wish-pending-attachment"><span>📎 {pendingAttachment.name}</span><button type="button" aria-label="Remove attachment" onClick={() => setPendingAttachment(null)}>×</button></div>}
                <form className="wish-message-form" onSubmit={sendMessage}>
                  <button type="button" className={`wish-composer-icon ${emojiPickerOpen ? 'active' : ''}`} aria-label="Emoji" onClick={() => { setGifPickerOpen(false); setEmojiPickerOpen((open) => !open) }}><Smile size={20} /></button>
                  <button type="button" className="wish-composer-icon" aria-label="Attach file" onClick={() => attachmentInputRef.current?.click()}><Paperclip size={19} /></button>
                  <button type="button" className={`wish-composer-gif ${gifPickerOpen ? 'active' : ''}`} aria-label="Search GIFs" onClick={() => { setEmojiPickerOpen(false); setGifPickerOpen((open) => !open) }}>GIF</button>
                  <input style={MESSAGE_FONT_STYLES[messageFontStyle] || MESSAGE_FONT_STYLES.default} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={recordingAudio ? 'Recording voice message…' : 'Message'} maxLength={2000} aria-label="Message" />
                  <button type="button" className={`wish-composer-icon wish-composer-mic ${recordingAudio ? 'recording' : ''}`} aria-label="Voice message" onClick={toggleAudioRecording}><Mic2 size={19} /></button>
                  <button className="wish-composer-send" type="submit" aria-label="Send message" disabled={(!draft.trim() && !pendingAttachment) || sending || !chatReady}><Send size={18} /></button>
                  <select className="wish-font-select" aria-label="Message font style" value={messageFontStyle} onChange={(event) => setMessageFontStyle(event.target.value)}><option value="default">Default</option><option value="serif">Serif</option><option value="mono">Mono</option><option value="cursive">Cursive</option><option value="italic">Italic</option></select>
                </form>
              </>
            ) : (
              <div className="wish-mobile-inbox"><div className="wish-inbox-heading"><div><span className="wish-eyebrow">YOUR PEOPLE</span><h2>Messages</h2></div><button aria-label="Find friends" onClick={() => navigateTo('friends')}><Plus size={21} /></button></div><label className="wish-inbox-search"><span>⌕</span><input placeholder="Search conversations" aria-label="Search conversations" onChange={(event) => setQuery(event.target.value)} value={query} /></label>{friends.filter((friend) => !query || (friend.name+' '+(friend.wishId||'')).toLowerCase().includes(query.toLowerCase())).length ? <div className="wish-inbox-list">{friends.filter((friend) => !query || (friend.name+' '+(friend.wishId||'')).toLowerCase().includes(query.toLowerCase())).map((friend) => <button className="wish-inbox-row" key={friend._id} onClick={() => openConversation(friend)}><span className="wish-inbox-avatar"><Avatar person={friend} /><i className={onlineIds.has(friend._id) ? 'online' : ''} /></span><span className="wish-inbox-copy"><strong>{friend.name}</strong><small>{friend.bio || (onlineIds.has(friend._id) ? 'Online now' : friend.wishId || friend.email)}</small></span><span className="wish-inbox-meta">{unreadCounts[friend._id] > 0 && <i>{unreadCounts[friend._id]}</i>}</span></button>)}</div> : <div className="wish-inbox-empty"><MessageCircle size={34} /><h3>No conversations yet</h3><p>Add a friend to start chatting.</p><button onClick={() => navigateTo('friends')}>Find friends</button></div>}</div>
            )}
          </section>
        )}
      </main>

      <nav className="wish-mobile-nav" aria-label="Main navigation"><button className={activeView === 'messages' ? 'active' : ''} onClick={() => navigateTo('messages')}><MessageCircle size={21}/><span>Chats</span></button><button className={activeView === 'friends' ? 'active' : ''} onClick={() => navigateTo('friends')}><Users size={21}/><span>Friends</span></button><button className={activeView === 'voice' ? 'active' : ''} onClick={() => { navigateTo('voice'); voice.refreshRooms() }}><Mic2 size={21}/><span>Voice</span></button><button className={activeView === 'calendar' ? 'active' : ''} onClick={() => navigateTo('calendar')}><CalendarDays size={21}/><span>Calendar</span></button><button className={activeView === 'gaming' ? 'active' : ''} onClick={() => navigateTo('gaming')}><Gamepad2 size={21}/><span>Gaming</span></button></nav>
      <button className="wish-logout" onClick={onLogout}>Log out</button>

      <div className="wish-remote-audio">
        {Object.entries(voice.remoteStreams).map(([peerId, stream]) => (
          <audio key={peerId} autoPlay playsInline ref={(element) => {
            if (!element) {
              remoteAudioRefs.current.delete(peerId)
              return
            }
            remoteAudioRefs.current.set(peerId, element)
            if (element.srcObject !== stream) {
              element.srcObject = stream
              element.play().then(() => setAudioPlaybackBlocked(false)).catch(() => setAudioPlaybackBlocked(true))
            }
          }} />
        ))}
        {audioPlaybackBlocked && <button type="button" onClick={resumeRemoteAudio}>Tap to enable voice audio</button>}
      </div>

      {voice.incomingCall && (
        <div className="wish-call-backdrop">
          <section className="wish-call-dialog" role="dialog" aria-modal="true" aria-label="Incoming voice call">
            <span className="wish-call-orb">♫</span>
            <span className="wish-eyebrow">INCOMING VOICE CALL</span>
            <h2>{voice.incomingCall.callerName} is calling</h2>
            <p>Pick up and say hello.</p>
            <div><button className="wish-accept-call" onClick={() => voice.acceptCall()}>Answer</button><button className="wish-listen-button" onClick={() => voice.acceptCall(true)}>Listen-only</button><button className="wish-decline-call" onClick={voice.declineCall}>Decline</button></div>
          </section>
        </div>
      )}

      {(voice.room || voice.callState === 'calling') && activeView !== 'voice' && (
        <aside className="wish-voice-dock">
          <span className={`wish-live-dot ${voice.callState === 'calling' ? 'ringing' : ''}`} />
          <div><strong>{voice.room?.name || `Calling ${selectedFriend?.name || 'friend'}…`}</strong><small>{voice.callState === 'connected' ? voice.listenOnly ? 'Connected · listen-only' : 'Voice connected' : voice.callState === 'calling' ? 'Waiting for answer' : 'Connecting voice…'}</small></div>
          {voice.room && !voice.listenOnly && <button onClick={voice.toggleMute}>{voice.muted ? 'Unmute' : 'Mute'}</button>}
          {voice.room && <button onClick={voice.toggleCamera}>{voice.cameraOn ? 'Camera off' : 'Video'}</button>}
          <button className="wish-leave-voice" onClick={voice.endVoice}>Leave</button>
        </aside>
      )}
    </div>
  )
}
