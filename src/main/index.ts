import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { readFile, writeFile, readdir, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { IPC_CHANNELS, type TacticsPlan } from '../shared/types'

let mainWindow: BrowserWindow | null = null

const PLANS_DIR = join(app.getPath('documents'), 'RMTacticsBoard', 'plans')

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1200,
    minHeight: 800,
    title: 'RoboMaster 战术板',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// 注册 IPC 处理器
function registerIpcHandlers() {
  ipcMain.handle(IPC_CHANNELS.SAVE_PLAN, async (_event, plan: TacticsPlan) => {
    try {
      if (!existsSync(PLANS_DIR)) {
        await mkdir(PLANS_DIR, { recursive: true })
      }
      const filePath = join(PLANS_DIR, `${plan.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_')}.json`)
      await writeFile(filePath, JSON.stringify(plan, null, 2), 'utf-8')
      return { success: true, filePath }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.LOAD_PLAN, async (_event, name: string) => {
    try {
      const filePath = join(PLANS_DIR, `${name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_')}.json`)
      const data = await readFile(filePath, 'utf-8')
      return { success: true, plan: JSON.parse(data) as TacticsPlan }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.LIST_PLANS, async () => {
    try {
      if (!existsSync(PLANS_DIR)) {
        await mkdir(PLANS_DIR, { recursive: true })
        return { success: true, plans: [] }
      }
      const files = await readdir(PLANS_DIR)
      const plans = files
        .filter(f => f.endsWith('.json'))
        .map(f => f.replace('.json', ''))
      return { success: true, plans }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })
}

app.whenReady().then(() => {
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
