
const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const User = require('../models/User')

const router = express.Router()

// Generate a unique Mainstream ID
function generateWishId() {
  return `wish_${crypto.randomBytes(4).toString('hex')}`
}

// REGISTER
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body

    // Validate required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        message: 'Please fill in all fields',
      })
    }

    const cleanName = name.trim()
    const cleanEmail = email.trim().toLowerCase()

    if (!cleanName) {
      return res.status(400).json({
        message: 'Please enter your name',
      })
    }

    // Validate Gmail address
    if (!/^[^\s@]+@gmail\.com$/i.test(cleanEmail)) {
      return res.status(400).json({
        message: 'Please enter a valid Gmail address',
      })
    }

    // Validate password
    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters',
      })
    }

    // Check whether email is already registered
    const existingUser = await User.findOne({
      email: cleanEmail,
    })

    if (existingUser) {
      return res.status(409).json({
        message: 'This email is already registered',
      })
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12)

    // Generate unique Mainstream ID
    let wishId = generateWishId()

    while (await User.exists({ wishId })) {
      wishId = generateWishId()
    }

    // Create new user
    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      wishId,
    })

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    return res.status(201).json({
      message: 'Welcome to Mainstream!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        wishId: user.wishId,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
      },
    })

  } catch (error) {
    console.error('Registration error:', error)

    // Handle duplicate email or Mainstream ID
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'This account or Mainstream ID already exists. Please try again.',
      })
    }

    return res.status(500).json({
      message: 'Registration failed',
    })
  }
})

// LOGIN
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({
        message: 'Enter your Gmail and password',
      })
    }

    const cleanEmail = email.trim().toLowerCase()

    // Find user account
    const user = await User.findOne({
      email: cleanEmail,
    })

    if (!user) {
      return res.status(401).json({
        message: 'Invalid Gmail or password',
      })
    }

    // Compare password with stored hash
    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    )

    if (!passwordMatches) {
      return res.status(401).json({
        message: 'Invalid Gmail or password',
      })
    }

    // Generate Mainstream ID for older accounts
    if (!user.wishId) {
      let newWishId = generateWishId()

      while (await User.exists({ wishId: newWishId })) {
        newWishId = generateWishId()
      }

      user.wishId = newWishId
      await user.save()
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        wishId: user.wishId,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
      },
    })

  } catch (error) {
    console.error('Login error:', error)

    return res.status(500).json({
      message: 'Login failed',
    })
  }
})

module.exports = router
