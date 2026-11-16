import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import socket from './socket'
import { Capacitor, registerPlugin } from '@capacitor/core'

const AndroidNotifications = registerPlugin('AndroidNotifications')
import useVoice from './useVoice'
import VoicePanel, { ScreenShareViewer, VoiceVideo } from './VoicePanel'
import ThemeCustomizer from './ThemeCustomizer'
import { messageThemes, defaultMessageTheme } from './messageThemes'
import CursorTrail from './CursorTrail'
import CalendarView from './CalendarView'
import GamingAnalysis from './GamingAnalysis'
import { apiFetch } from './apiFetch'
import './App.css'
import './Dribbble.css'

const API = (import.meta.env.VITE_API_URL || 'https://wish-social-5ceg.onrender.com/api').replace(/\/+$/, '')
const API_ORIGIN = API.replace(/\/api\/?$/, '')

function imageUrl(path) {
  return path ? (path.startsWith('http') ? path : `${API_ORIGIN}${path}`) : ''
}

function profileBannerStyle(person) {
  return person?.banner ? { '--profile-banner-image': `url("${imageUrl(person.banner)}")` } : { '--profile-banner-image': 'none', backgroundImage: 'linear-gradient(135deg, #81A6C6, #AACDDC 58%, #F3E3D0)' }
}

function bannerImageStyle(person) {
  const x = Number.isFinite(Number(person?.bannerPositionX)) ? Number(person.bannerPositionX) : 50
  const y = Number.isFinite(Number(person?.bannerPositionY)) ? Number(person.bannerPositionY) : 50
  const zoom = Number.isFinite(Number(person?.bannerZoom)) ? Number(person.bannerZoom) : 0.8
  return { objectPosition: `${x}% ${y}%`, objectFit: zoom < 1 ? 'contain' : 'cover', transform: `scale(${zoom})` }
}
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

function WallpaperLayer({ src, motion, enabled = true }) {
  return (
    <div className={`wish-wallpaper-stack ${motion ? 'motion' : ''} ${enabled ? '' : 'disabled'}`} aria-hidden="true">
      <img key={src} src={src} className="visible" alt="" />
    </div>
  )
}

export default function ChatApp({ user, onLogout }) {
  const token = localStorage.getItem('wishToken')
  const themeUserKey = user?._id || user?.id || 'default'
  const [profile, setProfile] = useState(user || {})
  const [friends, setFriends] = useState([])
  const [recentConversations, setRecentConversations] = useState([])
  const [groups, setGroups] = useState([])
  const [groupInvitations, setGroupInvitations] = useState([])
  const [groupUnread, setGroupUnread] = useState({})
  const groupsRef = useRef([])
  const [messageFilter, setMessageFilter] = useState('all')
  const [messageSearch, setMessageSearch] = useState('')
  const [selectedGroupId, setSelectedGroupId] = useState(null)
  const selectedGroup = groups.find((group) => group._id === selectedGroupId) || null
  const [createGroupOpen, setCreateGroupOpen] = useState(false)
  const [manageGroupOpen, setManageGroupOpen] = useState(false)
  const [groupDetailsOpen, setGroupDetailsOpen] = useState(false)
  const [groupNameDraft, setGroupNameDraft] = useState('')
  const [groupDescriptionDraft, setGroupDescriptionDraft] = useState('')
  const [groupInviteIds, setGroupInviteIds] = useState([])
  const [groupBusy, setGroupBusy] = useState(false)
  const [unreadCounts, setUnreadCounts] = useState({})
  const [onlineIds, setOnlineIds] = useState(() => new Set())
  const [requests, setRequests] = useState([])
  const [sentRequests, setSentRequests] = useState([])
  const sharedWishId = new URLSearchParams(window.location.search).get('wishId') || ''
  const [activeView, setActiveView] = useState(() => sharedWishId ? 'friends' : 'messages')
  const [profileUser, setProfileUser] = useState(null)
  const [backgroundThemesEnabled, setBackgroundThemesEnabled] = useState(() => localStorage.getItem(`mainstreamBackgroundThemes:${themeUserKey}`) !== 'false')
  const [glassmorphismEnabled, setGlassmorphismEnabled] = useState(() => localStorage.getItem(`mainstreamGlassmorphism:${themeUserKey}`) !== 'false')
  const [conversationBannerVisibility, setConversationBannerVisibility] = useState(() => { const saved = localStorage.getItem(`mainstreamConversationBannerVisibility:${themeUserKey}:${sharedWishId || 'default'}`); return saved === null ? 38 : Math.max(0, Math.min(80, Number(saved) || 0)) })
  const [bannerPositionX, setBannerPositionX] = useState(Number(user?.bannerPositionX ?? 50))
  const [bannerPositionY, setBannerPositionY] = useState(Number(user?.bannerPositionY ?? 50))
  const [bannerZoom, setBannerZoom] = useState(Number(user?.bannerZoom ?? 1))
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
  const [ambientMotion, setAmbientMotion] = useState(() => localStorage.getItem(`wishThemeMotion:${themeUserKey}`) === 'true')
  const [cursorTrail, setCursorTrail] = useState(() => localStorage.getItem(`wishCursorTrail:${themeUserKey}`) === 'true')
  const [cursorEffect, setCursorEffect] = useState(() => localStorage.getItem(`wishCursorEffect:${themeUserKey}`) || 'sparkle')
  const [showThemePicker, setShowThemePicker] = useState(false)
  const [selectedFriendId, setSelectedFriendId] = useState(null)
  const selectedFriend = friends.find((friend) => friend._id === selectedFriendId) || null
  const setSelectedFriend = (friend) => {
    const friendId = friend?._id || ''
    setSelectedFriendId(friendId || null)
    const key = `mainstreamConversationBannerVisibility:${themeUserKey}:${friendId || sharedWishId || 'default'}`
    const saved = localStorage.getItem(key)
    setConversationBannerVisibility(saved === null ? 38 : Math.max(0, Math.min(80, Number(saved) || 0)))
  }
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
  const [query, setQuery] = useState(sharedWishId)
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
  const [deviceNotificationsEnabled, setDeviceNotificationsEnabled] = useState(false)
  const [messageToasts, setMessageToasts] = useState([])
  const [calendarTargetEventId, setCalendarTargetEventId] = useState('')
  const [screenViewerOpen, setScreenViewerOpen] = useState(false)
  const messagesContainerRef = useRef(null)
  const wasAtMessageBottomRef = useRef(true)
  const appRef = useRef(null)
  const notificationWrapRef = useRef(null)
  const friendsRef = useRef(friends)
  const attachmentInputRef = useRef(null)
  const bannerInputRef = useRef(null)
  const audioRecorderRef = useRef(null)
  const remoteAudioRefs = useRef(new Map())
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false)

  useEffect(() => { friendsRef.current = friends }, [friends])
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined
    let cancelled = false
    AndroidNotifications.checkPermission().then(({ granted }) => { if (!cancelled) setDeviceNotificationsEnabled(Boolean(granted)) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  useEffect(() => { groupsRef.current = groups }, [groups])
  useEffect(() => {
    if (!selectedFriendId && !selectedGroupId) return undefined
    const target = selectedFriendId || `group:${selectedGroupId}`
    const currentState = window.history.state && typeof window.history.state === 'object' ? window.history.state : {}
    window.history.pushState({ ...currentState, mainstreamChatTarget: target }, '', window.location.href)
    const handlePhoneBack = () => {
      setSelectedFriend(null)
      setSelectedGroupId(null)
      setMessages([])
      setError('')
      setActiveView('messages')
    }
    window.addEventListener('popstate', handlePhoneBack)
    return () => window.removeEventListener('popstate', handlePhoneBack)
  }, [selectedFriendId, selectedGroupId])
  const showMessageNotification = useCallback(async (title, body) => {
    try {
      if (Capacitor.isNativePlatform()) {
        if (deviceNotificationsEnabled) await AndroidNotifications.show({ title, body, id: Math.floor(Date.now() % 2147483647) })
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState === 'hidden') {
        new Notification(title, { body })
      }
    } catch (notificationError) { console.warn('Could not show a message notification:', notificationError) }
  }, [deviceNotificationsEnabled])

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
  const activeScreenShareId = voice.screenShareIds?.find((id) => id !== myId) || (voice.sharingScreen ? myId : null)
  const activeScreenShareName = activeScreenShareId === myId ? profile.name || 'Your screen' : friends.find((friend) => friend._id === activeScreenShareId)?.name || 'Friend'
  const activeScreenShareStream = activeScreenShareId === myId ? voice.localStream : voice.remoteStreams[activeScreenShareId]
  const activeScreenShareImage = activeScreenShareId ? voice.screenFrames?.[activeScreenShareId] : null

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
    activeConversationRef.current = activeView === 'messages' ? selectedFriend?._id || (selectedGroupId ? 'group:' + selectedGroupId : null) : null
    currentUserIdRef.current = myId
  }, [activeView, selectedFriend?._id, selectedGroupId, myId])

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
    let ignore = false
    Promise.all([api('/groups'), api('/groups/invitations')]).then(([groupData, inviteData]) => {
      if (!ignore) { setGroups(groupData.groups || []); setGroupInvitations(inviteData.invitations || []) }
    }).catch((loadError) => { if (!ignore) setError(loadError.message) })
    return () => { ignore = true }
  }, [api])

  useEffect(() => {
    let ignore = false
    api('/messages/inbox').then((data) => {
      if (!ignore) setRecentConversations(Array.isArray(data.conversations) ? data.conversations : [])
    }).catch((loadError) => {
      // Keep friend-based chat entry usable if an older server is still deploying.
      console.warn('Could not load recent conversations:', loadError.message)
    })
    return () => { ignore = true }
  }, [api])

  useEffect(() => {
    socket.auth = { token }
    socket.connect()
    const onConnect = () => {
      setSocketConnected(true)
      setError((current) => current === 'Mainstream lost connection and is reconnecting. Your chats will resume automatically.' ? '' : current)
    }
    const onDisconnect = () => {
      setSocketConnected(false)
      setChatReady(false)
    }
    const onConnectError = (connectError) => {
      setSocketConnected(false)
      if (/authentication required|invalid or expired login session|user not found/i.test(connectError?.message || '')) {
        onLogout()
        return
      }
      setError('Mainstream lost connection and is reconnecting. Your chats will resume automatically.')
    }
    const onFriendsUpdated = () => {
      loadPeople().catch((loadError) => setError(loadError.message))
    }
    const onReceivedMessage = (message) => {
      if (message.senderId === currentUserIdRef.current) return
      if (message.groupId) {
        const groupId = message.groupId.toString()
        if (activeConversationRef.current === 'group:' + groupId) return
        setGroupUnread((current) => ({ ...current, [groupId]: (current[groupId] || 0) + 1 }))
        const group = groupsRef.current.find((item) => item._id === groupId)
        showMessageNotification(group?.name || message.groupName || 'Group message', message.text || 'New message')
        return
      }
      const friendId = message.senderId
      if (activeConversationRef.current === friendId) {
        api(`/messages/${friendId}/read`, { method: 'PATCH' })
          .then(() => setUnreadCounts((current) => ({ ...current, [friendId]: 0 })))
          .catch((loadError) => setError(loadError.message))
      } else {
        setUnreadCounts((current) => ({ ...current, [friendId]: (current[friendId] || 0) + 1 }))
        const sender = friendsRef.current.find((friend) => friend._id === friendId)
      showMessageNotification(sender?.name || 'Mainstream message', message.text || 'Sent you a message')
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
    const onGroupInvitation = (invite) => {
      setGroupInvitations((current) => current.some((item) => item.groupId === invite.groupId) ? current : [invite, ...current])
      setMessageToasts((current) => [...current, { senderId: 'invite:' + invite.groupId, senderName: invite.name, count: 1, text: invite.invitedBy + ' invited you to a group' }].slice(-3))
      showMessageNotification('Group invite: ' + invite.name, invite.invitedBy + ' invited you to join')
    }
    const onGroupCallInvite = (invite) => showMessageNotification(invite.groupName || 'Group call', invite.callerName + ' started a group call')
    const onCalendarUpdated = () => window.dispatchEvent(new Event('wish-calendar-updated'))
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.on('friends:updated', onFriendsUpdated)
    socket.on('messages:received', onReceivedMessage)
    socket.on('presence:update', onPresenceUpdate)
    socket.on('notification:new', onNotification)
    socket.on('group:invitation', onGroupInvitation)
    socket.on('voice:group:invite', onGroupCallInvite)
    socket.on('calendar:updated', onCalendarUpdated)
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('friends:updated', onFriendsUpdated)
      socket.off('messages:received', onReceivedMessage)
      socket.off('presence:update', onPresenceUpdate)
      socket.off('notification:new', onNotification)
      socket.off('group:invitation', onGroupInvitation)
      socket.off('voice:group:invite', onGroupCallInvite)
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
    if (!selectedGroup || !myId || activeView !== 'messages') return undefined
    const groupId = selectedGroup._id
    let ignore = false
    const loadingTimer = window.setTimeout(() => { if (!ignore) { setLoadingMessages(true); setChatReady(false) } }, 0)
    api('/groups/' + groupId + '/messages').then((data) => { if (!ignore) { setMessages(data.messages || []); setGroupUnread((current) => ({ ...current, [groupId]: 0 })) } }).catch((loadError) => { if (!ignore) setError(loadError.message) }).finally(() => { if (!ignore) setLoadingMessages(false) })
    const join = () => socket.emit('group:join', { groupId }, (result) => { if (ignore) return; setChatReady(!result?.error); if (result?.error) setError(result.error) })
    const onMessage = (message) => { if (message.groupId !== groupId) return; setMessages((current) => current.some((item) => item.id === message.id || item._id === message.id) ? current : [...current, message]) }
    const refresh = () => api('/groups').then((data) => { if (!ignore) setGroups(data.groups || []) }).catch(() => {})
    socket.on('group:message', onMessage); socket.on('group:members-updated', refresh); socket.on('group:details-updated', refresh); socket.on('connect', join); if (socket.connected) join()
    return () => { ignore = true; window.clearTimeout(loadingTimer); socket.off('group:message', onMessage); socket.off('group:members-updated', refresh); socket.off('group:details-updated', refresh); socket.off('connect', join) }
  }, [selectedGroup, myId, activeView, api])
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

  function handleMessagesScroll(event) {
    const element = event.currentTarget
    wasAtMessageBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120
  }

  useEffect(() => {
    const element = messagesContainerRef.current
    if (!element || !wasAtMessageBottomRef.current) return
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' })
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
      setBannerPositionX(Number(updated.bannerPositionX ?? bannerPositionX))
      setBannerPositionY(Number(updated.bannerPositionY ?? bannerPositionY))
      setBannerZoom(Number(updated.bannerZoom ?? bannerZoom))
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

  async function uploadBanner(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('banner', file)
    setError('')
    try {
      const data = await api('/users/banner', { method: 'POST', body: formData })
      setProfile(data.user)
      setBannerPositionX(50)
      setBannerPositionY(50)
      setBannerZoom(0.8)
      localStorage.setItem('wishUser', JSON.stringify(data.user))
      setNotice('Your banner has been updated!')
    } catch (uploadError) {
      setError(uploadError.message || 'Banner upload failed.')
    }
    event.target.value = ''
  }

  async function saveBannerCrop() {
    setSaving(true)
    setError('')
    try {
      const data = await api('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ bannerPositionX, bannerPositionY, bannerZoom }),
      })
      setProfile(data.user)
      localStorage.setItem('wishUser', JSON.stringify(data.user))
      setNotice('Banner framing saved.')
    } catch (saveError) {
      setError(saveError.message || 'Banner framing could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  function wishIdShareUrl() {
    return window.location.origin + '/?wishId=' + encodeURIComponent(profile.wishId || '')
  }

  async function shareWishId(channel) {
    const url = wishIdShareUrl()
    const message = 'Add me on Mainstream! My Wish ID is ' + profile.wishId + '. Find me here: ' + url
    try {
      if (channel === 'copy-id') {
        await navigator.clipboard.writeText(profile.wishId || '')
        setNotice('Wish ID copied.')
      } else if (channel === 'copy-link') {
        await navigator.clipboard.writeText(url)
        setNotice('Your Mainstream link was copied.')
      } else if (channel === 'whatsapp') {
        window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer')
      } else if (channel === 'discord') {
        window.open('https://discord.com/channels/@me', '_blank', 'noopener,noreferrer')
        await navigator.clipboard.writeText(message)
        setNotice('Invite copied. Paste it into a Discord chat.')
      }
    } catch {
      setError('Could not copy the share details. Check clipboard access and try again.')
    }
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
    if ((!text && !pendingAttachment) || (!selectedFriend && !selectedGroup) || sending) return
    if (selectedGroup) {
      setSending(true); setError('')
      try {
        let attachment
        if (pendingAttachment) { const formData = new FormData(); formData.append('file', pendingAttachment); formData.append('groupId', selectedGroup._id); const uploaded = await api('/messages/attachments', { method: 'POST', body: formData }); attachment = uploaded.attachment }
        const result = await new Promise((resolve) => socket.emit('group:send', { groupId: selectedGroup._id, text, fontStyle: messageFontStyle, ...(attachment ? { attachment } : {}) }, resolve))
        if (result?.error) throw new Error(result.error)
        setDraft(''); setPendingAttachment(null); setEmojiPickerOpen(false)
      } catch (sendError) { setError(sendError.message || 'Could not send group message.') }
      finally { setSending(false) }
      return
    }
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
      const result = await new Promise((resolve) => socket.emit(selectedGroup ? 'group:send' : 'chat:send', {
        ...(selectedGroup ? { groupId: selectedGroup._id } : { friendId: selectedFriend._id }),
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
    if ((!selectedFriend && !selectedGroup) || !remoteGifUrl || sending) return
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

  function openFriendProfile(person) {
    if (!person) return
    setEditing(false)
    setProfileUser(person)
    setNotificationOpen(false)
    setActiveView('profile')
    setError('')
  }

  function openConversation(friend) {
    setSelectedGroupId(null)
    setEditing(false)
    wasAtMessageBottomRef.current = true
    setMessages([])
    setLoadingMessages(true)
    setChatReady(false)
    setSelectedFriend(friend)
    setActiveView('messages')
    setError('')
    setNotificationOpen(false)
    setMessageToasts((current) => current.filter((toast) => toast.senderId !== friend._id))
  }

  function openGroup(group) {
    setEditing(false); setSelectedFriend(null); setSelectedGroupId(group._id); setMessages([]); setLoadingMessages(true); setChatReady(false); setActiveView('messages'); setError(''); setMessageToasts((items) => items.filter((item) => item.senderId !== 'invite:' + group._id)); setGroupUnread((current) => ({ ...current, [group._id]: 0 }))
  }
  async function reloadGroupData() { const [groupData, inviteData] = await Promise.all([api('/groups'), api('/groups/invitations')]); setGroups(groupData.groups || []); setGroupInvitations(inviteData.invitations || []) }
  async function createGroup(event) {
    event.preventDefault(); if (!groupNameDraft.trim() || groupBusy) return; setGroupBusy(true); setError('')
    try { const result = await api('/groups', { method: 'POST', body: JSON.stringify({ name: groupNameDraft, description: groupDescriptionDraft }) }); const group = result.group; for (const userId of groupInviteIds) await api('/groups/' + group._id + '/invitations', { method: 'POST', body: JSON.stringify({ userId }) }); await reloadGroupData(); setCreateGroupOpen(false); setGroupNameDraft(''); setGroupDescriptionDraft(''); setGroupInviteIds([]); openGroup(group) }
    catch (groupError) { setError(groupError.message) } finally { setGroupBusy(false) }
  }
  async function respondToGroupInvitation(groupId, action) { try { await api('/groups/' + groupId + '/invitations/respond', { method: 'POST', body: JSON.stringify({ action }) }); await reloadGroupData() } catch (groupError) { setError(groupError.message) } }
  async function inviteFriendToGroup(group, friend) { try { await api('/groups/' + group._id + '/invitations', { method: 'POST', body: JSON.stringify({ userId: friend._id }) }); setNotice('Invite sent to ' + friend.name + '.') } catch (groupError) { setError(groupError.message) } }
  async function changeGroupRole(group, member, role) { try { await api('/groups/' + group._id + '/members/' + member.user._id + '/role', { method: 'PATCH', body: JSON.stringify({ role }) }); await reloadGroupData() } catch (groupError) { setError(groupError.message) } }
  function editGroup(group) { setGroupNameDraft(group.name); setGroupDescriptionDraft(group.description || ''); setGroupDetailsOpen(true) }
  async function saveGroupDetails(event) { event.preventDefault(); if (!selectedGroup || !groupNameDraft.trim()) return; setGroupBusy(true); try { await api('/groups/' + selectedGroup._id, { method: 'PATCH', body: JSON.stringify({ name: groupNameDraft, description: groupDescriptionDraft }) }); await reloadGroupData(); setGroupDetailsOpen(false) } catch (groupError) { setError(groupError.message) } finally { setGroupBusy(false) } }
  async function enableMessageNotifications() {
    try {
      if (Capacitor.isNativePlatform()) {
        const permission = await AndroidNotifications.requestPermission()
        setDeviceNotificationsEnabled(Boolean(permission.granted))
        setNotice(permission.granted ? 'Message and invite alerts are enabled while Mainstream is connected.' : 'Allow Mainstream notifications in Android settings to receive alerts.')
        return
      }
      if (typeof Notification === 'undefined') { setNotice('Notifications are not supported in this browser.'); return }
      const permission = await Notification.requestPermission()
      setNotice(permission === 'granted' ? 'Message and invite alerts are enabled while Mainstream is connected.' : 'Allow notifications in your browser settings to receive alerts.')
    } catch (notificationError) { setNotice(notificationError.message || 'Could not enable notifications.') }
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

  function changeBackgroundThemes(enabled) {
    setBackgroundThemesEnabled(enabled)
    localStorage.setItem(`mainstreamBackgroundThemes:${themeUserKey}`, String(enabled))
  }

  function changeGlassmorphism(enabled) {
    setGlassmorphismEnabled(enabled)
    localStorage.setItem(`mainstreamGlassmorphism:${themeUserKey}`, String(enabled))
  }

  function changeConversationBannerVisibility(value) {
    const visibility = Math.max(0, Math.min(80, Number(value)))
    setConversationBannerVisibility(visibility)
    if (selectedFriend?._id) localStorage.setItem(`mainstreamConversationBannerVisibility:${themeUserKey}:${selectedFriend._id}`, String(visibility))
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
  const recentConversationByFriend = new Map(recentConversations.map((conversation) => [conversation.friendId, conversation]))
  const recentFriendOrder = new Map(recentConversations.map((conversation, index) => [conversation.friendId, index]))
  const favoriteIds = new Set(JSON.parse(localStorage.getItem('mainstreamFavorites:' + myId) || '[]'))
  const visibleMessageFriends = friends.filter((friend) => {
    const matchesSearch = !messageSearch || friend.name.toLowerCase().includes(messageSearch.toLowerCase()) || (friend.wishId || '').toLowerCase().includes(messageSearch.toLowerCase())
    const matchesFilter = messageFilter === 'all' || (messageFilter === 'unread' && unreadCounts[friend._id] > 0) || (messageFilter === 'favorites' && favoriteIds.has(friend._id)) || messageFilter === 'groups'
    return matchesSearch && matchesFilter
  }).sort((first, second) => (recentFriendOrder.get(first._id) ?? Number.MAX_SAFE_INTEGER) - (recentFriendOrder.get(second._id) ?? Number.MAX_SAFE_INTEGER))
  const visibleGroups = groups.filter((group) => (!messageSearch || group.name.toLowerCase().includes(messageSearch.toLowerCase())) && (messageFilter === 'all' || messageFilter === 'groups' || (messageFilter === 'unread' && groupUnread[group._id] > 0)))

  return (
    <div className={`wish-app ${selectedFriend || selectedGroup ? "chat-open" : ""}`} ref={appRef} data-view={activeView} data-theme={messageTheme} data-wallpaper={activeTheme.wallpaper} data-background-themes={backgroundThemesEnabled ? 'on' : 'off'} data-glassmorphism={glassmorphismEnabled ? 'on' : 'off'} data-motion={ambientMotion ? 'on' : 'off'} data-cursor={cursorTrail ? 'on' : 'off'} style={activeTheme.style}>
      {cursorTrail && activeView === 'messages' && <CursorTrail targetRef={appRef} effect={cursorEffect} />}

      {messageToasts.length > 0 && <div className="wish-message-toast-stack" aria-live="polite" aria-label="New message notifications">{messageToasts.map((toast) => <button key={toast.senderId} className="wish-message-toast" onClick={() => { const friend = friendsRef.current.find((item) => item._id === toast.senderId); if (friend) openConversation(friend) }}><span className="wish-message-toast-icon">✉</span><span><b>{toast.senderName} · {toast.count} new {toast.count === 1 ? 'message' : 'messages'}</b><small>{toast.text}</small></span><i>›</i></button>)}</div>}
      <aside className="wish-sidebar">
        <div className="wish-brand">
          <span className="wish-logo"><img src="/mainstream-mark.svg" alt="" aria-hidden="true" /></span>
          <div><h1>Mainstream</h1><p>your little universe</p></div>
        </div>

        <nav className="wish-menu" aria-label="Main navigation">
          <div className="wish-sidebar-heading">
            <p className="wish-label">YOUR FRIENDS</p>
            <button aria-label="Find friends" title="Find friends" onClick={() => navigateTo('friends')}>＋</button>
          </div>
          {activeView === 'messages' && <div className="wish-message-inbox-tools"><input type="search" value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} placeholder="Search or start a new chat" aria-label="Search conversations" /><div className="wish-message-filters" role="tablist" aria-label="Filter conversations">{['all', 'unread', 'favorites', 'groups'].map((filter) => <button type="button" role="tab" aria-selected={messageFilter === filter} className={messageFilter === filter ? 'active' : ''} key={filter} onClick={() => setMessageFilter(filter)}>{filter === 'all' ? 'All' : filter === 'unread' ? 'Unread' : filter === 'favorites' ? 'Favourites' : 'Groups ' + groups.length}</button>)}<button type="button" className="wish-create-group-button" aria-label="Create a group" onClick={() => setCreateGroupOpen(true)}>＋</button></div>{groupInvitations.map((invite) => <div className="wish-inbox-invite" key={invite.groupId}><span><b>{invite.name}</b><small>Invite from {invite.invitedBy}</small></span><button onClick={() => respondToGroupInvitation(invite.groupId, 'accept')}>Join</button><button onClick={() => respondToGroupInvitation(invite.groupId, 'decline')}>×</button></div>)}{(Capacitor.isNativePlatform() ? !deviceNotificationsEnabled : typeof Notification !== 'undefined' && Notification.permission !== 'granted') && <button className="wish-notification-opt-in" onClick={enableMessageNotifications}>🔔 Enable message alerts</button>}</div>}
          <div className="wish-friend-list">
            {visibleMessageFriends.length ? visibleMessageFriends.map((friend) => (
              <button
                className={`wish-chat-item ${selectedFriend?._id === friend._id && activeView === 'messages' ? 'selected' : ''}`}
                key={friend._id}
                onClick={() => openConversation(friend)}
              >
                <span className="wish-avatar-wrap"><Avatar person={friend} /><i className={`wish-status-dot ${onlineIds.has(friend._id) ? 'online' : ''}`} /></span>
                <span><strong>{friend.name}</strong><small>{onlineIds.has(friend._id) ? 'Online now' : friend.wishId || friend.email}</small></span>
                {unreadCounts[friend._id] > 0 && <span className="wish-unread-count">{unreadCounts[friend._id]}</span>}
              </button>
            )) : <p className="wish-empty-sidebar">{messageFilter === 'groups' ? 'Groups are listed below.' : 'No chats match this filter.'}</p>}
          </div>
          <div className="wish-sidebar-group-list"><p className="wish-label">GROUP CHATS <button type="button" onClick={() => setCreateGroupOpen(true)} aria-label="Create group">＋</button></p>{visibleGroups.map((group) => <button type="button" key={group._id} className={`wish-chat-item wish-group-chat-item ${selectedGroupId === group._id && activeView === 'messages' ? 'selected' : ''}`} onClick={() => openGroup(group)}><span className="wish-group-avatar">👥</span><span><strong>{group.name}</strong><small>{group.description || group.members.length + ' members'}</small></span>{groupUnread[group._id] > 0 && <span className="wish-unread-count">{groupUnread[group._id]}</span>}</button>)}</div>
          <p className="wish-label">YOUR SPACE</p>
          <button className={`wish-menu-item ${activeView === 'messages' ? 'active' : ''}`} onClick={() => navigateTo('messages')}>
            <span>💬</span> Messages
            {totalUnread > 0 && <span className="wish-count">{totalUnread}</span>}
          </button>
          <button className={`wish-menu-item ${activeView === 'friends' ? 'active' : ''}`} onClick={() => navigateTo('friends')}>
            <span>💗</span> Friends & discovery
            {requests.length > 0 && <span className="wish-count">{requests.length}</span>}
          </button>
          <button className={`wish-menu-item ${activeView === 'voice' ? 'active' : ''}`} onClick={() => { navigateTo('voice'); voice.refreshRooms() }}>
            <span>🎙️</span> Voice rooms
          </button>
          <button className={`wish-menu-item ${activeView === 'calendar' ? 'active' : ''}`} onClick={() => navigateTo('calendar')}>
            <span>🗓️</span> Calendar
          </button>
          <button className={`wish-menu-item ${activeView === 'gaming' ? 'active' : ''}`} onClick={() => navigateTo('gaming')}>
            <span>🎮</span> Gaming Analysis
          </button>

        </nav>

        <button className="wish-account-card" onClick={() => { setEditing(true); setError(''); setNotice('') }}>
          <Avatar person={profile} />
          <span className="wish-user-info"><strong>{profile.name || 'Mainstream User'}</strong><small>My profile</small></span>
          <span aria-hidden="true">⚙️</span>
        </button>
      </aside>

      <main className="wish-main">
        <WallpaperLayer src={activeWallpaper.image} motion={ambientMotion} enabled={backgroundThemesEnabled} />
        <header className="wish-header">
          <div className={activeView === 'messages' && (selectedFriend || selectedGroup) ? 'wish-header-copy is-active-chat' : 'wish-header-copy'}>
            {activeView === 'messages' && (selectedFriend || selectedGroup) && <div className="wish-mobile-active-chat-header" style={{ display: "flex", alignItems: "center", width: "100%", minWidth: 0, minHeight: 56, gap: 10 }}>
              
              {selectedFriend ? <button type="button" className="wish-mobile-chat-avatar" aria-label={`Open ${selectedFriend.name} profile`} onClick={() => openFriendProfile(selectedFriend)}><Avatar person={selectedFriend} /></button> : <span className="wish-mobile-chat-avatar"><span className="wish-avatar wish-avatar-fallback">{selectedGroup?.name?.charAt(0)?.toUpperCase() || 'G'}</span></span>}
              <span className="wish-mobile-chat-identity"><strong>{selectedFriend?.name || selectedGroup?.name}</strong><small>{selectedFriend?.wishId || selectedFriend?.mainstreamId || (selectedGroup ? `${selectedGroup.members.length} members` : '')}</small></span>
              <button type="button" className="wish-mobile-chat-back-button" aria-label="Back to messages" title="Back to messages" onClick={() => { const target = selectedFriendId || (selectedGroupId ? `group:${selectedGroupId}` : ''); if (window.history.state?.mainstreamChatTarget === target) window.history.back(); else { setSelectedFriend(null); setSelectedGroupId(null); setMessages([]); setError(''); setActiveView('messages') } }} style={{ display: "inline-flex", flex: "0 0 auto", alignItems: "center", justifyContent: "center", gap: 5, width: 64, minWidth: 64, minHeight: 38, marginLeft: "auto", padding: "0 8px", border: "1px solid #c8d7e1", borderRadius: 12, background: "#fff", color: "#20394b", fontSize: 12, fontWeight: 800, lineHeight: 1, boxShadow: "0 3px 12px rgba(32,57,75,.12)", position: "relative", zIndex: 6, visibility: "visible", opacity: 1 }}><span aria-hidden="true" style={{ fontSize: 18 }}>←</span><span style={{ color: "#20394b", fontSize: 12 }}>Chats</span></button>
            </div>}
            <span className="wish-eyebrow">YOUR PEOPLE, YOUR SPACE</span>
            <h2>{editing ? 'My Profile' : activeView === 'profile' ? (profileUser?.name || 'Friend profile') : activeView === 'friends' ? 'Find your people' : activeView === 'voice' ? 'Voice rooms' : activeView === 'calendar' ? 'Friends calendar' : activeView === 'gaming' ? 'Gaming Analysis' : selectedFriend?.name || selectedGroup?.name || 'Messages'}</h2>
            <p>{editing ? 'Update your profile, banner, and Mainstream ID.' : activeView === 'profile' ? 'A little more about your friend.' : activeView === 'friends'
              ? 'Discover friends by name, email, or Mainstream ID.'
              : activeView === 'voice' ? 'Talk live with friends while you play.'
                : activeView === 'calendar' ? 'Plan events together and keep everyone in the loop.'
                : activeView === 'gaming' ? 'Your crew’s hardware and live gaming stats.'
                : selectedFriend ? `A little corner just for you and ${selectedFriend.name}.` : selectedGroup ? selectedGroup.description || `${selectedGroup.members.length} members · ${selectedGroup.currentRole}` : 'Connect with a friend to start a conversation.'}</p>
          </div>
          <div className="wish-header-actions">
            <div className="wish-notification-wrap" ref={notificationWrapRef}>
              <button className="wish-notification-button" aria-label={`Notifications${unreadNotificationTotal ? `, ${unreadNotificationTotal} unread` : ''}`} aria-expanded={notificationOpen} onClick={() => setNotificationOpen((open) => !open)}>♢{unreadNotificationTotal > 0 && <i>{unreadNotificationTotal}</i>}</button>
              {notificationOpen && <aside className="wish-notification-popper"><div><strong>Notifications</strong><span>{unreadNotificationTotal} unread</span></div>{unreadMessageFriends.map((friend) => <button className="wish-message-notification unread" key={`message-${friend._id}`} onClick={() => openConversation(friend)}><Avatar person={friend} /><span><b>{friend.name}</b><small>{unreadCounts[friend._id]} new {unreadCounts[friend._id] === 1 ? 'message' : 'messages'}</small></span><i>›</i></button>)}{notifications.map((item) => <button className={!item.readAt ? 'unread' : ''} key={item._id} onClick={() => openNotification(item)}><b>{item.title}</b><span>{item.message}</span><small>Created by {item.createdByName} · {new Date(item.startsAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></button>)}{!unreadMessageFriends.length && !notifications.length && <p>You’re all caught up.</p>}</aside>}
            </div>
            {selectedFriend && activeView === 'messages' && <span className={`wish-connection ${socketConnected ? 'online' : ''}`}>{socketConnected ? 'Live chat' : 'Connecting…'}</span>}
            {activeView === 'messages' && <button className={`wish-theme-trigger ${showThemePicker ? 'active' : ''}`} aria-expanded={showThemePicker} onClick={() => setShowThemePicker((shown) => !shown)}>✦ Themes</button>}
            <button className="wish-profile-button" onClick={() => { setEditing(true); setError(''); setNotice('') }}>My Profile</button>
          </div>
        </header>

        {activeView === 'messages' && friends.length > 0 && <nav className="wish-mobile-friend-strip" aria-label="Your friends">
          {friends.map((friend) => <button className={selectedFriend?._id === friend._id ? 'selected' : ''} key={friend._id} onClick={() => openConversation(friend)} aria-label={`Chat with ${friend.name}`}>
            <Avatar person={friend} /><span>{friend.name}</span>{unreadCounts[friend._id] > 0 && <i>{unreadCounts[friend._id]}</i>}
          </button>)}
        </nav>}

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
            backgroundThemesEnabled={backgroundThemesEnabled}
            onBackgroundThemesChange={changeBackgroundThemes}
            glassmorphismEnabled={glassmorphismEnabled}
            onGlassmorphismChange={changeGlassmorphism}
            friendBannerAvailable={Boolean(selectedFriend?.banner)}
            conversationBannerVisibility={conversationBannerVisibility}
            onConversationBannerVisibilityChange={changeConversationBannerVisibility}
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
              <div className="wish-banner-editor">
                <label>Profile banner</label>
                <div className="wish-banner-preview" style={profileBannerStyle(profile)}>
                  {profile.banner && <img className="wish-banner-subject" src={imageUrl(profile.banner)} style={bannerImageStyle({ ...profile, bannerPositionX, bannerPositionY, bannerZoom })} alt="" />}
                  <span>{profile.banner ? 'Preview your banner crop' : 'Choose a banner image for your profile'}</span>
                </div>
                <label className="wish-upload-button">Change banner<input ref={bannerInputRef} type="file" accept="image/*" onChange={uploadBanner} hidden /></label>
                <small>Phone and portrait photos are supported · up to 5 MB</small>
                {profile.banner && <div className="wish-banner-crop-controls">
                  <label>Horizontal focus <input aria-label="Banner horizontal focus" type="range" min="0" max="100" value={bannerPositionX} onChange={(event) => setBannerPositionX(Number(event.target.value))} /></label>
                  <label>Vertical focus <input aria-label="Banner vertical focus" type="range" min="0" max="100" value={bannerPositionY} onChange={(event) => setBannerPositionY(Number(event.target.value))} /></label>
                  <label>Zoom <input aria-label="Banner zoom" type="range" min="0.45" max="2.4" step="0.05" value={bannerZoom} onChange={(event) => setBannerZoom(Number(event.target.value))} /></label>
                  <button type="button" className="wish-save" disabled={saving} onClick={saveBannerCrop}>{saving ? 'Saving…' : 'Save banner framing'}</button>
                </div>}
              </div>
              <label htmlFor="profile-name">Your name</label>
              <input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={40} />
              <label htmlFor="profile-bio">Your bio</label>
              <textarea id="profile-bio" value={bio} onChange={(event) => setBio(event.target.value)} maxLength={160} rows={4} />
              <label>Your unique Mainstream ID</label>
              <div className="wish-id-box"><span>{profile.wishId || 'Not assigned'}</span><button type="button" onClick={() => shareWishId('copy-id')}>Copy ID</button></div>
              <div className="wish-share-id">
                <div><strong>Share your Mainstream</strong><small>Friends can open your profile link and find you by Wish ID.</small></div>
                <div className="wish-share-id-actions">
                  <button type="button" onClick={() => shareWishId('copy-link')}>Copy link</button>
                  <button type="button" onClick={() => shareWishId('whatsapp')}>WhatsApp</button>
                  <button type="button" onClick={() => shareWishId('discord')}>Discord</button>
                </div>
              </div>
              <div className="wish-profile-actions">
                <button type="button" className="wish-cancel" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="wish-save" disabled={saving}>{saving ? 'Saving...' : 'Save profile ✨'}</button>
              </div>
            </form>
            <div className="wish-profile-logout">
              <button type="button" onClick={onLogout}>Log out of Mainstream</button>
            </div>
          </section>
        ) : activeView === 'profile' && profileUser ? (
          <section className="wish-profile-view">
            <button className="wish-profile-back" type="button" onClick={() => navigateTo('messages')}>← Back to messages</button>
            <article className="wish-public-profile">
              <div className="wish-public-profile-banner" style={profileBannerStyle(profileUser)} aria-label={`${profileUser.name}'s banner`}>{profileUser.banner && <img className="wish-banner-subject" src={imageUrl(profileUser.banner)} style={bannerImageStyle(profileUser)} alt="" />}</div>
              <div className="wish-public-profile-content">
                <Avatar person={profileUser} className="wish-public-profile-avatar" />
                <div className="wish-public-profile-heading">
                  <div><span>MAINSTREAM PROFILE</span><h2>{profileUser.name}</h2><small>{profileUser.wishId || 'Mainstream friend'}</small></div>
                  {friendIds.has(profileUser._id) ? <button className="wish-add-button" type="button" onClick={() => openConversation(profileUser)}>Message {profileUser.name.split(' ')[0]} ✦</button> : <button className="wish-add-button" type="button" disabled={busyId === profileUser._id} onClick={() => sendFriendRequest(profileUser)}>{pendingTargetIds.has(profileUser._id) ? 'Request sent' : '＋ Add friend'}</button>}
                </div>
                <section className="wish-profile-about"><span>ABOUT</span><h3>A little about {profileUser.name.split(' ')[0]}</h3><p>{profileUser.bio || 'This friend has not added an about message yet.'}</p></section>
              </div>
            </article>
          </section>
        ) : activeView === 'calendar' ? (
          <CalendarView api={api} friends={friends} userId={myId} onShare={shareEventInChat} jumpToEventId={calendarTargetEventId} onJumpConsumed={clearCalendarTarget} />
        ) : activeView === 'voice' ? (
          <VoicePanel voice={voice} onBack={() => navigateTo('messages')} />
        ) : activeView === 'gaming' ? (
          <GamingAnalysis api={api} friends={friends} userId={myId} />
        ) : activeView === 'friends' ? (
          <section className="wish-discovery-view">
            <div className="wish-discovery-card wish-existing-friends">
              <div className="wish-section-heading"><div><span>YOUR CIRCLE</span><h3>Friends <b className="wish-inline-count">{friends.length}</b></h3></div></div>
              {friends.length ? <div className="wish-friends-grid">{friends.map((friend) => (
                <article className="wish-friend-card" key={friend._id}>
                  <button type="button" className="wish-profile-picture-link" aria-label={`View ${friend.name}'s profile`} onClick={() => openFriendProfile(friend)}><Avatar person={friend} className="wish-friend-card-avatar" /></button>
                  <strong>{friend.name}</strong><span>{friend.wishId || friend.email}</span>
                  {friend.bio && <p>{friend.bio}</p>}
                  <button className="wish-add-button" onClick={() => openConversation(friend)}>Message ✦</button>
                </article>
              ))}</div> : <p className="wish-help-text">Your circle starts with a friend request. Search above to find someone.</p>}
            </div>
            <div className="wish-discovery-card">
              <div className="wish-section-heading"><div><span>DISCOVERY</span><h3>Find a friend</h3></div><span className="wish-sparkle">✦</span></div>
              <div className="wish-search-box"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, Gmail, or Mainstream ID" aria-label="Search people" /><button onClick={() => setQuery('')} disabled={!query}>Clear</button></div>
              {query.trim().length < 2 ? <p className="wish-help-text">Type at least 2 characters to discover people.</p> : searching ? <p className="wish-help-text">Looking for your people…</p> : (
                <div className="wish-person-list">
                  {searchResults.filter((person) => !friendIds.has(person._id)).map((person) => {
                    const hasIncoming = incomingIds.has(person._id)
                    const isPending = pendingTargetIds.has(person._id)
                    return (
                      <article className="wish-person-row" key={person._id}>
                        <button type="button" className="wish-profile-picture-link" aria-label={`View ${person.name}'s profile`} onClick={() => openFriendProfile(person)}><Avatar person={person} /></button>
                        <div className="wish-person-details"><strong>{person.name}</strong><span>{person.wishId || person.email}</span>{person.bio && <small>{person.bio}</small>}</div>
                        {hasIncoming ? <button className="wish-secondary-action" onClick={() => { navigateTo('friends'); document.getElementById('incoming-requests')?.scrollIntoView({ behavior: 'smooth' }) }}>Respond to request</button>
                          : <button className="wish-add-button" disabled={isPending || busyId === person._id} onClick={() => sendFriendRequest(person)}>{isPending ? 'Request sent' : busyId === person._id ? 'Sending…' : '＋ Add friend'}</button>}
                      </article>
                    )
                  })}
                  {!searchResults.length && <p className="wish-help-text">No people found. Try a name, Gmail address, or Mainstream ID.</p>}
                </div>
              )}
            </div>

            <div className="wish-request-grid">
              <div className="wish-discovery-card" id="incoming-requests">
                <div className="wish-section-heading"><div><span>WAITING FOR YOU</span><h3>Friend requests <b className="wish-inline-count">{requests.length}</b></h3></div></div>
                {requests.length ? <div className="wish-person-list">{requests.map((request) => (
                  <article className="wish-person-row compact" key={request._id}>
                    <button type="button" className="wish-profile-picture-link" aria-label={`View ${request.from?.name || 'friend'}'s profile`} onClick={() => openFriendProfile(request.from)}><Avatar person={request.from} /></button>
                    <div className="wish-person-details"><strong>{request.from?.name || 'Mainstream friend'}</strong><span>{request.from?.wishId || request.from?.email}</span></div>
                    <div className="wish-request-actions"><button className="wish-add-button" disabled={busyId === request._id} onClick={() => respondToRequest(request, 'accept')}>Accept</button><button className="wish-decline-button" disabled={busyId === request._id} onClick={() => respondToRequest(request, 'reject')}>Decline</button></div>
                  </article>
                ))}</div> : <p className="wish-help-text">No new requests right now. You’re all caught up.</p>}
              </div>

              <div className="wish-discovery-card">
                <div className="wish-section-heading"><div><span>ON THEIR WAY</span><h3>Sent requests</h3></div></div>
                {sentRequests.length ? <div className="wish-person-list">{sentRequests.map((request) => (
                  <article className="wish-person-row compact" key={request._id}>
                    <button type="button" className="wish-profile-picture-link" aria-label={`View ${request.to?.name || 'friend'}'s profile`} onClick={() => openFriendProfile(request.to)}><Avatar person={request.to} /></button>
                    <div className="wish-person-details"><strong>{request.to?.name || 'Mainstream friend'}</strong><span>{request.to?.wishId || request.to?.email}</span></div>
                    <span className="wish-pending-label">Pending</span>
                  </article>
                ))}</div> : <p className="wish-help-text">Requests you send will show up here.</p>}
              </div>
            </div>


          </section>
        ) : (
          <section className="wish-chat-area">
            {selectedFriend?.banner && <div className="wish-conversation-banner" aria-hidden="true" style={{ '--conversation-banner-opacity': conversationBannerVisibility / 100 }}><img src={imageUrl(selectedFriend.banner)} style={bannerImageStyle(selectedFriend)} alt="" /></div>}
            {(selectedFriend || selectedGroup) ? (
              <>
                <div className="wish-conversation-heading">
                  <button type="button" className="wish-chat-back" aria-label="Back to conversations" onClick={() => { const target = selectedFriendId || (selectedGroupId ? `group:${selectedGroupId}` : ''); if (window.history.state?.mainstreamChatTarget === target) window.history.back(); else { setSelectedFriend(null); setSelectedGroupId(null); setMessages([]); setError(''); setActiveView('messages') } }}>← <span className="wish-chat-back-label">Back</span></button>
                  {selectedFriend ? <button type="button" className="wish-profile-picture-link wish-conversation-avatar" aria-label={"View " + selectedFriend.name + " profile"} onClick={() => openFriendProfile(selectedFriend)}><Avatar person={selectedFriend} /></button> : <span className="wish-group-avatar wish-conversation-avatar">👥</span>}
                  <div className="wish-conversation-title"><strong>{selectedGroup?.name || selectedFriend?.name}</strong><span>{selectedGroup ? selectedGroup.members.length + " members · " + selectedGroup.currentRole : onlineIds.has(selectedFriend._id) ? "Online now" : selectedFriend.wishId || selectedFriend.email}</span>{selectedGroup?.description && <small>{selectedGroup.description}</small>}</div>
                  {selectedGroup ? <><button className="wish-call-button" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startGroupCall(selectedGroup)}>♩ Group call</button>{selectedGroup.currentRole === "admin" && <button type="button" onClick={() => editGroup(selectedGroup)}>Group details</button>}{selectedGroup.currentRole !== "member" && <button type="button" onClick={() => setManageGroupOpen(true)}>＋ Invite</button>}{selectedGroup.currentRole === "admin" && <button type="button" onClick={() => setManageGroupOpen(true)}>Members & roles</button>}</> : <><button className="wish-call-button" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startCall(selectedFriend)}>♩ Voice call</button><button className="wish-listen-button" disabled={!socketConnected || Boolean(voice.callState) || Boolean(voice.room)} onClick={() => voice.startCall(selectedFriend, true)}>Call listen-only</button><button onClick={() => navigateTo("friends")}>View friends</button></>}
                </div>
                <div className="wish-messages" ref={messagesContainerRef} onScroll={handleMessagesScroll} aria-live="polite">
                  {loadingMessages ? <div className="wish-chat-empty"><span>✦</span><p>Opening your conversation…</p></div>
                    : messages.length ? messages.map((item) => {
                      const mine = item.senderId === myId || item.senderId?.toString() === myId?.toString()
                      const attachmentUrl = item.attachment?.url?.startsWith('/') ? `${API_ORIGIN}${item.attachment.url}` : item.attachment?.url || ''
                      const isImage = item.attachment?.mimeType?.startsWith('image/')
                      const isRemoteGif = isImage && /^https:\/\/(?:media\d*|i)\.giphy\.com\//i.test(item.attachment.url)
                      const isAudio = item.attachment?.mimeType?.startsWith('audio/')
                      return <div className={`wish-message ${mine ? 'mine' : 'theirs'} ${item.type === 'event' ? 'wish-event-message' : ''}`} key={item.id || item._id}>
                        <span>{mine ? 'You' : (item.senderName || (selectedGroup ? selectedGroup.members.find((member) => member.user._id === item.senderId)?.user.name : selectedFriend?.name) || selectedFriend?.name || 'Group member')}</span>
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
                    }) : <div className="wish-chat-empty"><span>🌷</span><h3>{selectedGroup ? 'Start the ' + selectedGroup.name + ' conversation' : 'Say hello to ' + selectedFriend?.name}</h3><p>Your messages will stay here so you can pick up anytime.</p></div>}
                </div>
                <div className="wish-message-composer-tools">
                  <button type="button" className={emojiPickerOpen ? 'active' : ''} aria-label="Emoji keyboard" aria-expanded={emojiPickerOpen} onClick={() => { setGifPickerOpen(false); setEmojiPickerOpen((open) => !open) }}>😊 <span>Emoji</span></button>
                  <button type="button" aria-label="Attach photo, file, or audio" onClick={() => attachmentInputRef.current?.click()}>＋ <span>Attach</span></button>
                  <button type="button" className={gifPickerOpen ? 'active' : ''} aria-label="Search GIFs online" aria-expanded={gifPickerOpen} onClick={() => { setEmojiPickerOpen(false); setGifPickerOpen((open) => !open) }}>GIF <span>Search</span></button>
                  <button type="button" className={recordingAudio ? 'recording' : ''} aria-label={recordingAudio ? 'Stop voice message recording' : 'Record a voice message'} onClick={toggleAudioRecording}>{recordingAudio ? '■ Stop' : '🎙 Voice'}</button>
                  <select aria-label="Message font style" value={messageFontStyle} onChange={(event) => setMessageFontStyle(event.target.value)}>
                    <option value="default">Font: Default</option><option value="serif">Serif</option><option value="mono">Mono</option><option value="cursive">Cursive</option><option value="italic">Italic</option>
                  </select>
                  <input ref={attachmentInputRef} type="file" accept="image/*,.pdf,.txt,.csv,.docx,.xlsx,.pptx,.mp3,.wav,.ogg,.m4a,.webm" onChange={selectMessageAttachment} hidden />
                </div>
                {emojiPickerOpen && <div className="wish-emoji-picker"><Suspense fallback={<p className="wish-gif-status">Loading emoji keyboard…</p>}><EmojiPicker onEmojiClick={(emoji) => setDraft((current) => `${current}${emoji.emoji}` )} colorScheme="light" width="100%" height={360} searchPlaceHolder="Search thousands of emojis" previewConfig={{ showPreview: false }} suggestedEmojisMode="frequent" lazyLoadEmojis /></Suspense></div>}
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
                  <input style={MESSAGE_FONT_STYLES[messageFontStyle] || MESSAGE_FONT_STYLES.default} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={recordingAudio ? 'Recording voice message…' : 'Write ' + (selectedGroup?.name || selectedFriend?.name) + ' a message…'} maxLength={2000} aria-label="Message" />
                  <button type="submit" disabled={(!draft.trim() && !pendingAttachment) || sending || !chatReady}>{sending ? 'Sending…' : 'Send ✨'}</button>
                </form>
              </>
            ) : (
              <div className="wish-inbox-view">
                <div className="wish-inbox-search-row"><input type="search" value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} placeholder="⌕  Search or start a new chat" aria-label="Search chats" /><button type="button" onClick={() => setCreateGroupOpen(true)} aria-label="Create a group" title="Create group">＋</button></div>
                <div className="wish-inbox-filter-row" role="tablist" aria-label="Filter chats">{["all", "unread", "favorites", "groups"].map((filter) => <button type="button" role="tab" aria-selected={messageFilter === filter} className={messageFilter === filter ? "active" : ""} key={filter} onClick={() => setMessageFilter(filter)}>{filter === "all" ? "All" : filter === "unread" ? "Unread" : filter === "favorites" ? "Favourites" : "Groups " + groups.length}</button>)}</div>
                {groupInvitations.length > 0 && <section className="wish-inbox-invites"><strong>Group invitations</strong>{groupInvitations.map((invite) => <article key={invite.groupId}><span>👥</span><div><b>{invite.name}</b><small>Invited by {invite.invitedBy}</small></div><button onClick={() => respondToGroupInvitation(invite.groupId, "accept")}>Join</button><button onClick={() => respondToGroupInvitation(invite.groupId, "decline")}>×</button></article>)}</section>}
                <div className="wish-inbox-conversations">{visibleGroups.map((group) => <button type="button" className="wish-inbox-conversation" key={group._id} onClick={() => openGroup(group)}><span className="wish-group-avatar">👥</span><span className="wish-inbox-conversation-copy"><strong>{group.name}</strong><small>{group.description || group.members.length + " members"}</small></span>{groupUnread[group._id] > 0 && <i>{groupUnread[group._id]}</i>}</button>)}{visibleMessageFriends.map((friend) => { const preview = recentConversationByFriend.get(friend._id)?.lastMessage; const previewText = preview ? (preview.senderId === myId ? 'You: ' : '') + (preview.text || (preview.attachmentName ? `📎 ${preview.attachmentName}` : preview.eventTitle ? `📅 ${preview.eventTitle}` : preview.attachmentMimeType?.startsWith('audio/') ? '🎤 Voice message' : 'New message')) : unreadCounts[friend._id] ? `${unreadCounts[friend._id]} unread messages` : friend.wishId || 'Start a conversation'; return <button type="button" className="wish-inbox-conversation" key={friend._id} onClick={() => openConversation(friend)}><Avatar person={friend} /><span className="wish-inbox-conversation-copy"><strong>{friend.name}</strong><small>{previewText}</small></span><span className="wish-inbox-presence">{preview ? new Date(preview.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : onlineIds.has(friend._id) ? 'Online' : ''}</span>{unreadCounts[friend._id] > 0 && <i>{unreadCounts[friend._id]}</i>}</button> })}{visibleGroups.length === 0 && visibleMessageFriends.length === 0 && <div className="wish-inbox-empty"><span>💌</span><h2>Your chats, all in one place</h2><p>Choose a filter, search for someone, or create a group.</p><button type="button" onClick={() => setCreateGroupOpen(true)}>＋ Create a group</button></div>}</div>
                {typeof Notification !== "undefined" && Notification.permission !== "granted" && <button className="wish-notification-opt-in" onClick={enableMessageNotifications}>🔔 Enable message alerts</button>}
              </div>
            )}
          </section>
        )}
      </main>

      {createGroupOpen && <div className="wish-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateGroupOpen(false) }}><form className="wish-group-create-modal" role="dialog" aria-modal="true" aria-labelledby="wish-create-group-title" onSubmit={createGroup}>
        <header><div><span className="wish-eyebrow">BRING YOUR CIRCLE TOGETHER</span><h2 id="wish-create-group-title">Create a group</h2></div><button type="button" onClick={() => setCreateGroupOpen(false)} aria-label="Close">×</button></header>
        <label>Group name<input autoFocus value={groupNameDraft} onChange={(event) => setGroupNameDraft(event.target.value)} placeholder="Weekend plans" maxLength={60} required /></label>
        <label>Description<textarea value={groupDescriptionDraft} onChange={(event) => setGroupDescriptionDraft(event.target.value)} placeholder="What is this group for?" maxLength={500} rows={3} /></label>
        <fieldset><legend>Invite friends</legend>{friends.map((friend) => <label key={friend._id} className="wish-group-invite-option"><input type="checkbox" checked={groupInviteIds.includes(friend._id)} onChange={(event) => setGroupInviteIds((ids) => event.target.checked ? [...ids, friend._id] : ids.filter((id) => id !== friend._id))} /><Avatar person={friend} /><span>{friend.name}</span></label>)}{friends.length === 0 && <p>Add friends before creating a group.</p>}</fieldset>
        <footer><button type="button" onClick={() => setCreateGroupOpen(false)}>Cancel</button><button type="submit" disabled={groupBusy || !groupNameDraft.trim()}>{groupBusy ? "Creating…" : "Create group"}</button></footer>
      </form></div>}
      {groupDetailsOpen && selectedGroup && selectedGroup.currentRole === "admin" && <div className="wish-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setGroupDetailsOpen(false) }}><form className="wish-group-create-modal" role="dialog" aria-modal="true" aria-labelledby="wish-group-details-title" onSubmit={saveGroupDetails}>
        <header><div><span className="wish-eyebrow">GROUP SETTINGS</span><h2 id="wish-group-details-title">Edit group</h2></div><button type="button" onClick={() => setGroupDetailsOpen(false)} aria-label="Close">×</button></header>
        <label>Group name<input autoFocus value={groupNameDraft} onChange={(event) => setGroupNameDraft(event.target.value)} maxLength={60} required /></label>
        <label>Description<textarea value={groupDescriptionDraft} onChange={(event) => setGroupDescriptionDraft(event.target.value)} maxLength={500} rows={4} placeholder="What is this group for?" /></label>
        <footer><button type="button" onClick={() => setGroupDetailsOpen(false)}>Cancel</button><button type="submit" disabled={groupBusy || !groupNameDraft.trim()}>{groupBusy ? "Saving…" : "Save changes"}</button></footer>
      </form></div>}
      {manageGroupOpen && selectedGroup && <div className="wish-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setManageGroupOpen(false) }}><section className="wish-group-create-modal wish-group-manage-modal" role="dialog" aria-modal="true" aria-labelledby="wish-manage-group-title">
        <header><div><span className="wish-eyebrow">GROUP MEMBERS</span><h2 id="wish-manage-group-title">{selectedGroup.name}</h2></div><button type="button" onClick={() => setManageGroupOpen(false)} aria-label="Close">×</button></header>
        <p>{selectedGroup.description || "Invite your friends to this conversation."}</p>
        <div className="wish-group-member-list">{selectedGroup.members.map((member) => <div className="wish-group-member-row" key={member.user._id}><Avatar person={member.user} /><span><strong>{member.user.name}</strong><small>{member.role}</small></span>{selectedGroup.currentRole === "admin" && member.role !== "admin" && <select aria-label={"Role for " + member.user.name} value={member.role} onChange={(event) => changeGroupRole(selectedGroup, member, event.target.value)}><option value="member">Member</option><option value="moderator">Moderator</option></select>}</div>)}</div>
        {selectedGroup.currentRole !== "member" && <><label>Invite a friend<select value="" onChange={(event) => { const friend = friends.find((item) => item._id === event.target.value); if (friend) inviteFriendToGroup(selectedGroup, friend) }}><option value="">Choose a friend…</option>{friends.filter((friend) => !selectedGroup.members.some((member) => member.user._id === friend._id)).map((friend) => <option value={friend._id} key={friend._id}>{friend.name}</option>)}</select></label><p className="wish-group-help">Invited friends will see a join request in Messages.</p></>}
        <footer><button type="button" onClick={() => setManageGroupOpen(false)}>Done</button></footer>
      </section></div>}
      {voice.incomingGroupCall && <div className="wish-call-backdrop"><section className="wish-call-dialog" role="dialog" aria-modal="true" aria-label="Incoming group call"><span className="wish-call-orb">♫</span><span className="wish-eyebrow">{voice.incomingGroupCall.groupName}</span><h2>{voice.incomingGroupCall.callerName} started a group call</h2><p>Join the conversation with your group.</p><div><button className="wish-accept-call" onClick={voice.joinGroupCall}>Join call</button><button className="wish-decline-call" onClick={voice.dismissGroupCall}>Not now</button></div></section></div>}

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
          {voice.room && activeScreenShareId && <button type="button" className="wish-view-screen-button" onClick={() => setScreenViewerOpen(true)}>View shared screen</button>}
          {voice.room && <div className="wish-voice-dock-videos" aria-label="Live room video">
            {Object.entries(voice.remoteStreams).filter(([, stream]) => stream.getVideoTracks().some((track) => track.readyState === 'live')).map(([peerId, stream]) => <VoiceVideo key={peerId} stream={stream} muted />)}
            {voice.localStream?.getVideoTracks().some((track) => track.readyState === 'live') && <VoiceVideo stream={voice.localStream} muted />}
          </div>}
          {voice.room && !voice.listenOnly && <button onClick={voice.toggleMute}>{voice.muted ? 'Unmute' : 'Mute'}</button>}
          {voice.room && <button onClick={voice.toggleCamera} disabled={voice.sharingScreen} title={voice.sharingScreen ? 'Stop screen sharing before changing the camera' : undefined}>{voice.cameraOn ? 'Camera off' : 'Video'}</button>}
          {voice.room && <button onClick={voice.toggleScreenShare}>{voice.sharingScreen ? 'Stop share' : 'Share screen'}</button>}
          <button className="wish-leave-voice" onClick={voice.endVoice}>Leave</button>
        </aside>
      )}
      {screenViewerOpen && activeScreenShareId && <ScreenShareViewer name={activeScreenShareName} stream={activeScreenShareStream} image={activeScreenShareImage} onClose={() => setScreenViewerOpen(false)} />}
    </div>
  )
}
