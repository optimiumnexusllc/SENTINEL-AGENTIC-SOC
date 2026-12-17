// Module à EFFET DE BORD, importé en tout premier par main.ts. Les `require`
// étant émis dans l'ordre des imports, démarrer l'OTel ici garantit que
// l'auto-instrumentation patche http/express/nestjs/pg AVANT que le reste de
// l'application ne les charge. Un appel depuis main.ts, lui, s'exécuterait
// après tous les imports — trop tard.
import { startOtel } from './otel';

startOtel();
