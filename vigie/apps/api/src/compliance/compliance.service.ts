import { Injectable } from '@nestjs/common';
import { AdminService, type TenantProfile } from '../admin/admin.service';
import { REGIMES, type Regime, type RegimeTrigger } from './regimes';

export interface RegimeStatus extends Regime {
  applicable: boolean;
}

export interface ComplianceMatrix {
  declared: boolean;
  profile: { is_manufacturer: boolean; is_essential_entity: boolean; is_financial_entity: boolean };
  regimes: RegimeStatus[];
}

/**
 * Matrice de conformité in-produit : dérive, pour le tenant courant et son
 * PROFIL DÉCLARÉ, les régimes applicables et leurs échéances citées. Aucune
 * échéance n'est inventée (données de `regimes.ts`, source EUR-Lex). Sans
 * déclaration, les régimes de profil ne sont PAS présentés comme applicables.
 */
@Injectable()
export class ComplianceService {
  constructor(private readonly admin: AdminService) {}

  async matrix(tenant: string): Promise<ComplianceMatrix> {
    const profile = await this.admin.getProfile(tenant);
    return {
      declared: profile.declared,
      profile: {
        is_manufacturer: profile.is_manufacturer,
        is_essential_entity: profile.is_essential_entity,
        is_financial_entity: profile.is_financial_entity,
      },
      regimes: REGIMES.map((r) => ({ ...r, applicable: isApplicable(r.trigger, profile) })),
    };
  }
}

// Sélecteur d'applicabilité par déclencheur (table de dispatch, pas de switch).
// RGPD (personal_data) : conditionnel au traitement de données personnelles ; un
// profil déclaré est présumé concerné (un SOC traite des données personnelles),
// le déclenchement effectif par incident restant porté par le fait `personal_data`.
const TRIGGER_SELECTS: Record<RegimeTrigger, (p: TenantProfile) => boolean> = {
  manufacturer: (p) => p.is_manufacturer,
  essential_entity: (p) => p.is_essential_entity,
  financial_entity: (p) => p.is_financial_entity,
  personal_data: () => true,
};

function isApplicable(trigger: RegimeTrigger, profile: TenantProfile): boolean {
  if (!profile.declared) return false; // rien n'est présumé applicable avant déclaration
  return TRIGGER_SELECTS[trigger](profile);
}
