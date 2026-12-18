// Lê os feeds RSS/Atom de shared/noticias-fontes.json e grava shared/noticias.json.
// Roda no GitHub Actions (servidor), por isso não há bloqueio de CORS.
// Sem dependências: faz a leitura do XML com expressões regulares simples.
import { readFile, writeFile } from 'node:fs/promises';

const FONTES = 'shared/noticias-fontes.json';
const SAIDA = 'shared/noticias.json';
const MAX_ITENS = 40;
const DIAS_VALIDADE = 60;

const decodificar = (t) => String(t ?? '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const tag = (bloco, nome) => {
  const m = bloco.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, 'i'));
  return m ? decodificar(m[1]) : '';
};

// Lê itens de RSS 2.0 (<item>) e de RDF da Receita (<item rdf:about="...">)
function lerItens(xml) {
  const itens = [];
  for (const m of xml.matchAll(/<item\b([^>]*)>([\s\S]*?)<\/item>/gi)) {
    const attrs = m[1], bloco = m[2];
    const about = attrs.match(/rdf:about="([^"]+)"/i)?.[1] ?? '';
    const titulo = tag(bloco, 'title');
    const link = tag(bloco, 'link') || about;
    const data = tag(bloco, 'pubDate') || tag(bloco, 'dc:date') || tag(bloco, 'updated') || tag(bloco, 'published');
    const categoria = tag(bloco, 'category');
    const resumo = tag(bloco, 'description');
    if (!titulo || !/^https?:\/\//.test(link)) continue;
    const quando = new Date(data);
    if (isNaN(quando)) continue;
    itens.push({ titulo, link, data: quando.toISOString(), categoria, resumo: resumo.slice(0, 220) });
  }
  return itens;
}

async function buscar(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'folha-noticias/1.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

async function main() {
  const fontes = JSON.parse(await readFile(FONTES, 'utf8'));
  const todos = new Map();
  let ok = 0;

  for (const f of fontes) {
    try {
      const xml = await buscar(f.url);
      const filtro = f.filtro ? new RegExp(f.filtro, 'i') : null;
      const itens = lerItens(xml).filter((i) => !filtro || filtro.test(`${i.titulo} ${i.categoria} ${i.resumo}`));
      for (const i of itens) todos.set(i.link, { ...i, fonte: f.nome });
      ok++;
      console.log(`${f.nome}: ${itens.length} notícia(s) relevante(s)`);
    } catch (err) {
      console.warn(`${f.nome}: falhou (${err.message}); mantendo as notícias anteriores dessa fonte`);
    }
  }

  // Se nenhuma fonte respondeu, não apaga o arquivo atual
  if (ok === 0) {
    console.warn('Nenhuma fonte respondeu. Arquivo não alterado.');
    return;
  }

  // Mantém as notícias antigas das fontes que falharam
  let anteriores = [];
  try { anteriores = JSON.parse(await readFile(SAIDA, 'utf8')).itens || []; } catch { /* primeira vez */ }
  const limite = Date.now() - DIAS_VALIDADE * 86400000;
  for (const a of anteriores) {
    if (!todos.has(a.link) && new Date(a.data).getTime() >= limite) todos.set(a.link, a);
  }

  const itens = [...todos.values()]
    .filter((i) => new Date(i.data).getTime() >= limite)
    .sort((a, b) => new Date(b.data) - new Date(a.data))
    .slice(0, MAX_ITENS);

  await writeFile(SAIDA, JSON.stringify({ atualizado_em: new Date().toISOString(), itens }, null, 2) + '\n');
  console.log(`Gravadas ${itens.length} notícias em ${SAIDA}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
