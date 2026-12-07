import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limits } from '../types'

const limits = atom({ plugin: 'usage-monitor', key: 'limits' } as const, [] as Limits)

const LABELS: Record<string, string> = {
  five_hour: 'Sessão',
  seven_day: 'Semana',
}

const WIDTH = 20

function bar(percent: number) {
  const filled = Math.max(0, Math.min(WIDTH, Math.round(percent / (100 / WIDTH))))
  return '█'.repeat(filled) + '░'.repeat(WIDTH - filled)
}

function when(iso?: string) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const { rateLimits } = await $.session.usage()
    await update($, limits, () => rateLimits)

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      const { rateLimits } = await $.session.usage()
      await update($, limits, () => rateLimits)
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rows = (await read($, limits)).filter(row => LABELS[row.kind])

    if (rows.length === 0) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        {rows.map(row => (
          <Text key={row.kind}>
            {LABELS[row.kind]} {bar(row.percentUsed)} {row.percentUsed}%
            {row.resetsAt ? ` · renova ${when(row.resetsAt)}` : ''}
          </Text>
        ))}
      </Box>
    )
  })
}
