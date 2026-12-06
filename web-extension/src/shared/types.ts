export const APPLICATION_SOURCES = ['justjoin', 'nofluff', 'pracuj', 'linkedin', 'other'] as const;
export type ApplicationSource = (typeof APPLICATION_SOURCES)[number];

export const WORK_MODES = ['remote', 'hybrid', 'office', 'unknown'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const INITIAL_APPLICATION_STATUSES = ['saved', 'applied'] as const;
export type InitialApplicationStatus = (typeof INITIAL_APPLICATION_STATUSES)[number];

export type ExtractionMethod = 'json-ld' | 'nofluff-dom' | 'linkedin-dom' | 'fallback';

export interface ExtractedJobOffer {
  company: string;
  position: string;
  url: string;
  source: ApplicationSource;
  workMode: WorkMode;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  method: ExtractionMethod;
}

export interface CreateApplicationPayload {
  company: string;
  position: string;
  url: string | null;
  source: ApplicationSource;
  work_mode: WorkMode;
  salary_min: number | null;
  salary_max: number | null;
  currency: string | null;
  status: InitialApplicationStatus;
  notes: string | null;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}
