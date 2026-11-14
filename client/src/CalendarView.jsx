import { useEffect, useMemo, useState } from 'react'
import { calendarThemes } from './calendarThemes'

const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const reminderOptions = [[0, 'At event time'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before']]

function monthKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` }

export default function CalendarView({ api, friends, userId, onShare, jumpToEventId, onJumpConsumed }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [events, setEvents] = useState([])
  const [selectedDate, setSelectedDate] = useState(() => new Date().toDateString())
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [calendarTheme, setCalendarTheme] = useState(() => {
    const stored = localStorage.getItem(`wishCalendarTheme:${userId || 'default'}`)
    return calendarThemes.some((theme) => theme.id === stored) ? stored : 'constellation-violet'
  })
  const [category, setCategory] = useState('All')
  const [themePicker, setThemePicker] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', time: '18:00', reminderMinutes: 10 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reloadVersion, setReloadVersion] = useState(0)
  const activeTheme = calendarThemes.find((theme) => theme.id === calendarTheme) || calendarThemes[0]

  useEffect(() => {
    let ignore = false
    api(`/calendar/events?month=${monthKey(month)}`).then((result) => {
      if (!ignore) setEvents(result.events || [])
    }).catch((loadError) => { if (!ignore) setError(loadError.message) })
    return () => { ignore = true }
  }, [api, month, reloadVersion])
  useEffect(() => {
    const update = () => setReloadVersion((version) => version + 1)
    window.addEventListener('wish-calendar-updated', update)
    return () => window.removeEventListener('wish-calendar-updated', update)
  }, [])

  useEffect(() => {
    if (!jumpToEventId) return
    api(`/calendar/events/${jumpToEventId}`).then(({ event }) => {
      if (!event) return
      const date = new Date(event.startsAt)
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
      setSelectedDate(date.toDateString())
      setSelectedEvent(event)
      onJumpConsumed?.()
    }).catch((jumpError) => { setError(jumpError.message); onJumpConsumed?.() })
  }, [api, jumpToEventId, onJumpConsumed])

  const days = useMemo(() => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return [...Array(firstDay).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]
  }, [month])
  const mobileWeek = useMemo(() => {
    const selected = new Date(selectedDate)
    if (Number.isNaN(selected.getTime())) return []
    const first = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate() - selected.getDay())
    return Array.from({ length: 7 }, (_, index) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + index))
  }, [selectedDate])
  const selectedEvents = events.filter((event) => new Date(event.startsAt).toDateString() === selectedDate)
  const categories = ['All', ...new Set(calendarThemes.map((theme) => theme.category))]

  async function createEvent(event) {
    event.preventDefault()
    setBusy(true); setError('')
    const day = new Date(selectedDate)
    const [hours, minutes] = form.time.split(':').map(Number)
    if (Number.isNaN(day.getTime()) || !Number.isFinite(hours) || !Number.isFinite(minutes)) {
      setError('Choose a valid date and time.')
      setBusy(false)
      return
    }
    const startsAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes)
    try {
      const result = await api('/calendar/events', { method: 'POST', body: JSON.stringify({ ...form, startsAt: startsAt.toISOString(), reminderMinutes: Number(form.reminderMinutes) }) })
      setEvents((current) => [...current, result.event].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)))
      setSelectedEvent(result.event); setShowForm(false)
      setForm({ title: '', description: '', time: '18:00', reminderMinutes: 10 })
    } catch (saveError) { setError(saveError.message) } finally { setBusy(false) }
  }

  return (
    <section className="wish-calendar" data-calendar-theme={activeTheme.pattern} style={activeTheme.style}>
      <div className="wish-calendar-topline">
        <div><span className="wish-cal-kicker">YOUR PEOPLE, YOUR PLANS</span><h2>Friends calendar <span>✦</span></h2><p>Events created by you and your friends, all in one place.</p></div>
        <div className="wish-calendar-controls">
          <button className="wish-cal-theme-button" onClick={() => setThemePicker((open) => !open)}>✦ {activeTheme.name}</button>
          <button className="wish-cal-add" onClick={() => { setShowForm(true); setSelectedEvent(null) }}>＋ Add event</button>
        </div>
      </div>
      {themePicker && <div className="wish-cal-theme-picker"><div className="wish-cal-categories">{categories.map((item) => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div><div className="wish-cal-theme-grid">{calendarThemes.filter((item) => category === 'All' || item.category === category).map((item) => <button key={item.id} className={calendarTheme === item.id ? 'selected' : ''} style={item.style} onClick={() => { setCalendarTheme(item.id); localStorage.setItem(`wishCalendarTheme:${userId || 'default'}`, item.id) }}>{item.symbol} {item.name}</button>)}</div></div>}
      {error && <div className="wish-cal-error" role="status">{error}<button onClick={() => setError('')}>×</button></div>}
      <nav className="wish-calendar-mobile-week" aria-label="Choose a day">
        {mobileWeek.map((date) => {
          const value = date.toDateString()
          const count = events.filter((event) => new Date(event.startsAt).toDateString() === value).length
          return <button type="button" className={selectedDate === value ? 'selected' : ''} key={value} onClick={() => { setSelectedDate(value); setSelectedEvent(null) }} aria-label={date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}>
            <small>{date.toLocaleDateString([], { weekday: 'short' })}</small><strong>{date.getDate()}</strong>{count > 0 && <i aria-label={count + ' events'} />}
          </button>
        })}
      </nav>
      <div className="wish-calendar-layout">
        <div className="wish-calendar-board">
          <div className="wish-calendar-month"><button aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><h3>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</h3><button aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button><button className="wish-cal-today" onClick={() => { const now = new Date(); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelectedDate(now.toDateString()) }}>Today</button></div>
          <div className="wish-calendar-grid">{weekdayLabels.map((label) => <span className="wish-calendar-weekday" key={label}>{label}</span>)}{days.map((day, index) => {
            if (!day) return <span className="wish-cal-blank" key={`blank-${index}`} />
            const date = new Date(month.getFullYear(), month.getMonth(), day)
            const count = events.filter((event) => new Date(event.startsAt).toDateString() === date.toDateString()).length
            return <button key={day} className={`wish-cal-day ${selectedDate === date.toDateString() ? 'selected' : ''} ${date.toDateString() === new Date().toDateString() ? 'today' : ''} ${count ? 'has-events' : ''}`} onClick={() => { setSelectedDate(date.toDateString()); setSelectedEvent(null) }}><span>{day}</span>{count > 0 && <i>{count > 3 ? '3+' : count}</i>}</button>
          })}</div>
          <div className="wish-calendar-legend"><span><i /> Shared with your friends</span><span>{events.length} events this month</span></div>
        </div>
        <aside className="wish-calendar-agenda">
          <span className="wish-cal-kicker">DAY AGENDA</span><h3>{new Date(selectedDate).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
          <div className="wish-calendar-events-scroll">

          {selectedEvents.length ? selectedEvents.map((event) => <button className={`wish-cal-event ${selectedEvent?._id === event._id ? 'selected' : ''}`} key={event._id} onClick={() => setSelectedEvent(event)}><time>{new Date(event.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time><strong>{event.title}</strong><small>By {event.createdBy?.name || 'Mainstream friend'}</small></button>) : <div className="wish-cal-empty">No plans yet. Add one and invite your friends.</div>}
          {selectedEvent && <article className="wish-cal-event-detail"><div className="wish-cal-detail-time">{new Date(selectedEvent.startsAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div><h4>{selectedEvent.title}</h4><p>{selectedEvent.description || 'No description added.'}</p><small>Created by <b>{selectedEvent.createdBy?.name || 'Mainstream friend'}</b></small><label htmlFor="wish-cal-share">Share in chat</label><div className="wish-cal-share-row"><select id="wish-cal-share" defaultValue=""><option value="" disabled>Choose a friend</option>{friends.map((friend) => <option key={friend._id} value={friend._id}>{friend.name}</option>)}</select><button onClick={(e) => { const friend = friends.find((person) => person._id === e.currentTarget.parentElement.querySelector('select').value); if (friend) onShare(selectedEvent, friend) }}>Share</button></div></article>}
          </div>
        </aside>
      </div>
      {showForm && <div className="wish-cal-modal-backdrop"><form className="wish-cal-modal" onSubmit={createEvent}><button className="wish-cal-modal-close" type="button" onClick={() => setShowForm(false)}>×</button><span className="wish-cal-kicker">MAKE A PLAN</span><h3>Add a shared event</h3><label>Title<input required maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Game night, movie, study session…" /></label><label>Date<input type="date" required value={(() => { const date = new Date(selectedDate); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` })()} onChange={(e) => setSelectedDate(new Date(`${e.target.value}T12:00:00`).toDateString())} /></label><label>Time<input type="time" required value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label><label>Description<textarea rows="3" maxLength={1200} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Add the details your friends need…" /></label><label>Reminder<select value={form.reminderMinutes} onChange={(e) => setForm({ ...form, reminderMinutes: e.target.value })}>{reminderOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><button className="wish-cal-add" disabled={busy}>{busy ? 'Saving…' : 'Create event ✦'}</button></form></div>}
    </section>
  )
}
