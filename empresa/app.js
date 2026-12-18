// App da EMPRESA: cadastra funcionários, envia contracheques e acompanha assinaturas
let empresa = null;
let funcionarios = [];

async function init() {
  registrarSW();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return telaLogin();

  $('#sair').classList.remove('hidden');
  $('#sair').onclick = () => sb.auth.signOut().then(() => location.reload());

  const { data, error } = await sb.from('empresas').select('*').maybeSingle();
  if (error) return toast(error.message);
  if (!data) {
    // Conta sem empresa: só cadastra empresa se a conta foi criada como "empresa" neste app
    if (session.user.user_metadata?.perfil === 'empresa') return telaCadastrarEmpresa();
    return contaNaoEhEmpresa();
  }

  empresa = data;
  $('#titulo').textContent = empresa.nome;
  telaPainel();
}

function telaLogin() {
  $('#app').innerHTML = `
    <section class="card login">
      <img class="logo" src="../shared/logo.jpg" alt="DRG Contábil">
      <h2>Área da empresa</h2>
      <p class="sub">Entre para gerenciar seus funcionários e contracheques</p>
      <form id="f">
        <input name="email" type="email" placeholder="E-mail" required>
        <input name="senha" type="password" placeholder="Senha (mínimo 6 caracteres)" minlength="6" required>
        <button>Entrar</button>
      </form>
      <button id="criar" class="ghost">Criar conta</button>
    </section>`;

  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const { email, senha } = Object.fromEntries(new FormData(e.target));
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) return toast(error.message);
    location.reload();
  };

  $('#criar').onclick = async () => {
    const f = $('#f');
    if (!f.reportValidity()) return;
    const { email, senha } = Object.fromEntries(new FormData(f));
    const { error } = await sb.auth.signUp({
      email, password: senha,
      options: { data: { perfil: 'empresa' } },
    });
    if (error) return toast(error.message);
    toast('Conta criada. Confirme o e-mail e depois entre.');
  };
}

function contaNaoEhEmpresa() {
  $('#app').innerHTML = `
    <section class="card">
      <h2>Conta sem empresa</h2>
      <p>Esta conta não tem uma empresa cadastrada. Se você é funcionário, use o app <b>Minha Folha</b>.</p>
    </section>`;
}

function telaCadastrarEmpresa() {
  $('#app').innerHTML = `
    <section class="card">
      <h2>Dados da empresa</h2>
      <form id="f">
        <input name="nome" placeholder="Razão social" required>
        <input name="cnpj" placeholder="CNPJ" inputmode="numeric" required>
        <button>Salvar</button>
      </form>
    </section>`;

  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.from('empresas').insert({
      nome: v.nome.trim(),
      cnpj: v.cnpj.replace(/\D/g, ''),
      owner_id: user.id,
    });
    if (error) return toast(error.message);
    location.reload();
  };
}

async function telaPainel() {
  $('#app').innerHTML = `
    <div class="painel">
      <nav class="menu-lateral">
        <button class="menu-item ativa" data-aba="funcionarios" title="Funcionários"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg></span>Funcionários</button>
        <button class="menu-item" data-aba="enviar" title="Enviar"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg></span>Enviar</button>
        <button class="menu-item" data-aba="contracheques" title="Contracheques"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></span>Contracheques</button>
        <button class="menu-item" data-aba="assinaturas" title="Assinaturas"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg></span>Assinaturas</button>
        <button class="menu-item" data-aba="ponto" title="Ponto"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>Ponto</button>
        <button class="menu-item" data-aba="pedidos" title="Pedidos"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg></span>Pedidos</button>
        <button class="menu-item" data-aba="documentos" title="Documentos"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg></span>Documentos</button>
        <button class="menu-item" data-aba="ficha" title="Ficha"><span class="ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>Ficha</button>
      </nav>

      <div class="conteudo">
        <div id="aba-funcionarios">
          <section class="card">
            <h2>Cadastrar funcionário</h2>
            <form id="novo-func">
              <input name="nome" placeholder="Nome completo" required>
              <input name="cpf" placeholder="CPF" inputmode="numeric" required>
              <input name="email" type="email" placeholder="E-mail de contato" required>
              <label class="rotulo">Data de nascimento</label>
              <input name="data_nascimento" type="date" required>
              <label class="rotulo">Data de admissão</label>
              <input name="data_admissao" type="date">
              <input name="matricula" placeholder="Matrícula">
              <input name="funcao" placeholder="Função / cargo">
              <button>Adicionar funcionário</button>
            </form>
          </section>

          <section class="card">
            <h2>Importar planilha</h2>
            <p><small>Colunas: <b>nome</b>, <b>cpf</b>, <b>email</b>, <b>data de nascimento</b> (dd/mm/aaaa, obrigatória), <b>data de admissao</b>, <b>matricula</b>, <b>funcao</b>. Formatos: .xlsx ou .csv.</small></p>
            <button class="ghost" id="baixar-modelo">Baixar modelo</button>
            <input type="file" id="arquivo-import" accept=".xlsx,.xls,.csv">
            <div id="previa"></div>
          </section>

          <section class="card">
            <h2>Funcionários cadastrados</h2>
            <ul id="lista-func" class="lista"></ul>
          </section>
        </div>

        <div id="aba-enviar" class="hidden">
          <section class="card">
            <h2>Enviar contracheque</h2>
            <form id="upload">
              <select name="funcionario" id="sel-func" required></select>
              <input name="competencia" type="month" required>
              <input name="arquivo" type="file" accept="application/pdf" required>
              <button>Enviar contracheque</button>
            </form>
          </section>
        </div>

        <div id="aba-contracheques" class="hidden">
          <section class="card">
            <h2>Contracheques enviados</h2>
            <div id="lista-cc"></div>
          </section>
        </div>

        <div id="aba-ficha" class="hidden">
          <section class="card">
            <h2>Ficha do funcionário</h2>
            <select id="ficha-func"></select>
          </section>
          <div id="ficha-detalhe"></div>
        </div>

        <div id="aba-ponto" class="hidden">
          <section class="card">
            <h2>Folha de ponto</h2>
            <p><small>Gera o PDF do mês com os dias, feriados e fins de semana já marcados. Imprima ou envie para assinatura.</small></p>
            <form id="form-ponto">
              <select name="funcionario" id="ponto-func"></select>
              <input name="nome" placeholder="Nome do funcionário" readonly>
              <input name="cpf" placeholder="CPF" readonly>
              <input name="matricula" placeholder="Matrícula" readonly>
              <input name="cargo" placeholder="Cargo / função (pode digitar)">
              <input name="jornada" placeholder="Jornada" value="Seg. a sex., 08:00 às 16:00, almoço 12:00 às 13:00">
              <label class="check"><input type="checkbox" name="padrao" checked> Preencher horário padrão nos dias úteis (08:00, 12:00, 13:00, 16:00)</label>
              <input name="mes" type="month" required>
              <textarea name="feriados" rows="3" placeholder="Feriados da cidade, um por linha (ex.: 15/08 - Aniversário da cidade)" style="font:inherit;padding:10px 14px;border:1px solid #d0d5e0;border-radius:10px"></textarea>
              <button>Gerar folha de ponto (PDF)</button>
            </form>
          </section>
        </div>

        <div id="aba-assinaturas" class="hidden">
          <section class="card">
            <h2>Contracheques assinados</h2>
            <p><small>Baixe o contracheque com a assinatura, ou anule uma assinatura errada (exige um motivo).</small></p>
            <div id="lista-assinadas"></div>
          </section>
        </div>

        <div id="aba-pedidos" class="hidden">
          <section class="card">
            <h2>Pedidos dos funcionários</h2>
            <p><small>Férias, atestados e correções de dados enviados pelo app. Aprove ou recuse; o funcionário recebe a notificação.</small></p>
            <div id="lista-pedidos"></div>
          </section>
          <section class="card">
            <h2>Registrar férias</h2>
            <p><small>Férias já combinadas com o funcionário. Ficam aprovadas na hora.</small></p>
            <form id="form-ferias-rh">
              <select name="funcionario" id="ferias-func" required></select>
              <input name="inicio" type="date" required>
              <input name="dias" type="number" min="1" max="30" value="30" required>
              <button>Registrar férias</button>
            </form>
          </section>
        </div>

        <div id="aba-documentos" class="hidden">
          <section class="card">
            <h2>Enviar documento</h2>
            <p><small>Aviso de férias, recibo de férias (o funcionário assina no app), informe de rendimentos, 13º salário ou carta de admissão.</small></p>
            <form id="form-documento">
              <select name="funcionario" id="doc-func" required></select>
              <select name="tipo" required>
                <option value="aviso_ferias">Aviso de férias</option>
                <option value="recibo_ferias">Recibo de férias</option>
                <option value="informe_rendimentos">Informe de rendimentos</option>
                <option value="decimo_terceiro">13º salário</option>
                <option value="carta_admissao">Carta de admissão</option>
                <option value="outro">Outro</option>
              </select>
              <input name="titulo" placeholder="Título (ex.: Aviso de férias 2027)" required>
              <input name="competencia" placeholder="Competência (ex.: 2026, opcional)">
              <input name="arquivo" type="file" accept="application/pdf" required>
              <button>Enviar documento</button>
            </form>
          </section>
          <section class="card">
            <h2>Comunicado para todos</h2>
            <p><small>Aparece na aba Início do app de todos os funcionários da empresa.</small></p>
            <form id="form-comunicado">
              <input name="titulo" placeholder="Título" required>
              <textarea name="texto" rows="3" required placeholder="Texto do comunicado" style="font:inherit;padding:10px 14px;border:1px solid #d0d5e0;border-radius:10px"></textarea>
              <button>Publicar comunicado</button>
            </form>
          </section>
        </div>
      </div>
    </div>`;

  document.querySelectorAll('[data-aba]').forEach((b) => {
    b.onclick = () => mostrarAba(b.dataset.aba);
  });
  $('#novo-func').onsubmit = adicionarFuncionario;
  $('#baixar-modelo').onclick = baixarModelo;
  $('#arquivo-import').onchange = lerPlanilha;
  $('#upload').onsubmit = enviarContracheque;
  $('#form-ponto').onsubmit = gerarPontoPdf;
  $('#ponto-func').onchange = preencherPonto;
  $('#ficha-func').onchange = renderFicha;
  $('#form-ferias-rh').onsubmit = registrarFeriasRh;
  $('#form-documento').onsubmit = enviarDocumentoRh;
  $('#form-comunicado').onsubmit = publicarComunicado;
  preencherPonto();
  await carregarFuncionarios();
  await carregarContracheques();
}

function mostrarAba(nome) {
  document.querySelectorAll('.menu-item').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
  document.querySelectorAll('[id^="aba-"]').forEach((el) => el.classList.toggle('hidden', el.id !== `aba-${nome}`));
  if (nome === 'pedidos' || nome === 'documentos') {
    preencherSeletoresRh();
    if (nome === 'pedidos') carregarPedidos();
  }
}

async function carregarFuncionarios() {
  const { data, error } = await sb.from('funcionarios').select('*')
    .eq('empresa_id', empresa.id).order('nome');
  if (error) return toast(error.message);
  funcionarios = data;

  $('#lista-func').innerHTML = data.map((f) => `
    <li><b>${h(f.nome)}</b>
      <small>CPF ${h(f.cpf)} · Matrícula ${h(f.matricula || '—')} · ${h(f.funcao || '—')}</small>
      <small>${f.auth_user_id ? '<span class="selo ok">Acesso ativo</span>' : '<span class="selo espera">Ainda não entrou</span>'}</small>
    </li>`).join('') || '<li>Nenhum funcionário cadastrado.</li>';

  $('#sel-func').innerHTML = data.map((f) =>
    `<option value="${f.id}">${h(f.nome)}</option>`).join('');
  $('#ponto-func').innerHTML = '<option value="">Todos os funcionários</option>' + data.map((f) =>
    `<option value="${f.id}">${h(f.nome)}</option>`).join('');
  $('#ficha-func').innerHTML = data.map((f) =>
    `<option value="${f.id}">${h(f.nome)}</option>`).join('');
  renderFicha();
  preencherPonto();
}

// Preenche nome, CPF, matrícula e cargo a partir do cadastro
function preencherPonto() {
  const f = funcionarios.find((x) => x.id === $('#ponto-func').value);
  const form = $('#form-ponto');
  form.nome.value = f ? f.nome : '';
  form.cpf.value = f ? f.cpf : '';
  form.matricula.value = f ? (f.matricula || '') : '';
  form.cargo.value = f ? (f.funcao || '') : '';
}

async function adicionarFuncionario(e) {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  const cpf = v.cpf.replace(/\D/g, '');
  if (cpf.length !== 11) return toast('O CPF deve ter 11 números');
  const { error } = await sb.from('funcionarios').insert({
    empresa_id: empresa.id,
    nome: v.nome.trim(),
    cpf,
    email: v.email.trim().toLowerCase(),
    data_nascimento: v.data_nascimento,
    data_admissao: v.data_admissao || null,
    matricula: v.matricula?.trim() || null,
    funcao: v.funcao?.trim() || null,
  });
  if (error) {
    return toast(error.code === '23505' ? 'Já existe um funcionário com este CPF nesta empresa' : error.message);
  }
  e.target.reset();
  toast('Funcionário cadastrado');
  carregarFuncionarios();
}

async function enviarContracheque(e) {
  e.preventDefault();
  const form = e.target;
  const funcionarioId = form.funcionario.value;
  const competencia = form.competencia.value;
  const file = form.arquivo.files[0];

  if (!file) return toast('Escolha um PDF');
  if (file.size > 5 * 1024 * 1024) return toast('Arquivo acima de 5 MB');

  const buffer = await file.arrayBuffer();
  const hash = await sha256(buffer);
  const id = crypto.randomUUID();
  const path = `${empresa.id}/${funcionarioId}/${id}.pdf`;

  const { error: upErr } = await sb.storage.from('contracheques')
    .upload(path, buffer, { contentType: 'application/pdf' });
  if (upErr) return toast(upErr.message);

  const { error } = await sb.from('contracheques').insert({
    id,
    empresa_id: empresa.id,
    funcionario_id: funcionarioId,
    competencia,
    arquivo_path: path,
    sha256: hash,
  });
  if (error) {
    await sb.storage.from('contracheques').remove([path]);
    return toast(error.message);
  }

  form.reset();
  toast('Contracheque enviado');
  carregarContracheques();
}

let contrachequesCache = [];

async function carregarContracheques() {
  const { data, error } = await sb.from('contracheques')
    .select('id, competencia, arquivo_path, sha256, funcionario_id, funcionario:funcionarios(nome), assinaturas(assinado_em, nome_digitado, imagem_assinatura)')
    .eq('empresa_id', empresa.id)
    .order('competencia', { ascending: false });
  if (error) return toast(error.message);
  contrachequesCache = data;
  renderFicha();

  // Com assinatura única por contracheque, o Supabase devolve objeto ou lista, então aceito os dois
  const assinaturaDe = (c) => (Array.isArray(c.assinaturas) ? c.assinaturas[0] : c.assinaturas);

  // Aba Contracheques: todos os arquivos enviados
  $('#lista-cc').innerHTML = data.map((c, i) => {
    const a = assinaturaDe(c);
    const status = a
      ? `<span class="selo ok">Assinado</span> ${h(a.nome_digitado)} · ${dt(a.assinado_em)}`
      : '<span class="selo espera">Aguardando assinatura</span>';
    return `
      <div class="item">
        <b>${h(c.funcionario?.nome)} — ${h(c.competencia)}</b>
        <small>${status}</small>
        <div class="botoes-assinatura">
          <button class="ghost" data-ver="${i}">Ver PDF</button>
          <button class="ghost" data-pdf="${i}">Baixar PDF</button>
        </div>
      </div>`;
  }).join('') || '<p>Nenhum contracheque enviado ainda.</p>';

  // Aba Assinaturas: só os assinados, com download e anulação
  const assinados = data.map((c, i) => ({ c, i })).filter(({ c }) => assinaturaDe(c));
  $('#lista-assinadas').innerHTML = assinados.map(({ c, i }) => {
    const a = assinaturaDe(c);
    return `
      <div class="item">
        <b>${h(c.funcionario?.nome)} — ${h(c.competencia)}</b>
        <small><span class="selo ok">Assinado</span> ${dt(a.assinado_em)}</small>
        ${a.imagem_assinatura ? `<img class="assinatura-img" src="${a.imagem_assinatura}" alt="Assinatura">` : '<small>Sem desenho salvo</small>'}
        <div class="botoes-assinatura">
          <button data-assinado="${i}">Baixar assinado</button>
          <button class="ghost" data-anular="${c.id}">Anular</button>
        </div>
      </div>`;
  }).join('') || '<p>Nenhuma assinatura ainda.</p>';

  document.querySelectorAll('[data-ver]').forEach((b) => {
    b.onclick = async () => {
      const c = data[+b.dataset.ver];
      const { data: s, error: er } = await sb.storage.from('contracheques')
        .createSignedUrl(c.arquivo_path, 300);
      if (er) return toast(er.message);
      window.open(s.signedUrl, '_blank');
    };
  });
  document.querySelectorAll('[data-pdf]').forEach((b) => {
    b.onclick = () => baixarPdf(data[+b.dataset.pdf]);
  });
  document.querySelectorAll('[data-assinado]').forEach((b) => {
    b.onclick = () => baixarAssinado(data[+b.dataset.assinado]);
  });
  document.querySelectorAll('[data-anular]').forEach((b) => {
    b.onclick = () => anularAssinatura(b.dataset.anular);
  });
}

// ---------- IMPORTAR PLANILHA ----------
let importacao = [];

const normalizaCabecalho = (t) => String(t ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

// Aceita variações de nome de coluna (ex.: "Matrícula", "Função", "Cargo")
// Também aceita os nomes das colunas do sistema de folha (ex.: "Nome do Funcionário", "Funcionário" = código)
const MAPA_COLUNAS = {
  nome: 'nome', nomedofuncionario: 'nome',
  cpf: 'cpf',
  matricula: 'matricula', funcionario: 'matricula',
  funcao: 'funcao', cargo: 'funcao', departamento: 'funcao',
  email: 'email', 'e-mail': 'email',
  datadenascimento: 'nascimento', datanascimento: 'nascimento', nascimento: 'nascimento', dtnascimento: 'nascimento',
  dataadmissao: 'admissao', admissao: 'admissao', dtadmissao: 'admissao',
};

// Excel costuma apagar zeros à esquerda do CPF (ex.: 01234567890 vira 1234567890)
function corrigirCpf(v) {
  const c = String(v ?? '').replace(/\D/g, '');
  return c.length < 11 ? c.padStart(11, '0') : c;
}

// Confere os dígitos verificadores do CPF
function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(c[i]) * (t + 1 - i);
    const digito = ((soma * 10) % 11) % 10;
    if (digito !== Number(c[t])) return false;
  }
  return true;
}

async function lerPlanilha(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    if (!linhas.length) return toast('A planilha está vazia');

    const { data: existentes, error } = await sb.from('funcionarios').select('cpf').eq('empresa_id', empresa.id);
    if (error) return toast(error.message);
    const jaCadastrados = new Set(existentes.map((f) => f.cpf));
    const vistos = new Set();

    importacao = linhas.map((linha, i) => {
      const campos = {};
      for (const [coluna, valor] of Object.entries(linha)) {
        const chave = MAPA_COLUNAS[normalizaCabecalho(coluna)];
        if (chave) campos[chave] = String(valor ?? '').trim();
      }
      const cpf = corrigirCpf(campos.cpf);
      const nascimento = dpLerData(campos.nascimento);
      const admissao = dpLerData(campos.admissao);
      let status = 'ok';
      if (/^total/i.test(campos.nome ?? '')) status = 'ignorar';   // linha de totais do sistema de folha
      else if (!campos.nome) status = 'Sem nome';
      else if (!cpfValido(cpf)) status = 'CPF inválido';
      else if (!/^\S+@\S+\.\S+$/.test(campos.email ?? '')) status = 'E-mail inválido';
      else if (!nascimento) status = 'Data de nascimento inválida (use dd/mm/aaaa)';
      else if (jaCadastrados.has(cpf)) status = 'Já cadastrado';
      else if (vistos.has(cpf)) status = 'CPF repetido na planilha';
      vistos.add(cpf);
      return { linha: i + 2, nome: campos.nome, cpf, email: (campos.email || '').toLowerCase(), matricula: campos.matricula || null, funcao: campos.funcao || null, nascimento, admissao, status };
    }).filter((r) => r.status !== 'ignorar');
    mostrarPrevia();
  } catch (err) {
    toast('Não consegui ler a planilha: ' + err.message);
  }
}

function mostrarPrevia() {
  const validos = importacao.filter((r) => r.status === 'ok');
  $('#previa').innerHTML = `
    <p><b>${validos.length}</b> de ${importacao.length} linha(s) serão cadastradas.</p>
    <div style="max-height:300px;overflow:auto">
      ${importacao.map((r) => `
        <div class="item">
          <small>Linha ${r.linha}</small>
          <b>${h(r.nome || '(sem nome)')}</b>
          <small>CPF ${h(r.cpf)} · ${r.status === 'ok' ? '<span class="selo ok">Pronto</span>' : '<span class="selo alerta">' + h(r.status) + '</span>'}</small>
        </div>`).join('')}
    </div>
    <button id="confirmar-import" ${validos.length ? '' : 'disabled'}>Cadastrar ${validos.length} funcionário(s)</button>`;
  $('#confirmar-import').onclick = confirmarImportacao;
}

async function confirmarImportacao() {
  $('#confirmar-import').disabled = true;
  const registros = importacao
    .filter((r) => r.status === 'ok')
    .map((r) => ({ empresa_id: empresa.id, nome: r.nome, cpf: r.cpf, email: r.email, matricula: r.matricula, funcao: r.funcao, data_nascimento: r.nascimento, data_admissao: r.admissao }));

  let erro = null;
  for (let i = 0; i < registros.length && !erro; i += 100) {
    const { error } = await sb.from('funcionarios').insert(registros.slice(i, i + 100));
    if (error) erro = error;
  }

  if (erro) toast('Erro ao importar: ' + erro.message + ' (quem já entrou aparece na lista)');
  else toast(`${registros.length} funcionário(s) cadastrado(s)`);

  importacao = [];
  $('#previa').innerHTML = '';
  $('#arquivo-import').value = '';
  carregarFuncionarios();
}

function baixarModelo() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['nome', 'cpf', 'email', 'data de nascimento', 'data de admissao', 'matricula', 'funcao'],
    ['Maria da Silva', '12345678909', 'maria@exemplo.com', '15/03/1990', '15/03/2024', '001', 'Auxiliar administrativo'],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Funcionarios');
  XLSX.writeFile(wb, 'modelo-funcionarios.xlsx');
}

// ---------- DOWNLOAD PARA O PC ----------

const nomeSeguro = (t) => String(t ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_');

function salvarNoPc(blob, nomeArquivo) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: nomeArquivo });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Baixa o contracheque original (PDF), exatamente como foi enviado
async function baixarPdf(c) {
  const { data: s, error } = await sb.storage.from('contracheques').createSignedUrl(c.arquivo_path, 120);
  if (error) return toast(error.message);
  const blob = await (await fetch(s.signedUrl)).blob();
  salvarNoPc(blob, `contracheque_${nomeSeguro(c.funcionario?.nome)}_${c.competencia}.pdf`);
}

// ---------- CONTRACHEQUE ASSINADO (no campo "ASSINATURA DO FUNCIONÁRIO") ----------

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
}

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// Procura o rótulo "ASSINATURA DO FUNCIONÁRIO" (da última página para a primeira) e o campo DATA ao lado
async function acharCampoAssinatura(bytes) {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
  for (let n = doc.numPages; n >= 1; n--) {
    const pagina = await doc.getPage(n);
    const { items } = await pagina.getTextContent();
    const textos = items.map((it) => ({ texto: semAcento(it.str).trim(), x: it.transform[4], y: it.transform[5] }));
    const rotulo = textos.filter((t) => t.texto.includes('ASSINATURA DO FUNCION')).pop();
    if (rotulo) {
      const data = textos
        .filter((t) => t.texto === 'DATA' && t.x < rotulo.x && Math.abs(t.y - rotulo.y) < 40)
        .sort((p, q) => Math.abs(p.y - rotulo.y) - Math.abs(q.y - rotulo.y))[0];
      return { pagina: n - 1, assinatura: rotulo, data };
    }
  }
  return null;
}

// Regrava a assinatura como PNG limpo, para o PDF aceitar qualquer formato salvo
function imagemComoPng(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);

      // Se a imagem tem fundo opaco (foto do papel), separa a tinta do papel e deixa o fundo transparente
      const dados = ctx.getImageData(0, 0, c.width, c.height);
      const p = dados.data;
      const total = p.length / 4;
      let transparentes = 0;
      for (let j = 0; j < total; j++) if (p[j * 4 + 3] < 128) transparentes++;
      if (transparentes < total * 0.05) {
        const lum = new Float32Array(total);
        for (let j = 0; j < total; j++) {
          lum[j] = 0.299 * p[j * 4] + 0.587 * p[j * 4 + 1] + 0.114 * p[j * 4 + 2];
        }
        const papel = Float32Array.from(lum).sort()[Math.floor(total * 0.9)];
        const limite = papel - 45;
        for (let j = 0; j < total; j++) {
          const alpha = Math.max(0, Math.min(255, ((limite + 25 - lum[j]) * 255) / 50));
          p[j * 4] = 29; p[j * 4 + 1] = 29; p[j * 4 + 2] = 35; p[j * 4 + 3] = alpha;
        }
        ctx.putImageData(dados, 0, 0);
      }
      c.toBlob((blob) => {
        if (!blob) return reject(new Error('não consegui converter a assinatura'));
        blob.arrayBuffer().then(resolve, reject);
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('a assinatura salva está em formato inválido'));
    img.src = dataUrl;
  });
}

async function baixarAssinado(c) {
  const a = (Array.isArray(c.assinaturas) ? c.assinaturas[0] : c.assinaturas);
  if (!a) return toast('Este contracheque ainda não foi assinado');
  try {
    const { data: s, error } = await sb.storage.from('contracheques').createSignedUrl(c.arquivo_path, 120);
    if (error) throw error;
    const bytes = await (await fetch(s.signedUrl)).arrayBuffer();

    // Se a leitura do texto do PDF falhar, segue com a posição do canto
    const campo = await acharCampoAssinatura(bytes).catch((e) => {
      console.warn('Leitura do campo de assinatura falhou:', e);
      return null;
    });
    const pdf = await PDFLib.PDFDocument.load(bytes.slice(0));
    const fonte = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    // Se a assinatura não tiver imagem válida (ex.: assinatura gravada sem desenho), segue só com o texto
    let imagem = null;
    if (a.imagem_assinatura) {
      try {
        imagem = await pdf.embedPng(await imagemComoPng(a.imagem_assinatura));
      } catch (e) {
        console.warn('Assinatura sem imagem válida:', e);
      }
    }
    const proporcao = imagem ? imagem.width / imagem.height : 3;
    const altura = Math.min(26, 130 / proporcao);
    const largura = altura * proporcao;
    const dataAssinatura = new Date(a.assinado_em).toLocaleDateString('pt-BR');

    if (campo) {
      // Assinatura logo acima da linha, e data no campo DATA
      const pagina = pdf.getPage(campo.pagina);
      // Sem desenho gravado, o campo de assinatura fica em branco (nunca um nome digitado no lugar)
      if (imagem) {
        pagina.drawImage(imagem, { x: campo.assinatura.x + 5, y: campo.assinatura.y + 6, width: largura, height: altura });
      }
      if (campo.data) {
        pagina.drawText(dataAssinatura, { x: campo.data.x - 6, y: campo.data.y + 10, size: 9, font: fonte });
      }
    } else {
      // Não achou o rótulo: coloca no canto inferior direito da última página e avisa
      const pagina = pdf.getPage(pdf.getPageCount() - 1);
      const { width } = pagina.getSize();
      if (imagem) pagina.drawImage(imagem, { x: width - 50 - largura, y: 70, width: largura, height: altura });
      pagina.drawText(`Assinado eletronicamente por ${a.nome_digitado} em ${dataAssinatura}`, { x: 40, y: 56, size: 8, font: fonte });
      toast('Não encontrei o campo "ASSINATURA DO FUNCIONÁRIO" neste PDF. Coloquei a assinatura no canto inferior.');
    }
    if (!imagem) toast('Esta assinatura não tem desenho salvo. O campo de assinatura ficou em branco.');

    const out = await pdf.save();
    salvarNoPc(new Blob([out], { type: 'application/pdf' }),
      `contracheque_assinado_${nomeSeguro(c.funcionario?.nome)}_${c.competencia}.pdf`);
  } catch (err) {
    console.error('Erro ao gerar PDF assinado:', err);
    toast('Não consegui gerar o PDF assinado: ' + (err?.message || err?.name || 'veja o console (F12)'));
  }
}

// ---------- ANULAR ASSINATURA ----------

async function anularAssinatura(contrachequeId) {
  const motivo = window.prompt('Motivo da anulação (obrigatório). Ex.: assinatura feita por engano ou com desenho errado:');
  if (motivo === null) return;
  if (motivo.trim().length < 5) return toast('Informe um motivo com pelo menos 5 letras');
  if (!window.confirm('Anular esta assinatura? O funcionário poderá assinar o contracheque de novo.')) return;

  const { error } = await sb.rpc('anular_assinatura', { p_contracheque: contrachequeId, p_motivo: motivo.trim() });
  if (error) return toast(error.message);
  toast('Assinatura anulada. O funcionário pode assinar de novo.');
  carregarContracheques();
}

init();

// ---------- FOLHA DE PONTO ----------

async function gerarPontoPdf(e) {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const [ano, mes] = f.mes.split('-').map(Number);
  const feriadosExtras = pontoLerFeriadosExtras(f.feriados);
  // Sem funcionário escolhido: gera uma folha para cada um dos cadastrados
  const alvos = f.funcionario
    ? funcionarios.filter((x) => x.id === f.funcionario)
    : funcionarios;
  if (!alvos.length) return toast('Nenhum funcionário cadastrado.');
  try {
    for (const x of alvos) {
      const bytes = await gerarFolhaPonto({
        empresa: 'DRG Contábil', nome: x.nome, cpf: x.cpf, matricula: x.matricula,
        cargo: x.funcao, jornada: f.jornada, ano, mes, feriadosExtras,
        horarioPadrao: f.padrao ? {
          entrada: '08:00', saidaAlmoco: '12:00', voltaAlmoco: '13:00', saida: '16:00', total: '07:00',
        } : null,
      });
      salvarNoPc(new Blob([bytes], { type: 'application/pdf' }),
        `ponto_${nomeSeguro(x.nome)}_${f.mes}.pdf`);
      if (alvos.length > 1) await new Promise((r) => setTimeout(r, 400));
    }
    toast(alvos.length > 1
      ? `${alvos.length} folhas de ponto geradas.`
      : 'Folha de ponto gerada.');
  } catch (err) {
    toast('Não foi possível gerar a folha: ' + err.message);
  }
}

// ---------- FICHA DO FUNCIONÁRIO (somente leitura) ----------

function renderFicha() {
  const sel = $('#ficha-func');
  if (!sel || !sel.value) { $('#ficha-detalhe').innerHTML = ''; return; }
  const f = funcionarios.find((x) => x.id === sel.value);
  if (!f) return;
  const assinaturaDe = (c) => (Array.isArray(c.assinaturas) ? c.assinaturas[0] : c.assinaturas);
  // Na ficha só aparecem os contracheques já assinados
  const ccs = contrachequesCache.filter((c) => c.funcionario_id === f.id && assinaturaDe(c));
  const linhasCc = ccs.length ? ccs.map((c) => {
    const a = assinaturaDe(c);
    return `<li><b>${h(c.competencia)}</b>
      <small><span class="selo ok">Assinado</span> por ${h(a.nome_digitado)} · ${dt(a.assinado_em)}</small>
      <div class="botoes-assinatura">
        <button data-ficha-assinado="${c.id}">Baixar assinado</button>
      </div></li>`;
  }).join('') : '<li>Nenhum contracheque assinado ainda.</li>';

  $('#ficha-detalhe').innerHTML = `
    <section class="card">
      <h2>${h(f.nome)}</h2>
      <div class="ficha-grade">
        <div><small>CPF</small><b>${h(f.cpf || '—')}</b></div>
        <div><small>Matrícula</small><b>${h(f.matricula || '—')}</b></div>
        <div><small>Função / cargo</small><b>${h(f.funcao || 'Não cadastrada')}</b></div>
        <div><small>Acesso ao app</small><b>${f.auth_user_id ? '<span class="selo ok">Ativo</span>' : '<span class="selo espera">Ainda não entrou</span>'}</b></div>
      </div>
    </section>
    <section class="card">
      <h2>Contracheques assinados (${ccs.length})</h2>
      <ul class="lista">${linhasCc}</ul>
    </section>
    <section class="card">
      <h2>Férias</h2>
      <p><small>Nenhum documento de férias cadastrado para este funcionário.</small></p>
    </section>`;

  $('#ficha-detalhe').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const pegar = (attr) => contrachequesCache.find((x) => x.id === b.dataset[attr]);
    if (b.dataset.fichaPdf) return baixarPdf(pegar('fichaPdf'));
    if (b.dataset.fichaAssinado) return baixarAssinado(pegar('fichaAssinado'));
  };
}

// Abre o PDF original em uma nova aba
async function abrirPdf(c) {
  if (!c) return;
  const { data: s, error } = await sb.storage.from('contracheques').createSignedUrl(c.arquivo_path, 120);
  if (error) return toast(error.message);
  window.open(s.signedUrl, '_blank');
}

// ---------- NOVIDADES DO APP: pedidos, documentos, comunicados e notificações ----------

// Preenche os seletores de funcionário das abas novas
function preencherSeletoresRh() {
  const opcoes = funcionarios.map((f) => `<option value="${f.id}">${h(f.nome)}</option>`).join('');
  $('#ferias-func').innerHTML = opcoes;
  $('#doc-func').innerHTML = opcoes;
}

// Envia notificação para o celular dos funcionários (função notificar no Supabase)
async function notificarFuncionarios(ids, titulo, corpo) {
  if (!ids.length) return;
  const { data: { session } } = await sb.auth.getSession();
  try {
    await fetch(`${FOLHA_CONFIG.SUPABASE_URL}/functions/v1/notificar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: FOLHA_CONFIG.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ funcionario_ids: ids, titulo, corpo }),
    });
  } catch {
    // A notificação é um extra: se falhar, o pedido já foi decidido mesmo assim
  }
}

const TIPO_PEDIDO_RH = { ferias: 'Férias', atestado: 'Atestado', alteracao: 'Correção de dados' };

async function carregarPedidos() {
  const { data, error } = await sb.from('pedidos')
    .select('*, funcionario:funcionarios(id, nome)')
    .eq('empresa_id', empresa.id)
    .order('criado_em', { ascending: false });
  if (error) return toast(error.message);
  const lista = data.map((p) => {
    const nome = p.funcionario?.nome ?? 'Funcionário';
    let detalhe = '';
    if (p.tipo === 'ferias') detalhe = `De ${dpBr(p.dados.inicio)} por ${p.dados.dias} dias`;
    if (p.tipo === 'atestado') detalhe = h(p.dados.descricao);
    if (p.tipo === 'alteracao') detalhe = `${p.dados.campo === 'telefone' ? 'Telefone' : 'Endereço'}: ${h(p.dados.valor)}`;
    const selo = { pendente: '<span class="selo espera">Pendente</span>', aprovado: '<span class="selo ok">Aprovado</span>', recusado: '<span class="selo alerta">Recusado</span>' }[p.status];
    return `
      <div class="item">
        <b>${h(nome)} · ${TIPO_PEDIDO_RH[p.tipo]}</b>
        <small>${detalhe} · ${dt(p.criado_em)} ${selo}</small>
        ${p.motivo_decisao ? `<small>Motivo: ${h(p.motivo_decisao)}</small>` : ''}
        ${p.arquivo_path ? `<button class="ghost" data-atestado="${p.id}">Ver atestado</button>` : ''}
        ${p.status === 'pendente' ? `
          <div class="botoes-assinatura">
            <button data-decidir="${p.id}" data-aprovar="1">Aprovar</button>
            <button class="ghost" data-decidir="${p.id}" data-aprovar="0">Recusar</button>
          </div>` : ''}
      </div>`;
  }).join('');
  $('#lista-pedidos').innerHTML = lista || '<p><small>Nenhum pedido ainda.</small></p>';

  document.querySelectorAll('[data-decidir]').forEach((b) => {
    b.onclick = () => decidirPedido(data.find((p) => p.id === b.dataset.decidir), b.dataset.aprovar === '1');
  });
  document.querySelectorAll('[data-atestado]').forEach((b) => {
    b.onclick = () => abrirAtestado(data.find((p) => p.id === b.dataset.atestado));
  });
}

async function abrirAtestado(p) {
  const { data: s, error } = await sb.storage.from('atestados').createSignedUrl(p.arquivo_path, 300);
  if (error) return toast(error.message);
  window.open(s.signedUrl, '_blank');
}

async function decidirPedido(p, aprovar) {
  let motivo = null;
  if (!aprovar) {
    motivo = window.prompt('Motivo da recusa (o funcionário vai ver):');
    if (motivo === null) return;
  }
  const { error } = await sb.rpc('decidir_pedido', { p_id: p.id, p_aprovar: aprovar, p_motivo: motivo });
  if (error) return toast(error.message);
  const titulo = aprovar ? `${TIPO_PEDIDO_RH[p.tipo]} aprovado` : `${TIPO_PEDIDO_RH[p.tipo]} recusado`;
  notificarFuncionarios([p.funcionario.id], titulo, aprovar ? 'Confira no app Meu DP.' : (motivo || 'Fale com o RH.'));
  toast(aprovar ? 'Pedido aprovado' : 'Pedido recusado');
  carregarPedidos();
}

async function registrarFeriasRh(e) {
  e.preventDefault();
  const { funcionario, inicio, dias } = Object.fromEntries(new FormData(e.target));
  // Cria o pedido e aprova na hora: a regra de período aquisitivo fica no banco (decidir_pedido)
  const { data, error } = await sb.from('pedidos').insert({
    empresa_id: empresa.id, funcionario_id: funcionario, tipo: 'ferias',
    dados: { inicio, dias: +dias }, status: 'pendente',
  }).select().single();
  if (error) return toast(error.message);
  const { error: errDec } = await sb.rpc('decidir_pedido', { p_id: data.id, p_aprovar: true, p_motivo: null });
  if (errDec) return toast(errDec.message);
  notificarFuncionarios([funcionario], 'Férias marcadas', `De ${dpBr(inicio)} por ${dias} dias.`);
  e.target.reset();
  toast('Férias registradas');
  carregarPedidos();
}

async function enviarDocumentoRh(e) {
  e.preventDefault();
  const form = new FormData(e.target);
  const arquivo = form.get('arquivo');
  if (!arquivo || !arquivo.size) return toast('Escolha o PDF');
  if (arquivo.size > 20 * 1024 * 1024) return toast('O arquivo deve ter até 20 MB');
  const funcionario = form.get('funcionario');
  const tipo = form.get('tipo');
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  btn.textContent = 'Enviando...';
  const buffer = await arquivo.arrayBuffer();
  const hash = await sha256(buffer);
  const caminho = `${empresa.id}/${funcionario}/${Date.now()}-${arquivo.name.replace(/[^\w.-]/g, '_')}`;
  const { error: errUp } = await sb.storage.from('documentos-rh').upload(caminho, arquivo, { contentType: 'application/pdf' });
  if (errUp) { btn.disabled = false; btn.textContent = 'Enviar documento'; return toast(errUp.message); }
  const { error } = await sb.from('documentos_rh').insert({
    empresa_id: empresa.id, funcionario_id: funcionario, tipo,
    titulo: form.get('titulo').trim(), competencia: form.get('competencia')?.trim() || null,
    arquivo_path: caminho, sha256: hash,
  });
  btn.disabled = false;
  btn.textContent = 'Enviar documento';
  if (error) return toast(error.message);
  const pede = tipo === 'aviso_ferias' || tipo === 'recibo_ferias';
  notificarFuncionarios([funcionario], pede ? 'Documento para assinar' : 'Novo documento', form.get('titulo').trim());
  e.target.reset();
  toast('Documento enviado');
}

async function publicarComunicado(e) {
  e.preventDefault();
  const { titulo, texto } = Object.fromEntries(new FormData(e.target));
  const { error } = await sb.from('avisos').insert({ empresa_id: empresa.id, titulo: titulo.trim(), texto: texto.trim() });
  if (error) return toast(error.message);
  notificarFuncionarios(funcionarios.map((f) => f.id), 'Novo comunicado', titulo.trim());
  e.target.reset();
  toast('Comunicado publicado');
}
