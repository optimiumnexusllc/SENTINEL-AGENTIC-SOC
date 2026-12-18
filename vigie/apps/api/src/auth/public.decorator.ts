import { CustomDecorator, SetMetadata } from '@nestjs/common';

// Marque une route comme publique (ni jeton ni tenant) : sondes de santé k8s.
// La garde globale AuthGuard la laisse passer. À n'employer QUE pour des routes
// sans donnée tenant.
export const IS_PUBLIC_KEY = 'vigie:isPublic';
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC_KEY, true);
