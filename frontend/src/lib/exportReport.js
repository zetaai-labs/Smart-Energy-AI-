import { toast } from 'sonner'
import { API_URL } from './api'
import { getToken } from './session'
import { usingMocks } from './dataMode'

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows) {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n')
}

// Try GET /api/reports/export first; if the backend does not have it yet, build the
// file in the browser (CSV) or open a print-ready page (PDF via the browser's Save as PDF).
export async function exportReport(format, { rows, html, assetId }) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
  if (!usingMocks()) {
    try {
      const token = getToken()
      const qs = new URLSearchParams({ format, ...(assetId ? { asset_id: assetId } : {}) })
      const res = await fetch(`${API_URL}/api/reports/export?${qs}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      if (res.ok) {
        download(await res.blob(), `petrosense-report-${stamp}.${format}`)
        toast.success(`${format.toUpperCase()} report downloaded from the server`)
        return
      }
    } catch {
      /* fall back to the browser export */
    }
  }
  if (format === 'csv') {
    download(new Blob([toCsv(rows)], { type: 'text/csv' }), `petrosense-report-${stamp}.csv`)
    toast.success('CSV exported', { description: `${rows.length} rows` })
    return
  }
  const win = window.open('', '_blank')
  if (!win) {
    toast.error('Pop-up blocked: allow pop-ups to print the PDF report')
    return
  }
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => win.print(), 300)
}
