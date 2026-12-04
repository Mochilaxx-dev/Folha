// Funções compartilhadas pelos dois apps
const sb = supabase.createClient(FOLHA_CONFIG.SUPABASE_URL, FOLHA_CONFIG.SUPABASE_ANON_KEY);

const $ = (sel, el = document) => el.querySelector(sel);

const h = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const dt = (data) => new Date(data).toLocaleString('pt-BR');

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

async function sha256(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function registrarSW() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
}
