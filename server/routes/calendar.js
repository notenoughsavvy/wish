const express = require('express')
const mongoose = require('mongoose')

const CalendarEvent = require('../models/CalendarEvent')
const protect = require('../middleware/auth')

const router = express.Router()
const allowedReminderMinutes = new Set([0, 5, 10, 15, 30, 60, 1440])

function notifyParticipants(req, participantIds) {
  const io = req.app.get('io')
  if (!io) return
  for (const id of new Set(participantIds.map((participantId) => participantId.toString()))) {
    io.to(`user:${id}`).emit('calendar:updated')
  }
}

function populateEvent(query) {
  return query
    .populate('createdBy', 'name wishId avatar')
    .populate('participants', 'name wishId avatar')
}

router.get('/', protect, async (req, res) => {
  try {
    const month = typeof req.query.month === 'string' ? req.query.month : ''
    const monthMatch = month.match(/^(\d{4})-(\d{2})$/)
    const friendIds = req.user.friends || []
    // Calendar access follows the current friendship graph so a newly accepted
    // friend can see earlier events created by anyone in their circle.
    const filter = { createdBy: { $in: [req.user._id, ...friendIds] } }

    if (monthMatch) {
      const year = Number(monthMatch[1])
      const monthIndex = Number(monthMatch[2])
      if (monthIndex < 1 || monthIndex > 12) {
        return res.status(400).json({ message: 'Choose a valid calendar month.' })
      }

      const monthStart = new Date(Date.UTC(year, monthIndex - 1, 1))
      const monthEnd = new Date(Date.UTC(year, monthIndex, 1))
      filter.startsAt = {
        $gte: new Date(monthStart.getTime() - 24 * 60 * 60 * 1000),
        $lt: new Date(monthEnd.getTime() + 24 * 60 * 60 * 1000),
      }
    }

    const events = await populateEvent(CalendarEvent.find(filter).sort({ startsAt: 1 }))
    return res.json({ events })
  } catch (error) {
    console.error('Could not load calendar:', error.message)
    return res.status(500).json({ message: 'Could not load the calendar.' })
  }
})

router.post('/', protect, async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : ''
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : ''
    const startsAt = new Date(req.body.startsAt)
    const reminderMinutes = Number(req.body.reminderMinutes)

    if (!title) return res.status(400).json({ message: 'Add a title for this event.' })
    if (title.length > 100) return res.status(400).json({ message: 'Event titles can be up to 100 characters.' })
    if (description.length > 1200) return res.status(400).json({ message: 'Descriptions can be up to 1200 characters.' })
    if (Number.isNaN(startsAt.getTime())) return res.status(400).json({ message: 'Choose a valid date and time.' })
    if (!allowedReminderMinutes.has(reminderMinutes)) return res.status(400).json({ message: 'Choose a valid reminder time.' })

    const participantIds = [req.user._id, ...req.user.friends]
    const uniqueParticipantIds = [...new Map(participantIds.map((id) => [id.toString(), id])).values()]
    const event = await CalendarEvent.create({
      title,
      description,
      startsAt,
      createdBy: req.user._id,
      participants: uniqueParticipantIds,
      reminderMinutes,
      remindAt: new Date(startsAt.getTime() - reminderMinutes * 60 * 1000),
    })

    notifyParticipants(req, uniqueParticipantIds)
    const populatedEvent = await populateEvent(CalendarEvent.findById(event._id))
    return res.status(201).json({ event: populatedEvent })
  } catch (error) {
    console.error('Could not create calendar event:', error.message)
    return res.status(500).json({ message: 'Could not create this event.' })
  }
})

router.get('/:id', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Event not found.' })
    }
    const friendIds = req.user.friends || []
    const event = await populateEvent(CalendarEvent.findOne({
      _id: req.params.id,
      createdBy: { $in: [req.user._id, ...friendIds] },
    }))
    if (!event) return res.status(404).json({ message: 'Event not found.' })
    return res.json({ event })
  } catch (error) {
    console.error('Could not load calendar event:', error.message)
    return res.status(500).json({ message: 'Could not load this event.' })
  }
})

module.exports = router
