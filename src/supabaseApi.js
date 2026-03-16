import { supabase } from './supabaseClient'

// ── PARTICIPANTS ──────────────────────────────
export const fetchParticipants = async () => {
  const { data, error } = await supabase
    .from('participants')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export const upsertParticipant = async (participant) => {
  const { data, error } = await supabase
    .from('participants')
    .upsert(participant, { onConflict: 'id' })
    .select()
  if (error) throw error
  return data[0]
}

export const insertParticipant = async (participant) => {
  const { data, error } = await supabase
    .from('participants')
    .insert(participant)
    .select()
  if (error) throw error
  return data[0]
}

// ── COHORTS ───────────────────────────────────
export const fetchCohorts = async () => {
  const { data, error } = await supabase
    .from('cohorts')
    .select('*')
    .order('id')
  if (error) throw error
  return data
}

export const insertCohort = async (cohort) => {
  const { data, error } = await supabase
    .from('cohorts')
    .insert(cohort)
    .select()
  if (error) throw error
  return data[0]
}

export const updateCohort = async (id, updates) => {
  const { data, error } = await supabase
    .from('cohorts')
    .update(updates)
    .eq('id', id)
    .select()
  if (error) throw error
  return data[0]
}

// ── ATTENDANCE ────────────────────────────────
export const fetchAttendance = async (cohortId) => {
  const { data, error } = await supabase
    .from('attendance_records')
    .select('*')
    .eq('cohort_id', cohortId)
    .order('session_num')
  if (error) throw error
  return data
}

export const upsertAttendance = async (record) => {
  const { data, error } = await supabase
    .from('attendance_records')
    .upsert(record, { onConflict: 'cohort_id,session_num,participant_id' })
    .select()
  if (error) throw error
  return data[0]
}

// ── AUDIT LOG ─────────────────────────────────
export const insertAuditLog = async (entry) => {
  const { error } = await supabase
    .from('audit_log')
    .insert(entry)
  if (error) console.error('Audit log error:', error)
}

export const fetchAuditLog = async () => {
  const { data, error } = await supabase
    .from('audit_log')
    .select('*')
    .order('ts', { ascending: false })
    .limit(500)
  if (error) throw error
  return data
}
