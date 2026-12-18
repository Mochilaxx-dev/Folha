// Regras do departamento pessoal usadas pelos dois apps: datas, feriados do Rio e férias.

// ---------- DATAS (sempre "YYYY-MM-DD", sem fuso horário) ----------
const dpData = (iso) => { const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(a, m - 1, d); };
const dpIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dpBr = (d) => (d ? (typeof d === 'string' ? dpData(d) : d).toLocaleDateString('pt-BR') : '—');
const dpSomaDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dpSomaAnos = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
const dpHoje = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const dpDiasEntre = (a, b) => Math.round((b - a) / 86400000);
const DP_SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const DP_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// Lê "dd/mm/aaaa" ou "aaaa-mm-dd" e devolve "aaaa-mm-dd" (ou null)
function dpLerData(texto) {
  const t = String(texto ?? '').trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (m) {
    const ano = m[3].length === 2 ? 2000 + +m[3] - (+m[3] > 50 ? 100 : 0) : +m[3];
    return dpIso(new Date(ano, +m[2] - 1, +m[1]));
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// ---------- FERIADOS DO RIO DE JANEIRO (capital) ----------
function dpPascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(ano, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

// tipo: 'nacional' | 'estadual' | 'municipal' | 'facultativo'
function dpFeriadosRio(ano) {
  const fixos = [
    [1, 1, 'Confraternização Universal', 'nacional'],
    [20, 1, 'São Sebastião (padroeiro do Rio)', 'municipal'],
    [21, 4, 'Tiradentes', 'nacional'],
    [23, 4, 'São Jorge', 'estadual'],
    [1, 5, 'Dia do Trabalho', 'nacional'],
    [7, 9, 'Independência do Brasil', 'nacional'],
    [12, 10, 'Nossa Senhora Aparecida', 'nacional'],
    [2, 11, 'Finados', 'nacional'],
    [15, 11, 'Proclamação da República', 'nacional'],
    [20, 11, 'Dia da Consciência Negra', 'nacional'],
    [25, 12, 'Natal', 'nacional'],
  ];
  const lista = fixos.map(([d, m, nome, tipo]) => ({ data: new Date(ano, m - 1, d), nome, tipo }));
  const p = dpPascoa(ano);
  lista.push(
    { data: dpSomaDias(p, -48), nome: 'Carnaval (segunda-feira)', tipo: 'facultativo' },
    { data: dpSomaDias(p, -47), nome: 'Carnaval (terça-feira)', tipo: 'facultativo' },
    { data: dpSomaDias(p, -46), nome: 'Quarta-feira de Cinzas (até 14h)', tipo: 'facultativo' },
    { data: dpSomaDias(p, -2), nome: 'Sexta-feira Santa', tipo: 'nacional' },
    { data: dpSomaDias(p, 60), nome: 'Corpus Christi', tipo: 'facultativo' },
  );
  return lista.sort((a, b) => a.data - b.data);
}

const DP_TIPO_FERIADO = {
  nacional: 'Nacional', estadual: 'Estadual (RJ)', municipal: 'Municipal (Rio)', facultativo: 'Ponto facultativo',
};

// ---------- FÉRIAS (CLT) ----------
// Período aquisitivo: 12 meses a partir da admissão. Depois dele, a empresa tem mais 12 meses
// (período concessivo) para dar as férias; passado esse prazo, as férias "vencem".
// Considera 30 dias por período (não desconta faltas: art. 130 da CLT pode reduzir).
function dpPeriodosFerias(admissaoIso, ferias, hoje = dpHoje()) {
  if (!admissaoIso) return [];
  const adm = dpData(admissaoIso);
  const periodos = [];
  for (let k = 0; dpSomaAnos(adm, k) <= hoje; k++) {
    const inicio = dpSomaAnos(adm, k);
    const fim = dpSomaDias(dpSomaAnos(adm, k + 1), -1);
    const limite = dpSomaDias(dpSomaAnos(adm, k + 2), -1);
    const marcadas = (ferias || []).filter((f) => f.aquisitivo_inicio === dpIso(inicio));
    const dias = marcadas.reduce((s, f) => s + f.dias, 0);
    const completo = fim < hoje;
    const saldo = Math.max(0, 30 - dias);
    let status, classe;
    if (saldo === 0) { status = 'Férias marcadas/gozadas'; classe = 'ok'; }
    else if (!completo) { status = 'Em aquisição'; classe = 'neutro'; }
    else if (limite < hoje) { status = 'Vencidas'; classe = 'alerta'; }
    else if (dpDiasEntre(hoje, limite) <= 90) { status = 'Vencem em breve'; classe = 'alerta'; }
    else { status = 'Disponíveis'; classe = 'espera'; }
    periodos.push({ inicio, fim, limite, marcadas, dias, saldo, completo, status, classe });
  }
  return periodos.reverse();
}

// Férias marcadas que ainda não terminaram (a mais próxima primeiro)
function dpProximasFerias(ferias, hoje = dpHoje()) {
  return (ferias || [])
    .map((f) => ({ ...f, ini: dpData(f.inicio), fim: dpSomaDias(dpData(f.inicio), f.dias - 1) }))
    .filter((f) => f.fim >= hoje)
    .sort((a, b) => a.ini - b.ini);
}
