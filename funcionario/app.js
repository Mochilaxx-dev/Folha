// App do FUNCIONÁRIO: vê a folha do mês, abre o contracheque e assina
let funcionario = null;

// O login é pelo CPF. Por baixo, o Supabase usa um e-mail interno: "CPF@folha.app"
const limparCpf = (v) => String(v ?? '').replace(/\D/g, '');
const emailDoCpf = (cpf) => `${limparCpf(cpf)}@folha.app`;

async function init() {
  registrarSW();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return telaLogin();

  $('#sair').classList.remove('hidden');
  $('#sair').onclick = () => sb.auth.signOut().then(() => location.reload());

  // Primeiro acesso: obriga a trocar a senha inicial (o CPF) antes de qualquer coisa
  if (session.user.user_metadata?.trocar_senha) {
    return telaTrocarSenha(session.user.email.split('@')[0]);
  }

  const { error: errLink } = await sb.rpc('vincular_meu_acesso');
  if (errLink) return toast(errLink.message);

  const { data, error } = await sb.from('funcionarios')
    .select('*, empresa:empresas(nome)')
    .limit(1);
  if (error) return toast(error.message);
  if (!data.length) {
    if (session.user.user_metadata?.perfil === 'empresa') return contaDeEmpresa();
    return semVinculo();
  }

  funcionario = data[0];
  $('#titulo').textContent = funcionario.empresa?.nome ?? 'Minha folha';
  telaFolha();
}

function telaLogin() {
  $('#app').innerHTML = `
    <section class="card login">
      <img class="logo" src="../shared/logo.jpg" alt="DRG Contábil">
      <h2>Olá! Entre na sua folha</h2>
      <p class="sub">Use seu CPF para acessar seus contracheques</p>
      <form id="f">
        <input name="cpf" inputmode="numeric" placeholder="CPF (somente números)" required>
        <input name="senha" type="password" placeholder="Senha" required>
        <button>Entrar</button>
      </form>
      <button id="criar" class="ghost">Primeiro acesso</button>
      <p><small>No primeiro acesso, a senha inicial é o seu CPF. O app pede para você trocar a senha logo depois de entrar.</small></p>
    </section>`;

  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const { cpf, senha } = Object.fromEntries(new FormData(e.target));
    const { error } = await sb.auth.signInWithPassword({ email: emailDoCpf(cpf), password: senha });
    if (error) return toast('CPF ou senha incorretos');
    location.reload();
  };

  $('#criar').onclick = async () => {
    const cpf = limparCpf($('#f').cpf.value);
    if (cpf.length !== 11) return toast('Digite seu CPF com 11 números');
    const { error } = await sb.auth.signUp({
      email: emailDoCpf(cpf),
      password: cpf,
      options: { data: { perfil: 'funcionario', trocar_senha: true } },
    });
    if (error) return toast(error.message);
    location.reload();
  };
}

function telaTrocarSenha(cpf) {
  $('#app').innerHTML = `
    <section class="card">
      <h2>Crie a sua senha</h2>
      <p><small>Por segurança, troque a senha inicial antes de continuar.</small></p>
      <form id="f">
        <input name="nova" type="password" placeholder="Nova senha (mínimo 6 caracteres)" minlength="6" required>
        <input name="confirma" type="password" placeholder="Repita a nova senha" minlength="6" required>
        <button>Salvar senha</button>
      </form>
    </section>`;

  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const { nova, confirma } = Object.fromEntries(new FormData(e.target));
    if (nova !== confirma) return toast('As senhas não conferem');
    if (nova === cpf) return toast('A nova senha não pode ser o seu CPF');
    const { error } = await sb.auth.updateUser({ password: nova, data: { trocar_senha: false } });
    if (error) return toast(error.message);
    toast('Senha atualizada');
    location.reload();
  };
}

function contaDeEmpresa() {
  $('#app').innerHTML = `
    <section class="card">
      <h2>Esta é uma conta de empresa</h2>
      <p>Para gerenciar contracheques, use o app <b>Folha — Empresa</b>.</p>
    </section>`;
}

function semVinculo() {
  $('#app').innerHTML = `
    <section class="card">
      <h2>Acesso não encontrado</h2>
      <p>O seu CPF ainda não foi cadastrado por nenhuma empresa. Peça ao seu RH ou contador para cadastrar o seu CPF.</p>
    </section>`;
}

// ---------- PAINEL DO FUNCIONÁRIO (menu com as abas) ----------
// Tudo o que aparece aqui é cadastrado pela empresa no portal (/empresa/).

const svg = (corpo) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
const ABAS = [
  { id: 'inicio', nome: 'Início', ico: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>') },
  { id: 'contracheques', nome: 'Contracheques', ico: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>') },
  { id: 'ferias', nome: 'Férias', ico: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>') },
  { id: 'calendario', nome: 'Calendário', ico: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>') },
  { id: 'dados', nome: 'Meus dados', ico: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>') },
];

let abaAtual = 'inicio';
let dados = { contracheques: [], ferias: null, avisos: null, datas: null };
let anoCalendario = new Date().getFullYear();

// Busca tudo de uma vez. Se uma tabela ainda não existe no banco (migração não rodada),
// a aba correspondente mostra "ainda não disponível" em vez de dar erro.
async function carregarDados() {
  const [cc, fe, av, dc] = await Promise.all([
    sb.from('contracheques').select('id, competencia, arquivo_path, assinaturas(assinado_em, nome_digitado)')
      .order('competencia', { ascending: false }),
    sb.from('ferias').select('*').order('inicio'),
    sb.from('avisos').select('*').order('criado_em', { ascending: false }).limit(30),
    sb.from('datas_calendario').select('*').order('data'),
  ]);
  if (cc.error) toast(cc.error.message);
  dados = {
    contracheques: cc.data || [],
    ferias: fe.error ? null : fe.data,
    avisos: av.error ? null : av.data,
    datas: dc.error ? null : dc.data,
  };
}

async function telaPainel(aba = abaAtual) {
  abaAtual = aba;
  $('#app').innerHTML = `
    <div class="painel">
      <nav class="menu-lateral">
        ${ABAS.map((a) => `<button class="menu-item" data-aba="${a.id}" title="${a.nome}"><span class="ico">${a.ico}</span>${a.nome}</button>`).join('')}
      </nav>
      <div class="conteudo" id="conteudo"><p><small>Carregando...</small></p></div>
    </div>`;
  document.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => mostrarAba(b.dataset.aba); });
  marcarAba(aba);
  await carregarDados();
  mostrarAba(aba);
}

// Mantém o nome antigo: as telas de assinatura voltam para a aba de contracheques
const telaFolha = () => telaPainel('contracheques');

function marcarAba(aba) {
  document.querySelectorAll('.menu-item').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
}

function mostrarAba(aba) {
  abaAtual = aba;
  marcarAba(aba);
  ({ inicio: abaInicio, contracheques: abaContracheques, ferias: abaFerias, calendario: abaCalendario, dados: abaDados })[aba]();
  window.scrollTo(0, 0);
}

const assinaturaDe = (c) => (Array.isArray(c.assinaturas) ? c.assinaturas[0] : c.assinaturas);
const indisponivel = '<p><small>Esta parte ainda não está disponível. Fale com o RH.</small></p>';

// ---------- INÍCIO ----------
function resumoFerias() {
  if (dados.ferias === null || !funcionario.data_admissao) return { valor: '—', texto: 'Sem informação ainda' };
  const prox = dpProximasFerias(dados.ferias)[0];
  if (prox) return { valor: dpBr(prox.ini), texto: `Próximas férias (${prox.dias} dias)` };
  const periodos = dpPeriodosFerias(funcionario.data_admissao, dados.ferias);
  const vencendo = periodos.filter((p) => p.classe === 'alerta').pop();
  if (vencendo) return { valor: dpBr(vencendo.limite), texto: vencendo.status === 'Vencidas' ? 'Férias vencidas desde' : 'Prazo para tirar férias' };
  const disp = periodos.filter((p) => p.completo && p.saldo > 0).pop();
  if (disp) return { valor: `${disp.saldo} dias`, texto: `Disponíveis até ${dpBr(disp.limite)}` };
  const atual = periodos[0];
  return atual ? { valor: dpBr(dpSomaDias(atual.fim, 1)), texto: 'Próximo direito a férias' } : { valor: '—', texto: 'Sem informação ainda' };
}

function proximaData() {
  const hoje = dpHoje();
  const lista = [...datasDoAno(hoje.getFullYear()), ...datasDoAno(hoje.getFullYear() + 1)];
  return lista.find((f) => f.data >= hoje);
}

function abaInicio() {
  const pendentes = dados.contracheques.filter((c) => !assinaturaDe(c)).length;
  const fe = resumoFerias();
  const fer = proximaData();
  const primeiroNome = String(funcionario.nome || '').split(' ')[0];

  $('#conteudo').innerHTML = `
    <section class="card">
      <h2>Olá, ${h(primeiroNome)}!</h2>
      <p><small>Aqui você acompanha tudo do seu departamento pessoal.</small></p>
    </section>
    <div class="resumo">
      <button class="cartao" data-ir="contracheques">
        <small>Contracheques a assinar</small><b>${pendentes}</b>
        <small>${pendentes ? 'Toque para assinar' : 'Tudo em dia'}</small>
      </button>
      <button class="cartao" data-ir="ferias">
        <small>Férias</small><b>${h(fe.valor)}</b><small>${h(fe.texto)}</small>
      </button>
      <button class="cartao" data-ir="calendario">
        <small>Próximo feriado</small><b>${fer ? dpBr(fer.data).slice(0, 5) : '—'}</b>
        <small>${fer ? h(fer.nome) : ''}</small>
      </button>
    </div>
    <section class="card">
      <h2>Notícias de DP e contabilidade</h2>
      <div id="noticias"><p><small>Carregando notícias...</small></p></div>
    </section>
    <section class="card">
      <h2>Avisos da empresa</h2>
      ${dados.avisos === null ? indisponivel : (dados.avisos.map((a) => `
        <article class="aviso">
          <b>${h(a.titulo)}</b>
          <small>${dt(a.criado_em)}</small>
          <p>${h(a.texto)}</p>
        </article>`).join('') || '<p><small>Nenhum aviso no momento.</small></p>')}
    </section>`;
  document.querySelectorAll('[data-ir]').forEach((b) => { b.onclick = () => mostrarAba(b.dataset.ir); });
  carregarNoticias();
}

// Notícias geradas automaticamente pelo robô (shared/noticias.json, atualizado todo dia)
async function carregarNoticias() {
  const el = $('#noticias');
  try {
    const r = await fetch('../shared/noticias.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error();
    const { itens = [] } = await r.json();
    el.innerHTML = itens.slice(0, 15).map((n) => `
      <article class="aviso">
        <a href="${h(n.link)}" target="_blank" rel="noopener"><b>${h(n.titulo)}</b></a>
        <small>${h(n.fonte)} · ${dpBr(n.data.slice(0, 10))}${n.categoria ? ' · ' + h(n.categoria) : ''}</small>
      </article>`).join('') || '<p><small>Nenhuma notícia no momento.</small></p>';
  } catch {
    el.innerHTML = '<p><small>Não foi possível carregar as notícias agora.</small></p>';
  }
}

// ---------- CONTRACHEQUES ----------
function abaContracheques() {
  const lista = dados.contracheques;
  $('#conteudo').innerHTML = `
    <section class="card">
      <h2>Meus contracheques</h2>
      ${lista.map((c, i) => {
        const a = assinaturaDe(c);
        return `
          <div class="item">
            <b>Competência ${h(c.competencia)}</b>
            <small>${a ? '<span class="selo ok">Assinado</span> em ' + dt(a.assinado_em) : '<span class="selo espera">Pendente de assinatura</span>'}</small>
            <button class="${a ? 'ghost' : ''}" data-i="${i}">${a ? 'Ver contracheque' : 'Ver e assinar'}</button>
          </div>`;
      }).join('') || '<p>Nenhum contracheque disponível ainda.</p>'}
    </section>
    <section class="card">
      <h2>Minha assinatura</h2>
      ${funcionario.assinatura_salva
        ? `<img class="assinatura-img" src="${funcionario.assinatura_salva}" alt="Minha assinatura">`
        : '<p><small>Você ainda não tem uma assinatura salva.</small></p>'}
      <div class="botoes-assinatura">
        <button class="ghost" id="btn-desenhar">Desenhar</button>
        ${funcionario.assinatura_salva ? '<button class="ghost" id="btn-apagar">Apagar assinatura salva</button>' : ''}
      </div>
    </section>`;

  $('#btn-desenhar').onclick = telaDesenharAssinatura;
  if (funcionario.assinatura_salva) $('#btn-apagar').onclick = apagarAssinaturaSalva;
  document.querySelectorAll('[data-i]').forEach((b) => {
    b.onclick = () => abrirContracheque(lista[+b.dataset.i]);
  });
}

// ---------- FÉRIAS ----------
function abaFerias() {
  if (dados.ferias === null) {
    $('#conteudo').innerHTML = `<section class="card"><h2>Férias</h2>${indisponivel}</section>`;
    return;
  }
  if (!funcionario.data_admissao) {
    $('#conteudo').innerHTML = `<section class="card"><h2>Férias</h2>
      <p><small>A empresa ainda não informou a sua data de admissão. Sem ela não dá para calcular as férias. Fale com o RH.</small></p></section>`;
    return;
  }
  const proximas = dpProximasFerias(dados.ferias);
  const periodos = dpPeriodosFerias(funcionario.data_admissao, dados.ferias);

  $('#conteudo').innerHTML = `
    <section class="card">
      <h2>Férias marcadas</h2>
      ${proximas.map((f) => `
        <div class="item">
          <b>${dpBr(f.ini)} a ${dpBr(f.fim)}</b>
          <small>${f.dias} dias · volta ao trabalho em ${dpBr(dpSomaDias(f.fim, 1))}${f.observacao ? ' · ' + h(f.observacao) : ''}</small>
        </div>`).join('') || '<p><small>Nenhuma férias marcada no momento.</small></p>'}
    </section>
    <section class="card">
      <h2>Períodos aquisitivos</h2>
      <p><small>Admissão em ${dpBr(funcionario.data_admissao)}. A cada 12 meses de trabalho você ganha direito a 30 dias de férias, que a empresa deve conceder nos 12 meses seguintes.</small></p>
      ${periodos.map((p) => `
        <div class="item">
          <b>${dpBr(p.inicio)} a ${dpBr(p.fim)}</b>
          <small><span class="selo ${p.classe}">${p.status}</span></small>
          <small>${p.completo
            ? `Prazo para tirar: até <b>${dpBr(p.limite)}</b>`
            : `Você completa este período em ${dpBr(dpSomaDias(p.fim, 1))}`}</small>
          <small>Direito: 30 dias · marcados: ${p.dias} · saldo: ${p.saldo}</small>
        </div>`).join('')}
      <p><small>Faltas sem justificativa podem reduzir os dias de férias (art. 130 da CLT). Em caso de dúvida, fale com o RH.</small></p>
    </section>`;
}

// ---------- CALENDÁRIO ----------
// Feriados do Rio + datas cadastradas pela empresa + as férias do funcionário
function datasDoAno(ano) {
  const lista = dpFeriadosRio(ano).map((f) => ({ ...f, rotulo: DP_TIPO_FERIADO[f.tipo] }));
  for (const d of dados.datas || []) {
    const data = dpData(d.data);
    if (data.getFullYear() === ano) lista.push({ data, nome: d.nome, tipo: 'empresa', rotulo: 'Da empresa' });
  }
  return lista.sort((a, b) => a.data - b.data);
}

function abaCalendario() {
  const hoje = dpHoje();
  const ano = anoCalendario;
  const lista = datasDoAno(ano);
  const minhasFerias = dpProximasFerias(dados.ferias || [], new Date(ano, 0, 1))
    .filter((f) => f.ini.getFullYear() === ano || f.fim.getFullYear() === ano);
  const proxima = lista.find((f) => f.data >= hoje);

  const porMes = DP_MESES.map((nome, m) => ({ nome, itens: lista.filter((f) => f.data.getMonth() === m) }))
    .filter((m) => m.itens.length);

  $('#conteudo').innerHTML = `
    <section class="card">
      <div class="cabecalho-ano">
        <button class="ghost" id="ano-ant" aria-label="Ano anterior">‹</button>
        <h2>Calendário ${ano}</h2>
        <button class="ghost" id="ano-prox" aria-label="Próximo ano">›</button>
      </div>
      <p><small>Feriados da cidade do Rio de Janeiro e datas informadas pela empresa.</small></p>
      ${minhasFerias.length ? `<div class="item"><b>Suas férias</b>${minhasFerias.map((f) =>
        `<small><span class="selo ok">Férias</span> ${dpBr(f.ini)} a ${dpBr(f.fim)}</small>`).join('')}</div>` : ''}
      ${porMes.map((m) => `
        <h3 class="mes">${m.nome}</h3>
        ${m.itens.map((f) => `
          <div class="feriado ${f.data < hoje ? 'passado' : ''} ${f === proxima ? 'proximo' : ''}">
            <div class="dia"><b>${String(f.data.getDate()).padStart(2, '0')}</b><small>${DP_SEMANA[f.data.getDay()].slice(0, 3)}</small></div>
            <div><b>${h(f.nome)}</b><small><span class="selo ${f.tipo === 'facultativo' ? 'espera' : f.tipo === 'empresa' ? 'neutro' : 'ok'}">${h(f.rotulo)}</span>${f === proxima ? ' Próximo' : ''}</small></div>
          </div>`).join('')}`).join('')}
      <p><small>Ponto facultativo: a empresa decide se haverá expediente. Confirme sempre com o RH.</small></p>
    </section>`;
  $('#ano-ant').onclick = () => { anoCalendario--; abaCalendario(); };
  $('#ano-prox').onclick = () => { anoCalendario++; abaCalendario(); };
}

// ---------- MEUS DADOS ----------
function abaDados() {
  const f = funcionario;
  const campo = (rotulo, valor) => `<div><small>${rotulo}</small><b>${h(valor || '—')}</b></div>`;
  $('#conteudo').innerHTML = `
    <section class="card">
      <h2>${h(f.nome)}</h2>
      <div class="ficha-grade">
        ${campo('Empresa', f.empresa?.nome)}
        ${campo('CPF', f.cpf)}
        ${campo('Matrícula', f.matricula)}
        ${campo('Função / cargo', f.funcao)}
        ${campo('Departamento', f.departamento)}
        ${campo('Data de admissão', f.data_admissao && dpBr(f.data_admissao))}
        ${campo('Data de nascimento', f.data_nascimento && dpBr(f.data_nascimento))}
        ${campo('RG', f.rg)}
        ${campo('PIS', f.pis)}
        ${campo('CTPS', f.ctps)}
        ${campo('Telefone', f.telefone)}
        ${campo('E-mail', f.email && !String(f.email).endsWith('@folha.app') ? f.email : '')}
        ${campo('Endereço', f.endereco)}
      </div>
    </section>
    <section class="card">
      <p><small>Algum dado errado? Peça ao RH para corrigir. Seus dados são cadastrados pela empresa.</small></p>
    </section>`;
}

async function abrirContracheque(c) {
  const { data: s, error } = await sb.storage.from('contracheques')
    .createSignedUrl(c.arquivo_path, 600);
  if (error) return toast(error.message);

  const a = (Array.isArray(c.assinaturas) ? c.assinaturas[0] : c.assinaturas);
  $('#app').innerHTML = `
    <button id="voltar" class="ghost">← Voltar</button>
    <section class="card">
      <h2>Contracheque ${h(c.competencia)}</h2>
      <iframe class="pdf" src="${s.signedUrl}"></iframe>
      <p><a href="${s.signedUrl}" target="_blank">Abrir PDF em tela cheia</a></p>
      ${a
        ? `<p class="ok">✅ Assinado por ${h(a.nome_digitado)} em ${dt(a.assinado_em)}</p>
           <button class="ghost" id="cancelar-assinatura">Cancelar minha assinatura</button>`
        : `<form id="form-assinar">
             <label class="check"><input type="checkbox" required> Confirmo que recebi e conferi este contracheque.</label>
             <input name="nome" value="${h(funcionario.nome)}" placeholder="Seu nome completo" required>
             ${funcionario.assinatura_salva ? `
             <label class="check"><input type="checkbox" name="usar_salva" checked> Usar minha assinatura salva</label>
             <img class="assinatura-img" src="${funcionario.assinatura_salva}" alt="Minha assinatura">
             <p><small>Ou desenhe uma assinatura diferente abaixo:</small></p>` : `
             <p><small>Desenhe sua assinatura no quadro abaixo, com o dedo ou o mouse:</small></p>`}
             <canvas id="assinatura"></canvas>
             <button type="button" class="ghost" id="limpar">Limpar assinatura</button>
             <button>Assinar contracheque</button>
           </form>`}
    </section>`;

  $('#voltar').onclick = telaFolha;
  if (a) $('#cancelar-assinatura').onclick = () => cancelarMinhaAssinatura(c.id);
  if (!a) {
    setupAssinatura();
    $('#form-assinar').onsubmit = (e) => assinar(e, c);
  }
}

// Desenho da assinatura na tela (funciona com dedo e mouse)
let assinaturaDesenhada = false;
function setupAssinatura() {
  const canvas = $('#assinatura');
  const ctx = canvas.getContext('2d');
  const r = canvas.getBoundingClientRect();
  const escala = window.devicePixelRatio || 1;
  canvas.width = r.width * escala;
  canvas.height = r.height * escala;
  ctx.scale(escala, escala);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1d2330';
  assinaturaDesenhada = false;

  let desenhando = false;
  const ponto = (e) => {
    const b = canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  canvas.onpointerdown = (e) => {
    desenhando = true;
    assinaturaDesenhada = true;
    canvas.setPointerCapture(e.pointerId);
    const p = ponto(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  canvas.onpointermove = (e) => {
    if (!desenhando) return;
    const p = ponto(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { desenhando = false; };
  $('#limpar').onclick = () => {
    ctx.clearRect(0, 0, r.width, r.height);
    assinaturaDesenhada = false;
  };
}

async function assinar(e, c) {
  e.preventDefault();
  const nome = new FormData(e.target).get('nome').trim();
  const usarSalva = !!e.target.usar_salva?.checked && !!funcionario.assinatura_salva;
  if (!usarSalva && !assinaturaDesenhada) return toast('Desenhe sua assinatura ou use a assinatura salva');
  // Pega o botão de ASSINAR (não o "Limpar assinatura", que também é um botão)
  const btn = e.target.querySelector('button:not([type="button"])');
  btn.disabled = true;
  btn.textContent = 'Assinando...';

  try {
    // Baixa o PDF que o funcionário está vendo e calcula o hash.
    // O banco confere esse hash com o do arquivo enviado pela empresa.
    const { data: s, error: errUrl } = await sb.storage.from('contracheques')
      .createSignedUrl(c.arquivo_path, 120);
    if (errUrl) throw errUrl;
    const buffer = await (await fetch(s.signedUrl)).arrayBuffer();
    const hash = await sha256(buffer);

    const { error } = await sb.from('assinaturas').insert({
      contracheque_id: c.id,
      funcionario_id: funcionario.id,
      nome_digitado: nome,
      sha256_documento: hash,
      user_agent: navigator.userAgent.slice(0, 300),
      imagem_assinatura: usarSalva ? funcionario.assinatura_salva : $('#assinatura').toDataURL('image/png'),
    });
    if (error) throw error;

    toast('Contracheque assinado!');
    telaFolha();
  } catch (err) {
    // Assinatura já gravada (ex.: clique duplo): mostra a folha atualizada
    if (err.code === '23505') {
      toast('Este contracheque já foi assinado');
      return telaFolha();
    }
    toast(err.message);
    btn.disabled = false;
    btn.textContent = 'Assinar contracheque';
  }
}

// ---------- ASSINATURA SALVA ----------

// Tela para desenhar a assinatura que fica salva
function telaDesenharAssinatura() {
  $('#app').innerHTML = `
    <button id="voltar" class="ghost">← Voltar</button>
    <section class="card">
      <h2>Desenhe sua assinatura</h2>
      <p><small>Desenhe no quadro com o dedo ou o mouse. Ela fica salva para os próximos contracheques.</small></p>
      <canvas id="assinatura"></canvas>
      <button type="button" class="ghost" id="limpar">Limpar</button>
      <button id="salvar-assinatura">Salvar como minha assinatura</button>
    </section>`;
  $('#voltar').onclick = telaFolha;
  setupAssinatura();
  $('#salvar-assinatura').onclick = () => {
    if (!assinaturaDesenhada) return toast('Desenhe sua assinatura primeiro');
    salvarAssinaturaSalva($('#assinatura').toDataURL('image/png'));
  };
}

async function salvarAssinaturaSalva(dataUrl) {
  const { error } = await sb.rpc('salvar_minha_assinatura', { p_imagem: dataUrl });
  if (error) return toast(error.message);
  funcionario.assinatura_salva = dataUrl;
  toast('Assinatura salva');
  telaFolha();
}

// ---------- APAGAR A ASSINATURA SALVA ----------

// Apaga só a assinatura salva (desenho ou foto). Os contracheques já assinados continuam com o histórico.
async function apagarAssinaturaSalva() {
  if (!window.confirm('Apagar sua assinatura salva? Nos próximos contracheques você vai precisar desenhar ou enviar uma foto de novo.')) return;
  const { error } = await sb.rpc('salvar_minha_assinatura', { p_imagem: null });
  if (error) return toast(error.message);
  funcionario.assinatura_salva = null;
  toast('Assinatura salva apagada');
  telaFolha();
}

// ---------- CANCELAR A PRÓPRIA ASSINATURA ----------

async function cancelarMinhaAssinatura(contrachequeId) {
  const motivo = window.prompt('Por que você quer cancelar a assinatura? (ex.: assinei por engano, desenho errado)');
  if (motivo === null) return;
  if (motivo.trim().length < 5) return toast('Informe um motivo com pelo menos 5 letras');
  if (!window.confirm('Cancelar sua assinatura deste contracheque? Você poderá assinar de novo.')) return;

  const { error } = await sb.rpc('cancelar_minha_assinatura', { p_contracheque: contrachequeId, p_motivo: motivo.trim() });
  if (error) return toast(error.message);
  toast('Assinatura cancelada. Você pode assinar de novo.');
  telaFolha();
}

init();
