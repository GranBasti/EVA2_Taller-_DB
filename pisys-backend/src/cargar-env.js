export function cargarEnv(ruta = '.env') {
  try {
    process.loadEnvFile(ruta);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}