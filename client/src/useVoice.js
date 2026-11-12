import { useEffect, useRef, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import socket from './socket'

const AndroidScreenShare = registerPlugin('AndroidScreenShare')

const peerConfig = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  iceCandidatePoolSize: 4,
}

const API = import.meta.env.VITE_API_URL || 'https://wish-social-5ceg.onrender.com/api'

export default function useVoice(userId) {
  const [rooms, setRooms] = useState([])
  const [room, setRoom] = useState(null)
  const [localStream, setLocalStream] = useState(null)
  const [remoteStreams, setRemoteStreams] = useState({})
  const [listenOnly, setListenOnly] = useState(false)
  const [muted, setMuted] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [sharingScreen, setSharingScreen] = useState(false)
  const [screenFrames, setScreenFrames] = useState({})
  const [screenShareIds, setScreenShareIds] = useState([])
  const [roomMessages, setRoomMessages] = useState([])
  const [callState, setCallState] = useState('')
  const [incomingCall, setIncomingCall] = useState(null)
  const [incomingGroupCall, setIncomingGroupCall] = useState(null)
  const [error, setError] = useState('')
  const [turnConfigured, setTurnConfigured] = useState(null)

  const currentRoomRef = useRef(null)
  const currentCallRef = useRef(null)
  const joiningRoomRef = useRef(false)
  const joinAttemptRef = useRef(0)
  const localStreamRef = useRef(null)
  const screenStreamRef = useRef(null)
  const androidScreenRef = useRef(false)
  const androidFrameListenerRef = useRef(null)
  const androidStoppedListenerRef = useRef(null)
  const cameraTrackRef = useRef(null)
  const listenOnlyRef = useRef(false)
  const peersRef = useRef(new Map())
  const candidateQueueRef = useRef(new Map())
  const iceServersRef = useRef(peerConfig.iceServers)

  async function loadIceServers() {
    const token = localStorage.getItem('wishToken')
    if (!token) return

    try {
      const response = await fetch(`${API}/voice/ice-servers`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) return
      const data = await response.json()
      setTurnConfigured(Boolean(data.turnConfigured))
      if (Array.isArray(data.iceServers) && data.iceServers.length) {
        iceServersRef.current = data.iceServers
      }
    } catch {
      // Keep the public STUN fallback when the ICE configuration endpoint is unavailable.
    }
  }

  function refreshRooms() {
    if (!socket.connected) return
    socket.emit('voice:rooms:list', (result) => setRooms(result?.rooms || []))
  }

  function resetLocalVoice() {
    const roomId = currentRoomRef.current?.id
    if (roomId) socket.emit('voice:screen:stop', { roomId })
    if (androidScreenRef.current) {
      androidScreenRef.current = false
      AndroidScreenShare.stop().catch(() => {})
      androidFrameListenerRef.current?.remove()
      androidFrameListenerRef.current = null
      androidStoppedListenerRef.current?.remove()
      androidStoppedListenerRef.current = null
    }
    joinAttemptRef.current += 1
    joiningRoomRef.current = false
    for (const peer of peersRef.current.values()) peer.close()
    peersRef.current.clear()
    candidateQueueRef.current.clear()
    screenStreamRef.current?.getTracks().forEach((track) => { track.onended = null })
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    screenStreamRef.current?.getTracks().forEach((track) => track.stop())
    screenStreamRef.current = null
    cameraTrackRef.current = null
    localStreamRef.current = null
    listenOnlyRef.current = false
    currentRoomRef.current = null
    currentCallRef.current = null
    setLocalStream(null)
    setListenOnly(false)
    setRemoteStreams({})
    setRoom(null)
    setMuted(false)
    setCameraOn(false)
    setSharingScreen(false)
    setScreenFrames({})
    setScreenShareIds([])
    setRoomMessages([])
    setCallState('')
    setIncomingCall(null)
  }

  function makePeerConnection(peerId, roomId) {
    const existing = peersRef.current.get(peerId)
    if (existing) return existing

    const connection = new RTCPeerConnection({ ...peerConfig, iceServers: iceServersRef.current })
    const tracks = localStreamRef.current?.getTracks() || []
    if (tracks.length) tracks.forEach((track) => connection.addTrack(track, localStreamRef.current))
    else connection.addTransceiver('audio', { direction: 'recvonly' })
    connection.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit('voice:signal', { roomId, toUserId: peerId, candidate })
    }
    connection.ontrack = (event) => {
      setRemoteStreams((current) => {
        const tracks = event.streams?.[0]?.getTracks() || [event.track]
        const merged = new Map([...(current[peerId]?.getTracks() || []), ...tracks].map((track) => [track.id, track]))
        return { ...current, [peerId]: new MediaStream([...merged.values()]) }
      })
    }
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === 'connected' && currentRoomRef.current?.directCall) {
        setCallState('connected')
      }
      if (connection.connectionState === 'failed') {
        connection.close()
        peersRef.current.delete(peerId)
        setRemoteStreams((current) => {
          const next = { ...current }
          delete next[peerId]
          return next
        })
        setError('Voice connection failed. Check your network and try joining again.')
      }
    }
    peersRef.current.set(peerId, connection)
    return connection
  }

  async function createOffer(peerId, roomId) {
    const connection = makePeerConnection(peerId, roomId)
    if (connection.signalingState !== 'stable') return
    try {
      const offer = await connection.createOffer()
      await connection.setLocalDescription(offer)
      socket.emit('voice:signal', { roomId, toUserId: peerId, description: connection.localDescription })
    } catch (offerError) {
      setError(offerError.message || 'Could not start the voice connection.')
    }
  }

  async function joinRoom(roomId, roomName, directCall = false, callRole = 'caller', joinListenOnly = false) {
    setError('')
    if (currentRoomRef.current?.id === roomId) return true
    if (joiningRoomRef.current) return false
    if (currentRoomRef.current) {
      socket.emit('voice:room:leave', { roomId: currentRoomRef.current.id })
      resetLocalVoice()
    }
    joiningRoomRef.current = true
    const joinAttempt = ++joinAttemptRef.current

    try {
      await loadIceServers()
      const stream = joinListenOnly
        ? null
        : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
      if (joinAttempt !== joinAttemptRef.current) {
        stream?.getTracks().forEach((track) => track.stop())
        return false
      }
      localStreamRef.current = stream
      listenOnlyRef.current = joinListenOnly
      setLocalStream(stream)
      setListenOnly(joinListenOnly)
      return await new Promise((resolve) => {
        socket.emit('voice:room:join', { roomId, hasMic: Boolean(stream?.getAudioTracks().length) }, (result) => {
          if (joinAttempt !== joinAttemptRef.current) {
            socket.emit('voice:room:leave', { roomId })
            stream?.getTracks().forEach((track) => track.stop())
            resolve(false)
            return
          }
          joiningRoomRef.current = false
          if (result?.error) {
            stream?.getTracks().forEach((track) => track.stop())
            localStreamRef.current = null
            listenOnlyRef.current = false
            setLocalStream(null)
            setListenOnly(false)
            setError(result.error)
            setCallState('')
            if (directCall && currentCallRef.current) {
              socket.emit(callRole === 'callee' ? 'voice:call:decline' : 'voice:call:cancel', {
                callId: currentCallRef.current,
              })
            }
            currentCallRef.current = null
            resolve(false)
            return
          }

          currentRoomRef.current = {
            id: result.room.id,
            name: result.room.name || roomName,
            directCall,
            listenOnly: joinListenOnly,
            participants: result.room.participants,
          }
          setRoomMessages(Array.isArray(result.chatMessages) ? result.chatMessages : [])
          setRoom(currentRoomRef.current)
          setCallState(directCall ? 'connecting' : '')
          for (const peer of result.peers || []) {
            if (userId < peer.userId) createOffer(peer.userId, roomId)
            else makePeerConnection(peer.userId, roomId)
          }
          refreshRooms()
          resolve(true)
        })
      })
    } catch (mediaError) {
      if (joinAttempt !== joinAttemptRef.current) return false
      joiningRoomRef.current = false
      setCallState('')
      if (directCall && currentCallRef.current) {
        socket.emit(callRole === 'callee' ? 'voice:call:decline' : 'voice:call:cancel', {
          callId: currentCallRef.current,
        })
        currentCallRef.current = null
      }
      setError(mediaError.name === 'NotAllowedError'
        ? 'Allow microphone access in your browser to join voice.'
        : 'Could not access a microphone on this device.')
      return false
    }
  }

  async function handleSignal({ roomId, fromUserId, description, candidate }) {
    if (currentRoomRef.current?.id !== roomId) return
    const connection = makePeerConnection(fromUserId, roomId)
    try {
      if (description) {
        await connection.setRemoteDescription(description)
        const queued = candidateQueueRef.current.get(fromUserId) || []
        candidateQueueRef.current.delete(fromUserId)
        for (const item of queued) await connection.addIceCandidate(item)

        if (description.type === 'offer') {
          const answer = await connection.createAnswer()
          await connection.setLocalDescription(answer)
          socket.emit('voice:signal', { roomId, toUserId: fromUserId, description: connection.localDescription })
        }
      }
      if (candidate) {
        if (connection.remoteDescription) await connection.addIceCandidate(candidate)
        else candidateQueueRef.current.set(fromUserId, [...(candidateQueueRef.current.get(fromUserId) || []), candidate])
      }
    } catch (signalError) {
      setError(signalError.message || 'Could not connect voice participants.')
    }
  }

  useEffect(() => {
    const onRoomsUpdated = () => refreshRooms()
    const onRoomChatMessage = ({ roomId, message }) => {
      if (currentRoomRef.current?.id !== roomId || !message) return
      setRoomMessages((current) => [...current, message].slice(-100))
    }
    const onPeerJoined = ({ roomId, userId: peerId, name, hasMic, muted }) => {
      if (currentRoomRef.current?.id !== roomId) return
      setRoom((current) => current ? {
        ...current,
        participants: [...current.participants.filter((person) => person.userId !== peerId), { userId: peerId, name, hasMic: Boolean(hasMic), muted: Boolean(muted) }],
      } : current)
      if (userId < peerId) createOffer(peerId, roomId)
      else makePeerConnection(peerId, roomId)
    }
    const onPeerStatus = ({ roomId, userId: peerId, hasMic, muted }) => {
      if (currentRoomRef.current?.id !== roomId) return
      setRoom((current) => current ? {
        ...current,
        participants: current.participants.map((person) => person.userId === peerId ? { ...person, hasMic: Boolean(hasMic), muted: Boolean(muted) } : person),
      } : current)
    }
    const onPeerLeft = ({ roomId, userId: peerId }) => {
      if (currentRoomRef.current?.id !== roomId) return
      peersRef.current.get(peerId)?.close()
      peersRef.current.delete(peerId)
      candidateQueueRef.current.delete(peerId)
      setRemoteStreams((current) => {
        const next = { ...current }
        delete next[peerId]
        return next
      })
      setRoom((current) => current ? {
        ...current,
        participants: current.participants.filter((person) => person.userId !== peerId),
      } : current)
    }
    const onScreenStart = ({ roomId, userId: peerId }) => {
      if (currentRoomRef.current?.id !== roomId || !peerId) return
      setScreenShareIds((current) => current.includes(peerId) ? current : [...current, peerId])
    }
    const onScreenFrame = ({ roomId, userId: peerId, frame }) => {
      if (currentRoomRef.current?.id !== roomId || !peerId || typeof frame !== 'string') return
      setScreenShareIds((current) => current.includes(peerId) ? current : [...current, peerId])
      setScreenFrames((current) => ({ ...current, [peerId]: `data:image/jpeg;base64,${frame}` }))
    }
    const onScreenStop = ({ roomId, userId: peerId }) => {
      if (currentRoomRef.current?.id !== roomId || !peerId) return
      setScreenShareIds((current) => current.filter((id) => id !== peerId))
      setScreenFrames((current) => { const next = { ...current }; delete next[peerId]; return next })
    }
    const onGroupInvite = (invite) => setIncomingGroupCall(invite)
    const onIncomingCall = (call) => {
      currentCallRef.current = call.callId
      setIncomingCall(call)
      setCallState('incoming')
    }
    const onCallAccepted = ({ callId, roomId, roomName }) => {
      if (currentCallRef.current !== callId) return
      joinRoom(roomId, roomName, true)
    }
    const onCallDeclined = ({ callId }) => {
      if (currentCallRef.current !== callId) return
      resetLocalVoice()
      setError('Your friend couldn’t take the call.')
    }
    const onCallEnded = ({ callId }) => {
      if (currentCallRef.current !== callId) return
      resetLocalVoice()
    }
    const onPresenceConnection = () => refreshRooms()
    const onSocketDisconnect = () => {
      if (currentRoomRef.current || joiningRoomRef.current) {
        resetLocalVoice()
        setError('Connection lost. Your voice session ended; rejoin the room when you are back online.')
      }
    }

    socket.on('voice:rooms:updated', onRoomsUpdated)
    socket.on('voice:chat:message', onRoomChatMessage)
    socket.on('voice:peer-joined', onPeerJoined)
    socket.on('voice:peer-left', onPeerLeft)
    socket.on('voice:peer-status', onPeerStatus)
    socket.on('voice:signal', handleSignal)
    socket.on('voice:screen:start', onScreenStart)
    socket.on('voice:screen:frame', onScreenFrame)
    socket.on('voice:screen:stop', onScreenStop)
    socket.on('voice:group:invite', onGroupInvite)
    socket.on('voice:call:incoming', onIncomingCall)
    socket.on('voice:call:accepted', onCallAccepted)
    socket.on('voice:call:declined', onCallDeclined)
    socket.on('voice:call:ended', onCallEnded)
    socket.on('connect', onPresenceConnection)
    socket.on('disconnect', onSocketDisconnect)
    if (socket.connected) refreshRooms()

    return () => {
      socket.off('voice:rooms:updated', onRoomsUpdated)
      socket.off('voice:chat:message', onRoomChatMessage)
      socket.off('voice:peer-joined', onPeerJoined)
      socket.off('voice:peer-left', onPeerLeft)
      socket.off('voice:peer-status', onPeerStatus)
      socket.off('voice:signal', handleSignal)
      socket.off('voice:screen:start', onScreenStart)
      socket.off('voice:screen:frame', onScreenFrame)
      socket.off('voice:screen:stop', onScreenStop)
      socket.off('voice:group:invite', onGroupInvite)
      socket.off('voice:call:incoming', onIncomingCall)
      socket.off('voice:call:accepted', onCallAccepted)
      socket.off('voice:call:declined', onCallDeclined)
      socket.off('voice:call:ended', onCallEnded)
      socket.off('connect', onPresenceConnection)
      socket.off('disconnect', onSocketDisconnect)
      resetLocalVoice()
    }
  // Socket listeners live for the signed-in user's session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  function createRoom(name, groupId = '') {
    return new Promise((resolve, reject) => {
      socket.emit('voice:room:create', { name, ...(groupId ? { groupId } : {}) }, (result) => {
        if (result?.error) {
          setError(result.error)
          reject(new Error(result.error))
        } else {
          resolve(result.room)
        }
      })
    })
  }

  async function createAndJoinRoom(name, joinListenOnly = false, groupId = '') {
    try {
      const created = await createRoom(name, groupId)
      const joined = await joinRoom(created.id, created.name, false, 'caller', joinListenOnly)
      if (!joined) socket.emit('voice:room:delete', { roomId: created.id }, () => refreshRooms())
      return joined
    } catch {
      return false
    }
  }

  function dismissGroupCall() { setIncomingGroupCall(null) }

  async function joinGroupCall() {
    const invite = incomingGroupCall
    if (!invite) return
    setIncomingGroupCall(null)
    return joinRoom(invite.roomId, invite.roomName, false, 'caller', false)
  }

  async function startGroupCall(group) {
    if (!group?._id) return false
    return createAndJoinRoom(`${group.name} · Group call`, false, group._id)
  }

  async function joinListedRoom(voiceRoom, joinListenOnly = false) {
    return joinRoom(voiceRoom.id, voiceRoom.name, false, 'caller', joinListenOnly)
  }

  function startCall(friend, joinListenOnly = false) {
    setError('')
    socket.emit('voice:call:start', { friendId: friend._id }, (result) => {
      if (result?.error) return setError(result.error)
      currentCallRef.current = result.callId
      setCallState('calling')
      joinRoom(`CALL-${result.callId}`, `Call with ${friend.name}`, true, 'caller', joinListenOnly)
    })
  }

  function acceptCall(joinListenOnly = false) {
    if (!incomingCall) return
    socket.emit('voice:call:accept', { callId: incomingCall.callId }, (result) => {
      if (result?.error) return setError(result.error)
      currentCallRef.current = incomingCall.callId
      setIncomingCall(null)
      joinRoom(result.roomId, result.roomName, true, 'callee', joinListenOnly)
    })
  }

  function declineCall() {
    if (incomingCall) socket.emit('voice:call:decline', { callId: incomingCall.callId })
    resetLocalVoice()
  }

  function endVoice() {
    if (incomingCall) {
      socket.emit('voice:call:decline', { callId: incomingCall.callId })
    } else if (currentRoomRef.current) {
      socket.emit('voice:room:leave', { roomId: currentRoomRef.current.id })
    } else if (currentCallRef.current) {
      socket.emit('voice:call:cancel', { callId: currentCallRef.current })
    }
    resetLocalVoice()
    refreshRooms()
  }

  function toggleMute() {
    if (listenOnlyRef.current) return
    const nextMuted = !muted
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !nextMuted })
    setMuted(nextMuted)
    if (currentRoomRef.current) socket.emit('voice:mic:update', { roomId: currentRoomRef.current.id, muted: nextMuted })
  }

  async function toggleCamera() {
    if (!currentRoomRef.current) return
    if (screenStreamRef.current) {
      await stopScreenShare()
      return
    }
    const roomId = currentRoomRef.current.id
    if (cameraOn) {
      const currentStream = localStreamRef.current
      for (const [peerId, connection] of peersRef.current) {
        for (const sender of connection.getSenders()) {
          if (sender.track?.kind === 'video') connection.removeTrack(sender)
        }
        createOffer(peerId, roomId)
      }
      currentStream?.getVideoTracks().forEach((track) => track.stop())
      cameraTrackRef.current = null
      const nextStream = new MediaStream(currentStream?.getAudioTracks() || [])
      localStreamRef.current = nextStream.getTracks().length ? nextStream : null
      setLocalStream(localStreamRef.current)
      setCameraOn(false)
      return
    }

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      const videoTrack = videoStream.getVideoTracks()[0]
      if (!videoTrack || !currentRoomRef.current || currentRoomRef.current.id !== roomId) {
        videoTrack?.stop()
        return
      }
      cameraTrackRef.current = videoTrack
      const nextStream = new MediaStream([...(localStreamRef.current?.getTracks() || []), videoTrack])
      localStreamRef.current = nextStream
      setLocalStream(nextStream)
      setCameraOn(true)
      for (const [peerId, connection] of peersRef.current) {
        connection.addTrack(videoTrack, nextStream)
        createOffer(peerId, roomId)
      }
    } catch (cameraError) {
      setError(cameraError.name === 'NotAllowedError' ? 'Allow camera access in your browser to share video.' : 'Could not access a camera on this device.')
    }
  }

  async function stopScreenShare() {
    const roomId = currentRoomRef.current?.id
    if (androidScreenRef.current) {
      androidScreenRef.current = false
      await AndroidScreenShare.stop().catch(() => {})
      androidFrameListenerRef.current?.remove()
      androidFrameListenerRef.current = null
      androidStoppedListenerRef.current?.remove()
      androidStoppedListenerRef.current = null
      if (roomId) socket.emit('voice:screen:stop', { roomId })
      setScreenShareIds((current) => current.filter((id) => id !== userId))
      setScreenFrames((current) => { const next = { ...current }; delete next[userId]; return next })
      setSharingScreen(false)
      return
    }
    const screenStream = screenStreamRef.current
    if (!screenStream) return
    const screenTrack = screenStream.getVideoTracks()[0]
    if (screenTrack) screenTrack.onended = null

    const cameraTrack = cameraTrackRef.current?.readyState === 'live' ? cameraTrackRef.current : null
    for (const [peerId, connection] of peersRef.current) {
      const sender = connection.getSenders().find((item) => item.track?.kind === 'video')
      if (cameraTrack && sender) await sender.replaceTrack(cameraTrack).catch(() => {})
      else if (sender) {
        connection.removeTrack(sender)
        createOffer(peerId, currentRoomRef.current?.id)
      }
    }

    screenStream.getTracks().forEach((track) => track.stop())
    const audioTracks = localStreamRef.current?.getAudioTracks() || []
    const nextStream = new MediaStream([...audioTracks, ...(cameraTrack ? [cameraTrack] : [])])
    localStreamRef.current = nextStream.getTracks().length ? nextStream : null
    screenStreamRef.current = null
    if (roomId) socket.emit('voice:screen:stop', { roomId })
    setScreenShareIds((current) => current.filter((id) => id !== userId))
    setScreenFrames((current) => { const next = { ...current }; delete next[userId]; return next })
    setLocalStream(localStreamRef.current)
    setSharingScreen(false)
  }

  async function toggleScreenShare() {
    if (!currentRoomRef.current) return
    if (screenStreamRef.current || androidScreenRef.current) {
      await stopScreenShare()
      return
    }
    if (Capacitor.getPlatform() === 'android') {
      const roomId = currentRoomRef.current.id
      try {
        androidStoppedListenerRef.current = await AndroidScreenShare.addListener('stopped', () => {
          if (!androidScreenRef.current) return
          androidScreenRef.current = false
          androidFrameListenerRef.current?.remove()
          androidFrameListenerRef.current = null
          androidStoppedListenerRef.current?.remove()
          androidStoppedListenerRef.current = null
          const activeRoomId = currentRoomRef.current?.id
          if (activeRoomId) socket.emit('voice:screen:stop', { roomId: activeRoomId })
          setScreenShareIds((current) => current.filter((id) => id !== userId))
          setScreenFrames((current) => { const next = { ...current }; delete next[userId]; return next })
          setSharingScreen(false)
        })
        androidStoppedListenerRef.current = await AndroidScreenShare.addListener('stopped', () => {
          if (!androidScreenRef.current) return
          androidScreenRef.current = false
          androidFrameListenerRef.current?.remove()
          androidFrameListenerRef.current = null
          androidStoppedListenerRef.current?.remove()
          androidStoppedListenerRef.current = null
          const activeRoomId = currentRoomRef.current?.id
          if (activeRoomId) socket.emit('voice:screen:stop', { roomId: activeRoomId })
          setScreenShareIds((current) => current.filter((id) => id !== userId))
          setScreenFrames((current) => { const next = { ...current }; delete next[userId]; return next })
          setSharingScreen(false)
        })
        androidFrameListenerRef.current = await AndroidScreenShare.addListener('frame', ({ data }) => {
          if (currentRoomRef.current?.id !== roomId || typeof data !== 'string' || data.length > 450_000) return
          setScreenFrames((current) => ({ ...current, [userId]: `data:image/jpeg;base64,${data}` }))
          socket.emit('voice:screen:frame', { roomId, frame: data })
        })
        await AndroidScreenShare.start()
        if (currentRoomRef.current?.id !== roomId) {
          await AndroidScreenShare.stop()
          androidFrameListenerRef.current?.remove()
          androidFrameListenerRef.current = null
          androidStoppedListenerRef.current?.remove()
          androidStoppedListenerRef.current = null
          return
        }
        androidScreenRef.current = true
        socket.emit('voice:screen:start', { roomId })
        setScreenShareIds((current) => current.includes(userId) ? current : [...current, userId])
        setSharingScreen(true)
      } catch (shareError) {
        androidFrameListenerRef.current?.remove()
        androidFrameListenerRef.current = null
        androidStoppedListenerRef.current?.remove()
        androidStoppedListenerRef.current = null
        setError(shareError.message || 'Android screen sharing could not start. Please allow screen capture when prompted.')
      }
      return
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Screen sharing is not supported in this browser. Open Mainstream over HTTPS in a supported browser.')
      return
    }

    const roomId = currentRoomRef.current.id
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false })
      const screenTrack = screenStream.getVideoTracks()[0]
      if (!screenTrack || currentRoomRef.current?.id !== roomId) {
        screenStream.getTracks().forEach((track) => track.stop())
        return
      }

      const cameraTrack = cameraTrackRef.current?.readyState === 'live' ? cameraTrackRef.current : null
      const currentStream = localStreamRef.current
      if (cameraTrack) {
        for (const connection of peersRef.current.values()) {
          const sender = connection.getSenders().find((item) => item.track?.kind === 'video')
          if (sender) await sender.replaceTrack(screenTrack)
        }
      } else {
        const streamForPeer = currentStream || new MediaStream()
        for (const [peerId, connection] of peersRef.current) {
          connection.addTrack(screenTrack, streamForPeer)
          createOffer(peerId, roomId)
        }
      }

      screenStreamRef.current = screenStream
      screenTrack.onended = stopScreenShare
      socket.emit('voice:screen:start', { roomId })
      setScreenShareIds((current) => current.includes(userId) ? current : [...current, userId])
      const nextStream = new MediaStream([...(currentStream?.getAudioTracks() || []), screenTrack])
      localStreamRef.current = nextStream
      setLocalStream(nextStream)
      setSharingScreen(true)
    } catch (shareError) {
      if (shareError.name !== 'NotAllowedError') {
        setError('Could not share your screen. Check browser permissions and try again.')
      }
    }
  }

  function sendRoomMessage(text) {
    const roomId = currentRoomRef.current?.id
    if (!roomId) return Promise.resolve(false)
    return new Promise((resolve) => {
      socket.emit('voice:chat:send', { roomId, text }, (result) => {
        if (result?.error) {
          setError(result.error)
          resolve(false)
          return
        }
        if (result?.message) setRoomMessages((current) => [...current, result.message].slice(-100))
        resolve(true)
      })
    })
  }

  function clearError() {
    setError('')
  }

  return {
    userId,
    rooms,
    room,
    roomMessages,
    localStream,
    remoteStreams,
    listenOnly,
    muted,
    cameraOn,
    sharingScreen,
    screenFrames,
    screenShareIds,
    turnConfigured,
    callState,
    incomingCall,
    incomingGroupCall,
    joinGroupCall,
    dismissGroupCall,
    startGroupCall,
    error,
    clearError,
    refreshRooms,
    createAndJoinRoom,
    joinListedRoom,
    startCall,
    acceptCall,
    declineCall,
    endVoice,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    sendRoomMessage,
  }
}
