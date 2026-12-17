// Types du service regtimer (miroir de la sortie de packages/content/reg_timer.py).
// Le métier reste la source unique : ces types décrivent son contrat HTTP.

export interface RegStepStatus {
  state: 'upcoming' | 'due_soon' | 'overdue' | 'conditional';
  remaining_h?: number;
  note: string;
}

export interface RegStep {
  step: string;
  description: string;
  deadline: string | null;
  status: RegStepStatus;
}

export interface RegRegime {
  id: string;
  label: string;
  ref: string;
  recipients: string;
  steps: RegStep[];
  required_content: string[];
}

export interface RegAssessment {
  aware_at: string;
  assessed_at: string;
  severity: string | null;
  regimes: RegRegime[];
  applicable_count: number;
  disclaimer: string;
}

export interface RegServiceResponse {
  assessment: RegAssessment;
  skeleton: unknown;
  markdown: string;
}

// Indicateurs attendus par reg_timer : rôle (profil tenant) + propriétés incident.
export interface IncidentFacts {
  id?: string;
  aware_at: string;
  severity?: string;
  flags: Record<string, boolean>;
}
