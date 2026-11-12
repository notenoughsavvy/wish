import { useEffect, useRef, useState } from 'react'

function VoiceVideo({ stream, muted = false }) {
  const videoRef = useRef(null)
  useEffect(() => {
    const video = videoRef.current
    if (video) video.srcObject = stream
    return () => { if (video) video.srcObject = null }
  }, [stream])
  return <video ref={videoRef} className="wish-voice-video" autoPlay playsInline muted={muted} aria-label={muted ? 'Your camera or screen preview' : 'Friend camera or shared screen'} />
}

function RemoteAudio({ stream }) {
  const audioRef = useRef(null)
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.srcObject = stream
    audio.play().catch(() => {})
    return () => { audio.pause(); audio.srcObject = null }
  }, [stream])
  return <audio ref={audioRef} autoPlay playsInline controls aria-label="Voice from room participant" />
}

export default function VoicePanel({ voice }) {
  const [roomName, setRoomName] = useState('')
  const [creating, setCreating] = useState(false)
  const [listenOnly, setListenOnly] = useState(false)

  async function createRoom(event) {
    event.preventDefault()
    if (!roomName.trim()) return
    setCreating(true)
    const joined = await voice.createAndJoinRoom(roomName, listenOnly)
    if (joined) setRoomName('')
    setCreating(false)
  }

  return (
    <section className="wish-voice-view">
      <div className="wish-voice-intro">
        <span className="wish-voice-orb">♫</span>
        <div>
          <span className="wish-eyebrow">HANG OUT TOGETHER</span>
          <h2>Voice rooms</h2>
          <p>Meet friends in a room and talk while you play.</p>
        </div>
      </div>

      {voice.error && (
        <div className="wish-alert error" role="status">
          {voice.error}
          <button aria-label="Dismiss" onClick={voice.clearError}>×</button>
        </div>
      )}

      {voice.callState === 'calling' && !voice.room && (
        <div className="wish-active-voice">
          <div className="wish-active-voice-heading">
            <div><span className="wish-live-dot ringing" /><div><strong>Calling your friend…</strong><small>Waiting for them to answer</small></div></div>
            <button className="wish-leave-voice" onClick={voice.endVoice}>Cancel call</button>
          </div>
        </div>
      )}

      {voice.room ? (
        <section className="wish-active-voice">
          <div className="wish-active-voice-heading">
            <div><span className="wish-live-dot" /><div><strong>{voice.room.name}</strong><small>Connected voice</small></div></div>
            <button className="wish-leave-voice" onClick={voice.endVoice}>Leave room</button>
          </div>
          <div className="wish-voice-participants">
            {(voice.room.participants || []).map((person) => {
              const isSelf = person.userId === voice.userId
              const stream = isSelf ? voice.localStream : voice.remoteStreams[person.userId]
              const hasLiveVideo = stream?.getVideoTracks().some((track) => track.readyState === 'live')
              return <div className="wish-voice-person" key={person.userId}>
                {hasLiveVideo ? <VoiceVideo stream={stream} muted /> : <span className="wish-voice-avatar">{person.name?.charAt(0)?.toUpperCase() || 'W'}</span>}
                {!isSelf && stream?.getAudioTracks().length > 0 && <RemoteAudio stream={stream} />}
                <span className="wish-voice-person-details"><strong>{person.name}{isSelf ? ' (you)' : ''}</strong><small>{isSelf && voice.sharingScreen ? '🖥 Sharing your screen' : hasLiveVideo ? (isSelf ? '📷 Camera on' : '📷 Camera or screen on') : !person.hasMic ? '🎧 No mic · listening only' : person.muted ? '🔇 Mic muted' : '🎙 Mic ready'}</small></span>
                {voice.remoteStreams[person.userId] && <span className="wish-speaking-indicator" title="Voice connected">♫</span>}
              </div>
            })}
          </div>
          <div className="wish-voice-controls">
            <span>{voice.listenOnly ? 'Listening only · no microphone' : voice.muted ? 'Your mic is muted' : 'Your mic is live'}</span>
            {!voice.listenOnly && <button className={voice.muted ? 'muted' : ''} onClick={voice.toggleMute}>{voice.muted ? 'Unmute mic' : 'Mute mic'}</button>}
            <button onClick={voice.toggleCamera}>{voice.cameraOn ? 'Turn camera off' : 'Turn camera on'}</button>
            <button onClick={voice.toggleScreenShare}>{voice.sharingScreen ? 'Stop sharing' : 'Share screen'}</button>
            <button className="wish-leave-voice" onClick={voice.endVoice}>Disconnect</button>
          </div>
        </section>
      ) : (
        <div className="wish-voice-create-card">
          <div><span>MAKE A SPACE</span><h3>Start a voice room</h3><p>Create a room and invite friends to join from their voice rooms list.</p></div>
          <form onSubmit={createRoom}>
            <input value={roomName} onChange={(event) => setRoomName(event.target.value)} placeholder="Room name, e.g. Cozy gaming" maxLength={40} aria-label="Voice room name" required />
            <button disabled={creating || !roomName.trim()}>{creating ? listenOnly ? 'Joining…' : 'Opening mic…' : listenOnly ? 'Create & listen' : 'Create & join'}</button>
          </form>
          <label className="wish-listen-option"><input type="checkbox" checked={listenOnly} onChange={(event) => setListenOnly(event.target.checked)} /> Join without a mic (listen-only)</label>
          <small>{listenOnly ? 'You can hear other speakers, but your account will not send audio.' : 'Your browser will ask for microphone access. Rooms close when everyone leaves.'}</small>
        </div>
      )}

      <div className="wish-voice-list-card">
        <div className="wish-section-heading">
          <div><span>OPEN ROOMS</span><h3>Join a voice room</h3></div>
          <button className="wish-refresh-rooms" onClick={voice.refreshRooms}>Refresh</button>
        </div>
        {voice.rooms.length ? (
          <div className="wish-voice-room-list">
            {voice.rooms.map((room) => (
              <article className="wish-voice-room-row" key={room.id}>
                <span className="wish-room-icon">♫</span>
                <div><strong>{room.name}</strong><small>{room.participants.map((person) => `${person.name}${person.hasMic ? '' : ' · no mic'}`).join(', ') || 'Empty room'} · {room.participantCount}/6</small></div>
                <div className="wish-voice-room-actions">
                  <button disabled={Boolean(voice.room) || room.participantCount >= 6} onClick={() => voice.joinListedRoom(room)}>
                    {room.participantCount >= 6 ? 'Full' : 'Join'}
                  </button>
                  <button className="wish-listen-button" disabled={Boolean(voice.room) || room.participantCount >= 6} onClick={() => voice.joinListedRoom(room, true)}>Listen</button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="wish-help-text">No rooms are open yet. Start one and your friends can join.</p>
        )}
      </div>

      {voice.turnConfigured === false && <p className="wish-voice-network-note">Voice is connected, but this server has no TURN relay configured. Some networks block direct calls; add TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL to the server for reliable connections across networks.</p>}
      <p className="wish-voice-footnote">Voice rooms support up to six people. Keep this page open while you’re connected.</p>
    </section>
  )
}
