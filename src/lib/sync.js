// Optional Supabase sync.
//
// WriteForm works with zero configuration: forms and responses live in
// localStorage and answers travel back as WRF1 codes. Set these two build-time
// variables and responses are *also* delivered automatically:
//
//   VITE_SUPABASE_URL=https://<project>.supabase.co
//   VITE_SUPABASE_ANON_KEY=<anon public key or sb_publishable_…>
//
// Either key name works (VITE_SUPABASE_PUBLISHABLE_KEY is accepted too). Both
// resolve to the anon Postgres role, so the same grants apply. Keys are public
// by design — row-level security plus the RPCs in supabase/schema.sql keep the
// table unreadable without a form's owner key.

const BASE = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '')
const KEY = String(
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  '',
)

export const syncEnabled = Boolean(BASE && KEY)

async function rpc(name, args) {
  // Legacy anon keys are JWTs and belong in both headers. Newer publishable
  // keys are opaque strings that Supabase only accepts on `apikey`, so sending
  // one as a bearer token would fail.
  const headers = { 'Content-Type': 'application/json', apikey: KEY }
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`

  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Sync request “${name}” failed (${res.status}). ${detail.slice(0, 160)}`)
  }
  const text = await res.text()
  return text ? JSON.parse(text) : null
}

/** A 48-char random secret that never leaves the owner's browser. */
export function randomKey() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Register this form's owner key. First writer wins; safe to call repeatedly. */
export async function claimForm(formId, ownerKey) {
  if (!syncEnabled || !ownerKey) return false
  const ok = await rpc('wf_claim_form', { p_form_id: formId, p_read_key: ownerKey })
  return Boolean(ok)
}

/** Send one finished answer to the shared table. */
export async function pushResponse(formId, response) {
  if (!syncEnabled) return false
  await rpc('wf_submit', {
    p_form_id: formId,
    p_id: response.id,
    p_submitted_at: new Date(response.submittedAt).toISOString(),
    p_answers: response.answers ?? {},
  })
  return true
}

/** Read every answer for a form, but only with the matching owner key. */
export async function pullResponses(formId, ownerKey) {
  if (!syncEnabled || !ownerKey) return []
  const rows = await rpc('wf_pull_responses', { p_form_id: formId, p_read_key: ownerKey })
  if (!Array.isArray(rows)) return []
  return rows.map((row) => ({
    id: String(row.id),
    submittedAt: new Date(row.submitted_at).getTime() || Date.now(),
    answers: row.answers && typeof row.answers === 'object' ? row.answers : {},
  }))
}
