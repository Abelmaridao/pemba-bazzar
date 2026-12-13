// Escolhe o backend: servidor Cloudflare (real) ou demonstração (localStorage).
import { isConfigured } from './config.js';

let forced = null;
try { forced = localStorage.getItem('pb_mode'); } catch { /* ignora */ }

export const isDemo = forced === 'demo' || !isConfigured;
export const demoReason = forced === 'demo' ? 'forced' : (!isConfigured ? 'noconfig' : '');

let mod;
try {
  mod = await import(isDemo ? './backend-demo.js' : './backend-cloudflare.js');
} catch (e) {
  console.error(e);
  document.body.innerHTML = '<div style="font-family:system-ui;max-width:520px;margin:15vh auto;padding:24px;text-align:center"><h2>Não foi possível iniciar o Pemba Bazaar</h2><p>Verifique a ligação à internet e a configuração do servidor (config.js).</p><p style="color:#666;font-size:14px">' + String(e.message || e).replace(/[<>&]/g, '') + '</p></div>';
  throw e;
}
export default mod.default;
