export type Limits = { kind: string; percentUsed: number; resetsAt?: string }[]

declare module 'claude-code' {
  interface PluginState {
    'usage-monitor': { limits: Limits; now: number }
  }
}
