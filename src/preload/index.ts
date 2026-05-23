import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '../shared/types'

contextBridge.exposeInMainWorld('electronAPI', {
  savePlan: (plan: any) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_PLAN, plan),
  loadPlan: (name: string) => ipcRenderer.invoke(IPC_CHANNELS.LOAD_PLAN, name),
  listPlans: () => ipcRenderer.invoke(IPC_CHANNELS.LIST_PLANS),
})
