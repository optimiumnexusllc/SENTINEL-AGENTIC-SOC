import type { Band } from './priority';

export interface Vulnerability {
  id: string;
  cve: string | null;
  component: string | null;
  band: Band;
  priority_score: number;
  sla_due: string | null;
  status: string;
}
