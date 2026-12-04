// Folha de ponto mensal em PDF. Gerada no navegador (pdf-lib), sem gravar nada no banco.
// Saída: PDF A4 com cabeçalho, 31 dias, colunas de horário, totais e duas assinaturas.

const PONTO_FERIADOS_FIXOS = [
  [1, 1, 'Confraternização Universal'],
  [21, 4, 'Tiradentes'],
  [1, 5, 'Dia do Trabalho'],
  [7, 9, 'Independência do Brasil'],
  [12, 10, 'Nossa Senhora Aparecida'],
  [2, 11, 'Finados'],
  [15, 11, 'Proclamação da República'],
  [20, 11, 'Dia da Consciência Negra'],
  [25, 12, 'Natal'],
];

// Data da Páscoa (algoritmo de Meeus/Jones/Butcher)
function pontoPascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

// Retorna um Map "mes-dia" -> nome do feriado, somando nacionais, móveis e os informados pela empresa
function pontoFeriados(ano, extras) {
  const mapa = new Map();
  for (const [d, m, nome] of PONTO_FERIADOS_FIXOS) mapa.set(`${m}-${d}`, nome);
  const pascoa = pontoPascoa(ano);
  const somaDias = (n) => new Date(pascoa.getTime() + n * 86400000);
  const sextaSanta = somaDias(-2), corpusChristi = somaDias(60);
  mapa.set(`${sextaSanta.getUTCMonth() + 1}-${sextaSanta.getUTCDate()}`, 'Sexta-feira Santa');
  mapa.set(`${corpusChristi.getUTCMonth() + 1}-${corpusChristi.getUTCDate()}`, 'Corpus Christi');
  for (const { dia, mes, nome } of extras) mapa.set(`${mes}-${dia}`, nome);
  return mapa;
}

// Lê linhas no formato "dd/mm - Nome do feriado" (uma por linha)
function pontoLerFeriadosExtras(texto) {
  return String(texto || '').split('\n').map((l) => l.trim()).filter(Boolean).flatMap((linha) => {
    const m = linha.match(/^(\d{1,2})\/(\d{1,2})\s*[-–]\s*(.+)$/);
    return m ? [{ dia: +m[1], mes: +m[2], nome: m[3].trim() }] : [];
  });
}

const PONTO_DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const PONTO_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// dados: { empresa, nome, cpf, matricula, cargo, jornada, ano, mes, feriadosExtras: [...] }
async function gerarFolhaPonto(dados) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.create();
  const pagina = pdf.addPage([595.28, 841.89]); // A4
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const preto = rgb(0.1, 0.1, 0.12), cinza = rgb(0.45, 0.47, 0.52);
  const fundoFds = rgb(0.93, 0.93, 0.94), linha = rgb(0.7, 0.72, 0.76);

  const H = 841.89;
  const y = (topo) => H - topo; // converte a partir do topo da página
  const texto = (t, x, topo, tam = 9, fonte = normal, cor = preto) =>
    pagina.drawText(String(t ?? ''), { x, y: y(topo) - tam, size: tam, font: fonte, color: cor });
  const reta = (x1, t1, x2, t2, cor = linha, esp = 0.6) =>
    pagina.drawLine({ start: { x: x1, y: y(t1) }, end: { x: x2, y: y(t2) }, thickness: esp, color: cor });
  const caixa = (x, topo, w, h, cor) =>
    pagina.drawRectangle({ x, y: y(topo + h), width: w, height: h, color: cor });

  const MARGEM = 40, LARGURA = 595.28 - 2 * MARGEM, FIM = MARGEM + LARGURA;
  const mesNome = PONTO_MESES[dados.mes - 1];

  // Cabeçalho
  texto(dados.empresa || 'DRG Contábil', MARGEM, 36, 10, negrito, cinza);
  texto('FOLHA DE PONTO', MARGEM, 52, 16, negrito);
  texto(`${mesNome} / ${dados.ano}`, FIM - 150, 56, 11, negrito);
  reta(MARGEM, 76, FIM, 76, preto, 1);

  const campos = [
    ['Funcionário', dados.nome, MARGEM, 84, 330],
    ['CPF', dados.cpf, MARGEM + 340, 84, 175],
    ['Matrícula', dados.matricula, MARGEM, 110, 170],
    ['Cargo / função', dados.cargo, MARGEM + 180, 110, 335],
    ['Jornada', dados.jornada, MARGEM, 136, LARGURA],
  ];
  for (const [rotulo, valor, x, topo, larg] of campos) {
    texto(rotulo.toUpperCase(), x, topo, 7, negrito, cinza);
    texto(valor || '', x, topo + 9, 10);
    reta(x, topo + 24, x + larg, topo + 24);
  }

  // Tabela
  const colunas = [
    { t: 'Dia', w: 30 }, { t: 'Sem.', w: 32 }, { t: 'Entrada', w: 56 }, { t: 'Saída alm.', w: 58 },
    { t: 'Volta alm.', w: 58 }, { t: 'Saída', w: 56 }, { t: 'Total', w: 48 }, { t: 'H. extra', w: 50 },
  ];
  const usado = colunas.reduce((s, c) => s + c.w, 0);
  colunas.push({ t: 'Observações', w: LARGURA - usado });
  const xs = [];
  let acc = MARGEM;
  for (const c of colunas) { xs.push(acc); acc += c.w; }

  const TOPO_TAB = 168, ALT_CAB = 20, ALT_LIN = 16;
  caixa(MARGEM, TOPO_TAB, LARGURA, ALT_CAB, rgb(0.9, 0.91, 0.95));
  colunas.forEach((c, i) => texto(c.t, xs[i] + 4, TOPO_TAB + 6, 7.5, negrito));

  const feriados = pontoFeriados(dados.ano, dados.feriadosExtras || []);
  const diasNoMes = new Date(Date.UTC(dados.ano, dados.mes, 0)).getUTCDate();
  const base = TOPO_TAB + ALT_CAB;

  for (let d = 1; d <= 31; d++) {
    const topo = base + (d - 1) * ALT_LIN;
    if (d <= diasNoMes) {
      const diaSemana = new Date(Date.UTC(dados.ano, dados.mes - 1, d)).getUTCDay();
      const feriado = feriados.get(`${dados.mes}-${d}`);
      const fds = diaSemana === 0 || diaSemana === 6;
      if (fds || feriado) caixa(MARGEM, topo, LARGURA, ALT_LIN, fundoFds);
      texto(String(d).padStart(2, '0'), xs[0] + 4, topo + 4.5, 8.5);
      texto(PONTO_DIAS_SEMANA[diaSemana], xs[1] + 4, topo + 4.5, 8.5, fds ? negrito : normal);
      // Horário padrão só nos dias úteis (não preenche fins de semana nem feriados)
      if (dados.horarioPadrao && !fds && !feriado) {
        const hp = dados.horarioPadrao;
        [hp.entrada, hp.saidaAlmoco, hp.voltaAlmoco, hp.saida, hp.total].forEach((v, i) => {
          if (v) texto(v, xs[2 + i] + 4, topo + 4.5, 8.5);
        });
      }
      const obs = feriado ? `Feriado: ${feriado}` : (diaSemana === 0 ? 'Domingo' : diaSemana === 6 ? 'Sábado' : '');
      if (obs) texto(obs, xs[8] + 4, topo + 4.5, 7.5, normal, cinza);
    }
    reta(MARGEM, topo + ALT_LIN, FIM, topo + ALT_LIN, linha, 0.4);
  }
  const fimTab = base + 31 * ALT_LIN;
  for (const x of [...xs, FIM]) reta(x, TOPO_TAB, x, fimTab, linha, 0.4);
  reta(MARGEM, TOPO_TAB, FIM, TOPO_TAB, preto, 0.8);

  // Totais
  const topoTot = fimTab + 6;
  texto('TOTAIS DO MÊS', xs[0] + 4, topoTot + 4, 8, negrito);
  reta(xs[6], topoTot + 16, xs[6] + 48, topoTot + 16, preto, 0.6);
  reta(xs[7], topoTot + 16, xs[7] + 50, topoTot + 16, preto, 0.6);

  // Declaração e assinaturas
  const topoAss = topoTot + 40;
  texto('Declaro que as marcações acima correspondem à jornada efetivamente cumprida no período.', MARGEM, topoAss, 8, normal, cinza);
  const topoLinha = topoAss + 40;
  const largAss = (LARGURA - 30) / 2;
  reta(MARGEM, topoLinha, MARGEM + largAss, topoLinha, preto, 0.7);
  reta(MARGEM + largAss + 30, topoLinha, FIM, topoLinha, preto, 0.7);
  texto('Assinatura do funcionário', MARGEM, topoLinha + 4, 8, normal, cinza);
  texto('Assinatura do gestor', MARGEM + largAss + 30, topoLinha + 4, 8, normal, cinza);
  reta(MARGEM, topoLinha + 40, MARGEM + largAss, topoLinha + 40, preto, 0.7);
  texto('Data:', MARGEM, topoLinha + 44, 8, normal, cinza);

  return pdf.save();
}
