const { app, BrowserWindow, shell } = require('electron')

const appUrl = process.env.MAINSTREAM_WEB_URL || 'https://wish-social-5ceg.onrender.com'
const appOrigin = new URL(appUrl).origin

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: 'Mainstream',
    backgroundColor: '#fbfaff',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })

  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== appOrigin) event.preventDefault()
  })
  window.loadURL(appUrl)
}

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('com.mainstream.desktop')
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
