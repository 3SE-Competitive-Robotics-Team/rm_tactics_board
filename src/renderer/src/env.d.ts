/// <reference types="vite/client" />

interface ElectronAPI {
  savePlan: (plan: unknown) => Promise<{ success: boolean; filePath?: string; error?: string }>
  loadPlan: (name: string) => Promise<{ success: boolean; plan?: unknown; error?: string }>
  listPlans: () => Promise<{ success: boolean; plans?: string[]; error?: string }>
}

interface Window {
  electronAPI: ElectronAPI
}
