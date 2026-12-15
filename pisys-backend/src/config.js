// Configuración centralizada: todo viene de variables de entorno.
import { randomBytes } from 'node:crypto';

const entero = (valor, defecto) => {
  const n = Number.parseInt(valor, 10);
  return Number.isFinite(n) && n > 0 ? n : defecto;
};

export function loadConfig(env = process.env) {
  const produccion = env.NODE_ENV === 'production';
  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    if (produccion) throw new Error('JWT_SECRET es obligatorio en producción (mínimo 32 caracteres).');
    jwtSecret = randomBytes(32).toString('hex'); // solo desarrollo: las sesiones no sobreviven a un reinicio
  }
  const geminiKey = env.GEMINI_API_KEY || '';
  const provider = env.AI_PROVIDER || (geminiKey ? 'gemini' : 'mock');
  return Object.freeze({
    produccion,
    port: entero(env.PORT, 3000),
    jwtSecret,
    jwtTtlSeconds: entero(env.JWT_TTL_SECONDS, 8 * 3600),
    corsOrigin: env.CORS_ORIGIN || 'http://localhost:5173',
    publicUrl: (env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, ''),
    zonaHoraria: env.TZ_NEGOCIO || 'America/Santiago',
    storageDir: env.STORAGE_DIR || './storage',
    maxCvBytes: entero(env.MAX_CV_BYTES, 2 * 1024 * 1024),
    dbMode: env.DB_MODE || 'memory',
    docsMode: env.DOCS_MODE || 'memory',
    oracle: {
      user: env.ORACLE_USER || '',
      password: env.ORACLE_PASSWORD || '',
      connectString: env.ORACLE_CONNECT_STRING || 'localhost:1521/XEPDB1',
    },
    mongo: { uri: env.MONGO_URI || 'mongodb://localhost:27017', db: env.MONGO_DB || 'pisys_nosql' },
    ai: { provider, geminiKey, geminiModel: env.GEMINI_MODEL || 'gemini-3.8-flash' },
    seedDemo: env.SEED_DEMO === 'true',
    seedPassword: env.SEED_PASSWORD || 'Pisys#2026',
  });
}
