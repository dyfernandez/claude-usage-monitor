import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Limits } from '../types'

const limits = atom({ plugin: 'usage-monitor', key: 'limits' } as const, [] as Limits)
const clock = atom({ plugin: 'usage-monitor', key: 'now' } as const, 0)

const LABELS: Record<string, string> = { five_hour: 'Sessão', seven_day: 'Semana' }
const WINDOW_MS: Record<string, number> = { five_hour: 5 * 3600_000, seven_day: 7 * 24 * 3600_000 }

const OK = '#5fbf8f'
const WARN = '#E0B341'
const CRIT = '#E5534B'
const ALERT_AT = 90
const WARN_AT = 60
const CRIT_AT = 85
const PACE_MARGIN = 0.1 // 10 pontos acima do ritmo uniforme já conta como "rápido"

const levelColor = (pct: number) => (pct >= CRIT_AT ? CRIT : pct >= WARN_AT ? WARN : OK)

// "4d 18h", "3h 12m", "25m": o tempo que falta, sempre com duas unidades no máximo.
function left(ms: number): string {
  if (ms <= 0) return 'renovando'
  const m = Math.floor(ms / 60_000)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${String(m % 60).padStart(2, '0')}m`
  return m < 1 ? '<1m' : `${m}m`
}

// Fração da janela que já passou: onde a barra estaria se o uso fosse uniforme.
function expected(kind: string, resetsAt: string | undefined, now: number): number | null {
  const win = WINDOW_MS[kind]
  const end = resetsAt ? new Date(resetsAt).getTime() : NaN
  if (!win || Number.isNaN(end)) return null
  return Math.max(0, Math.min(1, 1 - (end - now) / win))
}

// --- barra em imagem (pixels crus); sem suporte a imagem, cai para texto.
const CELL_W = 10
const CELL_H = 20
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function toBase64(d: Uint8Array): string {
  let out = ''
  for (let i = 0; i < d.length; i += 3) {
    const n = ((d[i] ?? 0) << 16) | ((d[i + 1] ?? 0) << 8) | (d[i + 2] ?? 0)
    out += B64[(n >> 18) & 63] as string
    out += B64[(n >> 12) & 63] as string
    out += i + 1 < d.length ? (B64[(n >> 6) & 63] as string) : '='
    out += i + 2 < d.length ? (B64[n & 63] as string) : '='
  }
  return out
}
const hexRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
]
// Ruído fixo: o pontilhado não pisca entre um desenho e outro.
const noise = (x: number, y: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return v - Math.floor(v)
}

// Barra de cantos redondos com preenchimento pontilhado (mais denso na ponta)
// e um risco claro onde o uso estaria se fosse uniforme.
function barImage(pct: number, pace: number | null, cols: number, color: string) {
  const w = cols * CELL_W
  const h = CELL_H
  const th = 10
  const y0 = (h - th) / 2
  const r = th / 2
  const col = hexRgb(color)
  const raw = (w * Math.max(0, Math.min(100, pct))) / 100
  const fx = raw > 0 ? Math.max(raw, 8) : 0 // com algum uso, a barra nunca some
  const mark = pace === null ? -1 : Math.round(pace * w)
  const data = new Uint8Array(w * h * 4)
  const put = (x: number, y: number, c: number[], a = 255) => {
    const i = (y * w + x) * 4
    data[i] = c[0] ?? 0
    data[i + 1] = c[1] ?? 0
    data[i + 2] = c[2] ?? 0
    data[i + 3] = a
  }
  for (let y = Math.floor(y0); y < y0 + th; y++) {
    for (let x = 0; x < w; x++) {
      const cx = Math.max(r, Math.min(w - r, x + 0.5))
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - (y0 + r)) > r) continue
      // Quase sólido, com só uma textura leve; a ponta é totalmente cheia.
      let density = fx > 0 ? 0.82 + 0.18 * Math.pow(x / fx, 1.2) : 1
      if (fx - x <= 4) density = 1
      if (x < fx && noise(Math.floor(x / 2), Math.floor(y / 2)) < density) {
        const k = 0.93 + 0.07 * noise(x, y)
        put(x, y, [Math.round(col[0] * k), Math.round(col[1] * k), Math.round(col[2] * k)])
      } else {
        put(x, y, [66, 66, 64])
      }
    }
  }
  if (mark >= 0) {
    for (let y = Math.floor(y0) - 3; y < y0 + th + 3; y++) {
      for (let x = mark - 1; x <= mark; x++) if (x >= 0 && x < w && y >= 0 && y < h) put(x, y, [236, 236, 232])
    }
  }
  return { rgba: toBase64(data), width: w, height: h }
}

// Barra de texto, para terminais sem imagem; o risco do ritmo vira "│".
function barText(pct: number, pace: number | null, cols: number) {
  const filled = Math.max(0, Math.min(cols, Math.round((pct / 100) * cols)))
  const cells = [...'░'.repeat(cols)].map((_, i): string => {
    if (i >= filled) return '░'
    const d = filled > 1 ? i / (filled - 1) : 1
    return d < 0.25 ? '▒' : d < 0.6 ? '▓' : '█'
  })
  if (pace !== null) cells[Math.min(cols - 1, Math.round(pace * cols))] = '│'
  return cells.join('')
}

// O aviso de 90% sai uma vez por janela: lembramos de qual renovação já avisamos.
async function alertIfNeeded($: EngineInterface, rows: Limits): Promise<void> {
  const seen = ((await $.store.get('alerted')) ?? {}) as Record<string, string>
  const now = await $.clock.now()
  let changed = false
  for (const row of rows) {
    const name = LABELS[row.kind]
    if (!name || row.percentUsed < ALERT_AT) continue
    const stamp = row.resetsAt ?? 'sem-data'
    if (seen[row.kind] === stamp) continue
    seen[row.kind] = stamp
    changed = true
    const end = row.resetsAt ? new Date(row.resetsAt).getTime() : NaN
    const resta = Number.isNaN(end) ? '' : ` · renova em ${left(end - now)}`
    $.ui.toast(`⚠ ${name} em ${Math.round(row.percentUsed)}%${resta}`, { timeoutMs: 12_000 })
  }
  if (changed) await $.store.set('alerted', seen)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const { rateLimits } = await $.session.usage()
    await update($, limits, () => rateLimits)
    await update($, clock, () => 0)
    await alertIfNeeded($, rateLimits)
    // O tempo que falta anda sozinho: um redesenho a cada 30 s.
    $.clock.every(30_000, async () => {
      const at = await $.clock.now()
      await update($, clock, () => at)
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      const { rateLimits } = await $.session.usage()
      await update($, limits, () => rateLimits)
      await alertIfNeeded($, rateLimits)
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rows = (await read($, limits)).filter(row => LABELS[row.kind])
    if (rows.length === 0) return next(e)

    await read($, clock) // só para o desenho acompanhar o relógio
    const now = await $.clock.now()
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const Image = (ui as any).Image
    const body = e.props.bodyColumns ?? 80
    const cols = Math.max(12, Math.min(30, body - 46))

    return (
      <Box flexDirection="column">
        {rows.map(row => {
          const pct = row.percentUsed
          const color = levelColor(pct)
          const hot = pct >= ALERT_AT
          const pace = expected(row.kind, row.resetsAt, now)
          const end = row.resetsAt ? new Date(row.resetsAt).getTime() : NaN
          const fast = pace !== null && pct >= 5 && pct / 100 > pace + PACE_MARGIN
          return (
            <Box key={row.kind} flexDirection="row" gap={1}>
              <Text bold color={hot ? CRIT : undefined}>
                {(hot ? '⚠ ' : '  ') + LABELS[row.kind]!.padEnd(6)}
              </Text>
              {Image ? (
                <Image
                  key={`bar-${row.kind}`}
                  source={barImage(pct, pace, cols, color)}
                  columns={cols}
                  rows={1}
                  alt=" "
                />
              ) : (
                <Text color={color}>{barText(pct, pace, cols)}</Text>
              )}
              <Text bold color={color}>
                {`${Math.round(pct)}%`.padStart(4)}
              </Text>
              {!Number.isNaN(end) && <Text dimColor>{`renova em ${left(end - now)}`}</Text>}
              {fast && <Text color={WARN}>↑ acima do ritmo</Text>}
            </Box>
          )
        })}
      </Box>
    )
  })
}
