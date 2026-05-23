/**
 * Formatting utilities for financial data display.
 * Used consistently across all dashboard tables and charts.
 */

// ─── Currency ─────────────────────────────────────────────────────────────────

/**
 * Formats a number as Indian Rupee with appropriate suffix (K/L/Cr).
 * e.g. 25000000 → ₹2.50 Cr
 */
export function formatCurrency(value: number, compact = true): string {
  if (isNaN(value)) return '—'
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''

  if (compact) {
    if (abs >= 1_00_00_000) {  // >= 1 Crore
      return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`
    }
    if (abs >= 1_00_000) {     // >= 1 Lakh
      return `${sign}₹${(abs / 1_00_000).toFixed(2)} L`
    }
    if (abs >= 1_000) {        // >= 1 Thousand
      return `${sign}₹${(abs / 1_000).toFixed(1)} K`
    }
  }

  return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/**
 * Formats a raw price number (no suffix, just ₹XX,XX,XXX.XX).
 */
export function formatPrice(value: number): string {
  if (isNaN(value)) return '—'
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/**
 * Formats a number with K/M suffix (for volumes, counts).
 */
export function formatNumber(value: number): string {
  if (isNaN(value)) return '—'
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${(abs / 1_000).toFixed(1)}K`
  return value.toLocaleString('en-IN')
}

// ─── Percentages ──────────────────────────────────────────────────────────────

export function formatPct(value: number, decimals = 2): string {
  if (isNaN(value)) return '—'
  return `${value >= 0 ? '+' : ''}${value.toFixed(decimals)}%`
}

export function formatPctAbs(value: number, decimals = 2): string {
  if (isNaN(value)) return '—'
  return `${Math.abs(value).toFixed(decimals)}%`
}

// ─── P&L coloring ─────────────────────────────────────────────────────────────

export function pnlClass(value: number): string {
  if (value > 0) return 'pnl-positive'
  if (value < 0) return 'pnl-negative'
  return 'pnl-zero'
}

export function changeClass(value: number): string {
  if (value > 0) return 'text-success'
  if (value < 0) return 'text-danger'
  return 'text-surface-400'
}

// ─── Severity ─────────────────────────────────────────────────────────────────

export function severityColor(severity: string): string {
  switch (severity) {
    case 'critical': return '#da3633'
    case 'medium':   return '#d29922'
    case 'low':      return '#3fb950'
    default:         return '#8b949e'
  }
}

export function severityBg(severity: string): string {
  switch (severity) {
    case 'critical': return 'rgba(218,54,51,0.12)'
    case 'medium':   return 'rgba(210,153,34,0.12)'
    case 'low':      return 'rgba(63,185,80,0.10)'
    default:         return 'rgba(139,148,158,0.08)'
  }
}

// ─── Risk score ───────────────────────────────────────────────────────────────

export function riskScoreColor(score: number): string {
  if (score >= 76) return '#da3633'
  if (score >= 51) return '#e88c3a'
  if (score >= 26) return '#d29922'
  return '#3fb950'
}

export function riskScoreLabel(score: number): string {
  if (score >= 76) return 'Critical'
  if (score >= 51) return 'High'
  if (score >= 26) return 'Medium'
  return 'Low'
}

export function riskScoreBadgeClass(score: number): string {
  if (score >= 76) return 'badge-critical'
  if (score >= 51) return 'badge badge-medium'  // reuse medium
  if (score >= 26) return 'badge-medium'
  return 'badge-low'
}

// ─── Dates ────────────────────────────────────────────────────────────────────

/**
 * Returns a human-readable relative time string.
 * e.g. "2m ago", "1h ago", "3d ago"
 */
export function formatRelativeTime(iso: string | undefined): string {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60)  return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

/**
 * Formats a timestamp for table display.
 * e.g. "23 May 2026, 14:32:18"
 */
export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

/**
 * Formats just the time portion HH:MM:SS.
 */
export function formatTime(iso: string | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-IN', { hour12: false })
}

/**
 * Formats just the date portion DD MMM YYYY.
 */
export function formatDate(iso: string | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

// ─── Market hours ─────────────────────────────────────────────────────────────

export function isMarketOpen(): boolean {
  const now = new Date()
  const day = now.getDay()
  if (day === 0 || day === 6) return false
  const h = now.getHours(), m = now.getMinutes()
  const mins = h * 60 + m
  return mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30
}

export function marketStatus(): { open: boolean; label: string } {
  const open = isMarketOpen()
  return {
    open,
    label: open ? 'Market Open' : 'Market Closed',
  }
}

// ─── Volume ───────────────────────────────────────────────────────────────────

export function formatVolume(v: number): string {
  if (v >= 1_00_00_000) return `${(v / 1_00_00_000).toFixed(2)} Cr`
  if (v >= 1_00_000)    return `${(v / 1_00_000).toFixed(2)} L`
  if (v >= 1_000)       return `${(v / 1_000).toFixed(1)} K`
  return v.toString()
}

// ─── Hash truncation (for audit log display) ──────────────────────────────────

export function truncateHash(hash: string, chars = 12): string {
  if (!hash || hash.length <= chars * 2 + 3) return hash
  return `${hash.slice(0, chars)}…${hash.slice(-chars)}`
}
