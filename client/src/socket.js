
import { io } from 'socket.io-client'

const configuredApiUrl = import.meta.env.VITE_API_URL
const socketOrigin = configuredApiUrl
  ? new URL(configuredApiUrl.replace(/\/api\/?$/, '') || '/', window.location.origin).origin
  : 'https://wish-social-5ceg.onrender.com'

const socket = io(socketOrigin, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 500,
  reconnectionDelayMax: 5000,
  timeout: 10000,
})

export default socket
