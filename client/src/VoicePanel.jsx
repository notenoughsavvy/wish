import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './VoicePanel.css'

export function VoiceVideo({ stream, muted = false, className = '' }) {
  const videoRef = useRef(null)
  useEffect(() => {
    const video = videoRef.current
    if (video) video.srcObject = stream
    return () => { if (video) video.srcObject = null }
  }, [stream])
  return <video ref={videoRef} className={`wish-voice-video ${className}`} autoPlay playsInline muted={muted} aria-label={muted ? 'Your camera or screen preview' : 'Friend camera or shared screen'} />
}

export function ScreenShareViewer({ name, stream, image, participants = [], onClose }) {
  const viewerRef = useRef(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showParticipants, setShowParticipants] = useState(false)
  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(document.fullscreenElement === viewerRef.current)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])
  async function toggleFullscreen() {
    if (!viewerRef.current) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await viewerRef.current.requestFullscreen()
    } catch { /* Fullscreen can be unavailable in embedded browsers. */ }
  }
  return createPortal(
    <div ref={viewerRef} className="wish-screen-viewer wish-screen-viewer-fullscreen" role="dialog" aria-modal="true" aria-label={`${name} screen share`}>
      <header><strong>{name} · Screen share</strong><div><button type="button" className="wish-screen-people-toggle" onClick={() => setShowParticipants((open) => !open)}>People · {participants.length}</button><button type="button" onClick={toggleFullscreen}>{isFullscreen ? 'Exit full screen' : 'Full screen'}</button><button type="button" onClick={onClose} aria-label="Close screen share">×</button></div></header>
      <main>{image ? <img src={image} alt={`${name}'s shared screen`} /> : stream ? <VoiceVideo stream={stream} muted /> : <p>Waiting for the screen stream…</p>}</main>
      {showParticipants && <aside className="wish-screen-people-drawer"><div><strong>In this call</strong><button type="button" onClick={() => setShowParticipants(false)} aria-label="Close participants">×</button></div>{participants.map((person) => <article key={person.userId}><span className="wish-voice-avatar">{person.name?.charAt(0)?.toUpperCase() || 'W'}</span><span><strong>{person.name}{person.isSelf ? ' (you)' : ''}</strong><small>{person.status}</small></span><i>{person.icon}</i></article>)}</aside>}
    </div>,
    document.body,
  )
}

export default function VoicePanel({ voice, onBack }) {
  const [expandedShare, setExpandedShare] = useState(null)
  const [roomName, setRoomName] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [listenOnly, setListenOnly] = useState(false)
  const [roomDraft, setRoomDraft] = useState('')
  const [mobilePanel, setMobilePanel] = useState('')
  const [roomEntering, setRoomEntering] = useState(false)
  const previousRoomIdRef = useRef(null)
  const roomChatEndRef = useRef(null)

  async function createRoom(event) {
    event.preventDefault()
    if (!roomName.trim()) return
    setCreating(true)
    setJoining(true)
    try {
      const joined = await voice.createAndJoinRoom(roomName, listenOnly)
      if (joined) setRoomName('')
    } finally {
      setCreating(false)
      setJoining(false)
    }
  }

  async function joinRoom(room, listen = false) {
    setJoining(true)
    try { await voice.joinListedRoom(room, listen) }
    finally { setJoining(false) }
  }

  const cancelJoining = () => { setJoining(false); voice.endVoice() }

  useEffect(() => {
    roomChatEndRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [voice.roomMessages?.length])

  useEffect(() => {
    const roomId = voice.room?.id || null
    const previousRoomId = previousRoomIdRef.current
    previousRoomIdRef.current = roomId
    if (!roomId || roomId === previousRoomId) return undefined
    setRoomEntering(true)
    const timer = window.setTimeout(() => setRoomEntering(false), 1450)
    return () => window.clearTimeout(timer)
  }, [voice.room?.id])

  async function sendRoomChat(event) {
    event.preventDefault()
    const text = roomDraft.trim()
    if (!text) return
    if (await voice.sendRoomMessage(text)) setRoomDraft('')
  }

  return (
    <section className="wish-voice-view wish-voice-experience">
      <header className="wish-voice-intro wish-voice-page-heading">
        <button className="wish-voice-back" type="button" onClick={onBack} aria-label="Back to messages">←</button>
        <span className="wish-voice-orb">♫</span>
        <div><span className="wish-eyebrow">HANG OUT TOGETHER</span><h2>Voice rooms</h2><p>Talk, share your camera, or show your screen.</p></div>
      </header>

      {voice.error && <div className="wish-alert error" role="status">{voice.error}<button aria-label="Dismiss" onClick={voice.clearError}>×</button></div>}

      {voice.callState === 'calling' && !voice.room && (
        <div className="wish-active-voice wish-call-ringing"><div className="wish-active-voice-heading"><div><span className="wish-live-dot ringing" /><div><strong>Calling your friend…</strong><small>Waiting for them to answer</small></div></div><button className="wish-leave-voice" onClick={voice.endVoice}>Cancel call</button></div></div>
      )}

      {voice.room ? (
        <section className={`wish-active-voice wish-meeting ${mobilePanel ? 'mobile-panel-open' : ''}`}>
          <header className="wish-meeting-heading">
            <div className="wish-meeting-title"><button className="wish-voice-back" type="button" onClick={onBack} aria-label="Back to messages">←</button><span className="wish-live-dot" /><div><strong>{voice.room.name}</strong><small>{voice.room.participants.length} {voice.room.participants.length === 1 ? 'person' : 'people'} connected · Voice room</small></div></div>
            <div className="wish-meeting-heading-actions"><button className="wish-mobile-people-button" onClick={() => setMobilePanel(mobilePanel === 'people' ? '' : 'people')}>People {voice.room.participants.length}</button><button className="wish-mobile-chat-button" onClick={() => setMobilePanel(mobilePanel === 'chat' ? '' : 'chat')}>Chat</button><button className="wish-refresh-rooms" onClick={voice.refreshRooms}>Refresh participants</button></div>
          </header>
          <div className="wish-meeting-layout">
            <main className="wish-meeting-stage">
              {voice.screenShareIds?.length ? (() => {
                const shareId = voice.screenShareIds[0]
                const sharingPerson = voice.room.participants.find(person => person.userId === shareId)
                const frame = voice.screenFrames?.[shareId]
                const shareStream = shareId === voice.userId ? voice.localStream : voice.remoteStreams[shareId]
                return <div className="wish-meeting-screen"><div className="wish-meeting-screen-label">🖥 {sharingPerson?.name || 'A participant'} is sharing their screen</div><button className="wish-screen-preview wish-meeting-screen-preview" onClick={() => setExpandedShare({userId:shareId,name:sharingPerson?.name || 'Participant'})} aria-label="View shared screen full screen">{frame ? <img src={frame} alt="Shared screen preview" /> : shareStream ? <VoiceVideo stream={shareStream} muted /> : <span>Waiting for screen…</span>}</button><button className="wish-meeting-fullscreen" onClick={() => setExpandedShare({userId:shareId,name:sharingPerson?.name || 'Participant'})}>⛶ View full screen</button></div>
              })() : <div className="wish-meeting-welcome"><div className="wish-meeting-rings"><span>♫</span></div><h3>You’re in the room</h3><p>Turn on your camera or share your screen when you’re ready.</p></div>}
              <div className="wish-meeting-filmstrip">
                {(voice.room.participants || []).map(person => {
                  const isSelf = person.userId === voice.userId
                  const stream = isSelf ? voice.localStream : voice.remoteStreams[person.userId]
                  const hasLiveVideo = stream?.getVideoTracks().some(track => track.readyState === 'live')
                  const isScreenShare = voice.screenShareIds?.includes(person.userId)
                  const micMuted = isSelf ? voice.muted : person.muted
                  const micStatus = !person.hasMic ? 'Listening' : micMuted ? 'Muted' : 'Mic on'
                  return <article className={`wish-voice-person wish-participant-tile ${!micMuted ? 'is-speaking' : ''}`} key={person.userId}>
                    {hasLiveVideo && !isScreenShare ? <VoiceVideo stream={stream} muted /> : <span className="wish-voice-avatar">{person.name?.charAt(0)?.toUpperCase() || 'W'}</span>}
                    <span className="wish-voice-person-details"><strong>{person.name}{isSelf ? ' (you)' : ''}</strong><small>{isScreenShare ? 'Sharing screen' : micStatus}</small></span>
                    <span className="wish-participant-mic">{!person.hasMic ? '🎧' : micMuted ? '🔇' : '🎙️'}</span>
                  </article>
                })}
              </div>
            </main>
            <aside className="wish-meeting-rail" data-mobile-panel={mobilePanel}><div className="wish-mobile-rail-header"><strong>{mobilePanel === 'chat' ? 'Room chat' : 'Participants'}</strong><button type="button" onClick={() => setMobilePanel('')} aria-label="Close panel">×</button></div>
              <section className="wish-meeting-members"><div className="wish-section-heading"><div><span>IN THIS ROOM</span><h3>Participants</h3></div><span className="wish-participant-count">{voice.room.participants.length}</span></div>
                {(voice.room.participants || []).map(person => {
                  const isSelf = person.userId === voice.userId
                  const muted = isSelf ? voice.muted : person.muted
                  return <div className="wish-meeting-participant" key={person.userId}><span className="wish-voice-avatar">{person.name?.charAt(0)?.toUpperCase() || 'W'}</span><span><strong>{person.name}{isSelf ? ' (you)' : ''}</strong><small>{!person.hasMic ? 'Listening only' : muted ? 'Microphone off' : 'Microphone on'}</small></span><i>{!person.hasMic ? '🎧' : muted ? '🔇' : '🎙️'}</i></div>
                })}
              </section>
              <section className="wish-room-chat" aria-label="Voice room chat">
                <div className="wish-room-chat-heading"><div><span>ROOM CHAT</span><h3>Messages</h3></div><small>Only room participants</small></div>
                <div className="wish-room-chat-messages" aria-live="polite">
                  {(voice.roomMessages || []).length ? voice.roomMessages.map((message) => <article className={message.userId === voice.userId ? 'wish-room-chat-message mine' : 'wish-room-chat-message'} key={message.id}><strong>{message.userId === voice.userId ? 'You' : message.name}</strong><p>{message.text}</p><time>{new Date(message.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></article>) : <p className="wish-room-chat-empty">Say hello to everyone in the room.</p>}
                  <div ref={roomChatEndRef} />
                </div>
                <form className="wish-room-chat-compose" onSubmit={sendRoomChat}><input value={roomDraft} onChange={(event) => setRoomDraft(event.target.value)} maxLength={2000} placeholder="Message the room…" aria-label="Message the voice room" /><button type="submit" disabled={!roomDraft.trim()} aria-label="Send room message">Send</button></form>
              </section>
            </aside>
          </div>
          <footer className="wish-voice-controls wish-meeting-controls">
            {!voice.listenOnly && <button className={voice.muted ? 'muted' : ''} onClick={voice.toggleMute}>{voice.muted ? '🎙 Unmute' : '🔇 Mute'}</button>}
            <button onClick={voice.toggleCamera} disabled={voice.sharingScreen} title={voice.sharingScreen ? 'Stop screen sharing before changing the camera' : undefined}>{voice.cameraOn ? '📷 Camera off' : '📷 Camera on'}</button>
            <button className={voice.sharingScreen ? 'active' : ''} onClick={voice.toggleScreenShare}>{voice.sharingScreen ? '■ Stop sharing' : '▣ Share screen'}</button>
            <button className="wish-leave-voice" onClick={voice.endVoice}>☎ Leave room</button>
          </footer>
        </section>
      ) : (
        <>
          <div className="wish-voice-create-card wish-room-create">
            <div className="wish-room-create-copy"><span className="wish-eyebrow">MAKE A SPACE</span><h3>Start a voice room</h3><p>Create a room, then invite your friends to talk, turn on video, or share a screen.</p></div>
            <form onSubmit={createRoom}><input value={roomName} onChange={event => setRoomName(event.target.value)} placeholder="Room name, e.g. Cozy gaming" maxLength={40} aria-label="Voice room name" required /><button disabled={creating || !roomName.trim()}>{creating ? 'Connecting…' : listenOnly ? 'Create & listen' : 'Create room'}</button></form>
            <label className="wish-listen-option"><input type="checkbox" checked={listenOnly} onChange={event => setListenOnly(event.target.checked)} /> Join without a mic (listen-only)</label>
            <small>{listenOnly ? 'You can hear other speakers, but your account will not send audio.' : 'Allow microphone access when your browser asks.'}</small>
          </div>
          <div className="wish-voice-list-card wish-open-rooms">
            <div className="wish-section-heading"><div><span>OPEN ROOMS</span><h3>Join a voice room</h3></div><button className="wish-refresh-rooms" onClick={voice.refreshRooms}>Refresh</button></div>
            {voice.rooms.length ? <div className="wish-voice-room-list">{voice.rooms.map(room => <article className="wish-voice-room-row" key={room.id}><span className="wish-room-icon">♫</span><div><strong>{room.name}</strong><small>{room.participants.map(person => `${person.name}${person.hasMic ? '' : ' · no mic'}`).join(', ') || 'Empty room'} · {room.participantCount}/6</small></div><div className="wish-voice-room-actions"><button disabled={Boolean(voice.room) || room.participantCount >= 6} onClick={() => joinRoom(room)}>{room.participantCount >= 6 ? 'Full' : 'Join with mic'}</button><button className="wish-listen-button" disabled={Boolean(voice.room) || room.participantCount >= 6} onClick={() => joinRoom(room, true)}>Listen</button></div></article>)}</div> : <p className="wish-help-text">No rooms are open yet. Start one and your friends can join.</p>}
          </div>
        </>
      )}

      {voice.turnConfigured === false && <p className="wish-voice-network-note">Voice is connected, but this server has no TURN relay configured. Some networks block direct calls; add TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL to the server for reliable connections across networks.</p>}
      <p className="wish-voice-footnote">Voice rooms support up to six people. Keep this page open while you’re connected.</p>
      {((joining && !voice.room) || roomEntering) && createPortal(<div className="wish-voice-joining wish-voice-joining-mobile" role="status" aria-live="polite"><div className="wish-sonar"><i /><i /><i /><span>♫</span></div><strong>{roomEntering ? 'Welcome to the room' : 'Joining your room'}</strong><small>{roomEntering ? 'Bringing everyone together…' : 'Connecting your voice and finding participants…'}</small>{joining && !voice.room && <button onClick={cancelJoining}>Cancel</button>}</div>, document.body)}
      {expandedShare && <ScreenShareViewer name={expandedShare.name} image={voice.screenFrames?.[expandedShare.userId]} stream={expandedShare.userId === voice.userId ? voice.localStream : voice.remoteStreams[expandedShare.userId]} participants={(voice.room?.participants || []).map((person) => ({ userId: person.userId, name: person.name, isSelf: person.userId === voice.userId, status: !person.hasMic ? 'Listening only' : (person.userId === voice.userId ? voice.muted : person.muted) ? 'Microphone off' : 'Microphone on', icon: !person.hasMic ? '🎧' : (person.userId === voice.userId ? voice.muted : person.muted) ? '🔇' : '🎙️' }))} onClose={() => setExpandedShare(null)} />}
    </section>
  )
}
