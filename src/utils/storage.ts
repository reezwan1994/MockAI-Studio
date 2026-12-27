import type { InterviewScorecard, SavedRolePreset } from '../types/interview';

const REPORTS_KEY = 'mockai_past_reports_v1';
const ROLES_KEY = 'mockai_saved_roles_v1';
const SETTINGS_KEY = 'mockai_settings_v1';

export interface AppSettings {
  voiceName: 'Kore' | 'Zephyr' | 'Charon' | 'Puck';
  defaultCaptions: boolean;
  candidateName: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  voiceName: 'Kore',
  defaultCaptions: true,
  candidateName: 'Candidate',
};

export function loadPastReports(): InterviewScorecard[] {
  try {
    const raw = localStorage.getItem(REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReport(report: InterviewScorecard): InterviewScorecard[] {
  const existing = loadPastReports().filter((r) => r.id !== report.id);
  const next = [report, ...existing].slice(0, 20);
  localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
  return next;
}

export function deleteReport(id: string): InterviewScorecard[] {
  const next = loadPastReports().filter((r) => r.id !== id);
  localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
  return next;
}

export function loadSavedRoles(): SavedRolePreset[] {
  try {
    const raw = localStorage.getItem(ROLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRolePreset(role: SavedRolePreset): SavedRolePreset[] {
  const existing = loadSavedRoles().filter((r) => r.id !== role.id);
  const next = [role, ...existing].slice(0, 15);
  localStorage.setItem(ROLES_KEY, JSON.stringify(next));
  return next;
}

export function deleteRolePreset(id: string): SavedRolePreset[] {
  const next = loadSavedRoles().filter((r) => r.id !== id);
  localStorage.setItem(ROLES_KEY, JSON.stringify(next));
  return next;
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): AppSettings {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  return settings;
}
