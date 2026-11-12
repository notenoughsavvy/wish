import { useEffect, useRef, useState } from 'react'

export function VoiceVideo({ stream, muted = false, className = '' }) {
  const videoRef = useRef(null)
  useEffect(() => {
    const video = videoRef.current
    if (video) video.srcObject = stream
    return () => { if (video) video.srcObject = null }
  }, [stream])
  return <video ref={videoRef} className={`wish-voice-video ${className}`} autoPlay playsInline muted={muted} aria-label={muted ? 'Your camera or screen preview' : 'Friend camera or shared screen'} />
}

export function ScreenShareViewer({ name, stream, image, onClose }) {
  return (
    <div className="wish-screen-viewer" role="dialog" aria-modal="true" aria-label={`${name} screen share`}>
      <header><strong>{name} · Screen share</strong><button type="button" onClick={onClose} aria-label="Close screen share">×</button></header>
      <main>{image ? <img src={image} alt={`${name}'s shared screen`} /> : stream ? <VoiceVideo stream={stream} muted /> : <p>Waiting for the screen stream…</p>}</main>
    </div>
  )
}

function PersonAvatar({ person }) {
  return person.avatar
    ? <img className="wish-meeting-avatar" src={person.avatar} alt="" />
    : <span className="wish-meeting-avatar fallback">{person.name?.charAt(0)?.toUpperCase() || 'W'}</span>
}

export default function VoicePanel({ voice, onBack = () => {} }) {
  const [expandedShare, setExpandedShare] = useState(null)
  const [roomName, setRoomName] = useState('')
  const [creating, setCreating] = useState(false)
  const [listenOnly, setListenOnly] = useState(false)
  const [joiningRoom, setJoiningRoom] = useState(null)

  async function createRoom(event) {
    event.preventDefault()
    if (!roomName.trim()) return
    setCreating(true)
    const pendingName = roomName.trim()
    setJoiningRoom({ name: pendingName, listenOnly })
    const joined = await voice.createAndJoinRoom(pendingName, listenOnly)
    if (joined) setRoomName('')
    window.setTimeout(() => setJoiningRoom(null), joined ? 720 : 0)
    setCreating(false)
  }

  async function joinRoom(room, asListener = false) {
    setJoiningRoom({ name: room.name, listenOnly: asListener })
    const joined = await voice.joinListedRoom(room, asListener)
    window.setTimeout(() => setJoiningRoom(null), joined ? 720 : 0)
  }

  const participants = voice.room?.participants || []
  const sharingUserId = voice.screenShareIds?.[0]
    || participants.find((person) => {
      const stream = person.userId === voice.userId ? voice.localStream : voice.remoteStreams[person.userId]
      return stream?.getVideoTracks().some((track) => track.readyState === 'live')
    })?.userId
    || null
  const featuredPerson = participants.find((person) => person.userId === sharingUserId) || null
  const featuredStream = sharingUserId === voice.userId ? voice.localStream : voice.remoteStreams[sharingUserId]
  const featuredImage = sharingUserId ? voice.screenFrames?.[sharingUserId] : null
  const isScreenShare = Boolean(sharingUserId && voice.screenShareIds?.includes(sharingUserId))

  return (
    <section className="wish-voice-view">
      <header className="wish-voice-page-heading">
        <button type="button" className="wish-voice-back" onClick={onBack}>← <span>Messages</span></button>
        <div><span className="wish-eyebrow">HANG OUT TOGETHER</span><h2>Voice rooms</h2><p>Talk, turn on video, and share your screen with friends.</p></div>
        <span className="wish-voice-live-status"><i /> Live rooms</span>
      </header>

      {voice.error && <div className="wish-alert error" role="status">{voice.error}<button aria-label="Dismiss" onClick={voice.clearError}>×</button></div>}

      {voice.callState === 'calling' && !voice.room && <div className="wish-active-voice"><div className="wish-active-voice-heading"><div><span className="wish-live-dot ringing" /><div><strong>Calling your friend…</strong><small>Waiting for them to answer</small></div></div><button className="wish-leave-voice" onClick={voice.endVoice}>Cancel call</button></div></div>}

      {voice.room ? (
        <section className="wish-meeting-shell" aria-label={`${voice.room.name} voice room`}>
          <header className="wish-meeting-topbar">
            <button type="button" className="wish-meeting-back" onClick={voice.endVoice} aria-label="Leave room and go back to voice rooms">←</button>
            <div className="wish-meeting-room-title"><span className="wish-live-dot" /><span><strong>{voice.room.name}</strong><small>{participants.length} of 6 people · Voice connected</small></span></div>
            <div className="wish-meeting-top-actions"><span className="wish-meeting-encrypted">● Live</span><button type="button" aria-label="View participants">{participants.length} people</button></div>
          </header>
          <div className="wish-meeting-layout">
            <main className="wish-meeting-main">
              <div className={`wish-meeting-stage ${featuredPerson ? 'has-featured' : 'voice-only'} `}>
                {featuredImage
                  ? <button type="button" className="wish-meeting-featured-media" onClick={() => isScreenShare && setExpandedShare({ userId: sharingUserId, name: featuredPerson?.name || 'Friend' })} aria-label={isScreenShare ? 'Expand shared screen' : 'Participant video'}><img src={featuredImage} alt={isScreenShare ? `${featuredPerson?.name}'s shared screen` : `${featuredPerson?.name}'s camera`} /></button>
                  : featuredStream && <button type="button" className="wish-meeting-featured-media" onClick={() => isScreenShare && setExpandedShare({ userId: sharingUserId, name: featuredPerson?.name || 'Friend' })} aria-label={isScreenShare ? 'Expand shared screen' : 'Participant video'}><VoiceVideo stream={featuredStream} muted /></button>}
                {featuredPerson ? <div className="wish-meeting-stage-label"><PersonAvatar person={featuredPerson} /><span><strong>{featuredPerson.name}{featuredPerson.userId === voice.userId ? ' (you)' : ''}</strong><small>{isScreenShare ? 'Sharing screen' : 'Camera on'}</small></span><i>{featuredPerson.muted ? 'Mic muted' : 'Mic connected'}</i></div>
                  : <div className="wish-meeting-waiting"><span className="wish-meeting-orb">♫</span><strong>Everyone’s here to talk</strong><small>Turn on your camera or share your screen to take the stage.</small></div>}
                {isScreenShare && <span className="wish-screen-live-badge">▣ Live screen share</span>}
              </div>
              <div className="wish-meeting-participant-strip" aria-label="Room participants">
                {participants.filter((person) => person.userId !== sharingUserId).map((person) => {
                  const stream = person.userId === voice.userId ? voice.localStream : voice.remoteStreams[person.userId]
                  const hasVideo = stream?.getVideoTracks().some((track) => track.readyState === 'live')
                  const image = voice.screenFrames?.[person.userId]
                  return <article className={`wish-meeting-tile ${hasVideo ? 'video' : ''}`} key={person.userId}>
                    {image ? <img src={image} alt="" /> : hasVideo ? <VoiceVideo stream={stream} muted /> : <PersonAvatar person={person} />}
                    <span className="wish-meeting-tile-name">{person.name}{person.userId === voice.userId ? ' · You' : ''}</span>
                    <span className={`wish-meeting-mic-state ${person.muted ? 'muted' : ''}`}>{person.hasMic === false ? '◖ Listening' : person.muted ? '♩ Muted' : '♫ Audio'}</span>
                  </article>
                })}
                {participants.length === 0 && <p>Waiting for people to join…</p>}
              </div>
              <div className="wish-meeting-controls" aria-label="Call controls">
                {!voice.listenOnly && <button type="button" className={voice.muted ? 'is-off' : ''} onClick={voice.toggleMute} aria-label={voice.muted ? 'Unmute microphone' : 'Mute microphone'}><i>{voice.muted ? '♩̸' : '♩'}</i><span>{voice.muted ? 'Unmute' : 'Mute'}</span></button>}
                <button type="button" className={!voice.cameraOn ? 'is-off' : ''} onClick={voice.toggleCamera} disabled={voice.sharingScreen} aria-label={voice.cameraOn ? 'Turn camera off' : 'Turn camera on'}><i>{voice.cameraOn ? '▣' : '▣̸'}</i><span>{voice.cameraOn ? 'Camera off' : 'Camera on'}</span></button>
                <button type="button" className={voice.sharingScreen ? 'is-sharing' : ''} onClick={voice.toggleScreenShare} aria-label={voice.sharingScreen ? 'Stop sharing screen' : 'Share screen'}><i>▱</i><span>{voice.sharingScreen ? 'Stop share' : 'Share screen'}</span></button>
                {isScreenShare && <button type="button" onClick={() => setExpandedShare({ userId: sharingUserId, name: featuredPerson?.name || 'Friend' })} aria-label="View shared screen full screen"><i>⛶</i><span>Full screen</span></button>}
                <button type="button" className="wish-meeting-leave" onClick={voice.endVoice} aria-label="Leave voice room"><i>☎</i><span>Leave</span></button>
              </div>
              {voice.listenOnly && <p className="wish-meeting-listen-note">You joined listen-only. You can hear the room; your microphone is off.</p>}
            </main>
            <aside className="wish-meeting-rail">
              <div className="wish-meeting-rail-heading"><span><small>IN THIS ROOM</small><strong>People ({participants.length})</strong></span><span className="wish-rail-live">LIVE</span></div>
              <div className="wish-meeting-people">
                {participants.map((person) => {
                  const stream = person.userId === voice.userId ? voice.localStream : voice.remoteStreams[person.userId]
                  const hasVideo = stream?.getVideoTracks().some((track) => track.readyState === 'live')
                  return <div className="wish-meeting-person-row" key={person.userId}><PersonAvatar person={person} /><span><strong>{person.name}{person.userId === voice.userId ? ' (you)' : ''}</strong><small>{person.hasMic === false ? 'Listening only' : person.muted ? 'Microphone muted' : 'In voice room'}</small></span><i>{hasVideo ? '▣' : ''}</i><b className={person.muted ? 'muted' : ''}>{person.muted || person.hasMic === false ? '♩̸' : '♩'}</b></div>
                })}
                {participants.length === 0 && <p>No one has joined yet.</p>}
              </div>
              <div className="wish-meeting-invite-tip"><span>＋</span><div><strong>Invite your friends</strong><small>Share this room with your circle from the voice rooms list.</small></div></div>
            </aside>
          </div>
        </section>
      ) : (
        <div className="wish-voice-lobby">
          <div className="wish-voice-create-card">
            <div><span>MAKE A SPACE</span><h3>Start a voice room</h3><p>Create a room and invite friends to join from their voice rooms list.</p></div>
            <form onSubmit={createRoom}><input value={roomName} onChange={(event) => setRoomName(event.target.value)} placeholder="Room name, e.g. Cozy gaming" maxLength={40} aria-label="Voice room name" required /><button disabled={creating || !roomName.trim()}>{creating ? 'Starting…' : listenOnly ? 'Create & listen' : 'Create & join'}</button></form>
            <label className="wish-listen-option"><input type="checkbox" checked={listenOnly} onChange={(event) => setListenOnly(event.target.checked)} /> Join without a mic (listen-only)</label>
            <small>{listenOnly ? 'You can hear other speakers, but your account will not send audio.' : 'Your browser will ask for microphone access. Rooms close when everyone leaves.'}</small>
          </div>
          <div className="wish-voice-list-card">
            <div className="wish-section-heading"><div><span>OPEN ROOMS</span><h3>Join a voice room</h3></div><button className="wish-refresh-rooms" onClick={voice.refreshRooms}>Refresh</button></div>
            {voice.rooms.length ? <div className="wish-voice-room-list">{voice.rooms.map((room) => <article className="wish-voice-room-row" key={room.id}><span className="wish-room-icon">♫</span><div><strong>{room.name}</strong><small>{room.participants.map((person) => `${person.name}${person.hasMic ? '' : ' · no mic'}`).join(', ') || 'Empty room'} · {room.participantCount}/6</small></div><div className="wish-voice-room-actions"><button disabled={Boolean(voice.room) || Boolean(joiningRoom) || room.participantCount >= 6} onClick={() => joinRoom(room)}>{room.participantCount >= 6 ? 'Full' : 'Join'}</button><button className="wish-listen-button" disabled={Boolean(voice.room) || Boolean(joiningRoom) || room.participantCount >= 6} onClick={() => joinRoom(room, true)}>Listen</button></div></article>)}</div> : <p className="wish-help-text">No rooms are open yet. Start one and your friends can join.</p>}
          </div>
          {voice.turnConfigured === false && <p className="wish-voice-network-note">Voice is connected, but this server has no TURN relay configured. Some networks block direct calls; add TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL to the server for reliable connections across networks.</p>}
          <p className="wish-voice-footnote">Voice rooms support up to six people. Keep this page open while you’re connected.</p>
        </div>
      )}

      {joiningRoom && <div className="wish-voice-joining-overlay" role="status" aria-live="polite">
        <div className="wish-voice-joining-card"><span className="wish-joining-rings"><i /><i /><i /><b>♫</b></span><span className="wish-eyebrow">CONNECTING VOICE</span><h3>Joining {joiningRoom.name}</h3><p>{joiningRoom.listenOnly ? 'Connecting in listen-only mode…' : 'Getting your microphone ready…'}</p><span className="wish-joining-dots"><i /><i /><i /></span></div>
      </div>}
      {expandedShare && <ScreenShareViewer name={expandedShare.name} image={voice.screenFrames?.[expandedShare.userId]} stream={expandedShare.userId === voice.userId ? voice.localStream : voice.remoteStreams[expandedShare.userId]} onClose={() => setExpandedShare(null)} />}
    </section>
  )
}
