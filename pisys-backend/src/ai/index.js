import { crearGemini } from './gemini.js';
import { crearMock } from './mock.js';

export function crearMotorIA(config, fetchFn) {
  if (config.ai.provider === 'gemini') {
    if (!config.ai.geminiKey) throw new Error('AI_PROVIDER=gemini requiere GEMINI_API_KEY.');
    return crearGemini({ apiKey: config.ai.geminiKey, modelo: config.ai.geminiModel, fetchFn });
  }
  return crearMock();
}
