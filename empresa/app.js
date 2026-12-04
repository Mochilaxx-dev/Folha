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
    <section class="card">
      <h2>Entrar — empresa</h2>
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
    <section class="card">
      <h2>Funcionários</h2>
      <form id="novo-func">
        <input name="nome" placeholder="Nome completo" required>
        <input name="cpf" placeholder="CPF (login do funcionário)" inputmode="numeric" required>
        <input name="matricula" placeholder="Matrícula">
        <input name="funcao" placeholder="Função / cargo">
        <button>Adicionar funcionário</button>
      </form>
      <ul id="lista-func" class="lista"></ul>
    </section>

    <section class="card">
      <h2>Enviar contracheque</h2>
      <form id="upload">
        <select name="funcionario" id="sel-func" required></select>
        <input name="competencia" type="month" required>
        <input name="arquivo" type="file" accept="application/pdf" required>
        <button>Enviar contracheque</button>
      </form>
    </section>

    <section class="card">
      <h2>Contracheques e assinaturas</h2>
      <div id="lista-cc"></div>
    </section>`;

  $('#novo-func').onsubmit = adicionarFuncionario;
  $('#upload').onsubmit = enviarContracheque;
  await carregarFuncionarios();
  await carregarContracheques();
}

async function carregarFuncionarios() {
  const { data, error } = await sb.from('funcionarios').select('*')
    .eq('empresa_id', empresa.id).order('nome');
  if (error) return toast(error.message);
  funcionarios = data;

  $('#lista-func').innerHTML = data.map((f) => `
    <li><b>${h(f.nome)}</b>
      <small>CPF ${h(f.cpf)} · Matrícula ${h(f.matricula || '—')} · ${h(f.funcao || '—')}</small>
      <small>${f.auth_user_id ? '✅ acesso ativo' : '⏳ ainda não entrou no app'}</small>
    </li>`).join('') || '<li>Nenhum funcionário cadastrado.</li>';

  $('#sel-func').innerHTML = data.map((f) =>
    `<option value="${f.id}">${h(f.nome)}</option>`).join('');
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

async function carregarContracheques() {
  const { data, error } = await sb.from('contracheques')
    .select('id, competencia, arquivo_path, funcionario:funcionarios(nome), assinaturas(assinado_em, nome_digitado)')
    .eq('empresa_id', empresa.id)
    .order('competencia', { ascending: false });
  if (error) return toast(error.message);

  $('#lista-cc').innerHTML = data.map((c, i) => {
    const a = c.assinaturas?.[0];
    const status = a
      ? `✅ Assinado por ${h(a.nome_digitado)} em ${dt(a.assinado_em)}`
      : '⏳ Aguardando assinatura';
    return `
      <div class="item">
        <b>${h(c.funcionario?.nome)} — ${h(c.competencia)}</b>
        <small>${status}</small>
        <button class="ghost" data-ver="${i}">Ver PDF</button>
      </div>`;
  }).join('') || '<p>Nenhum contracheque enviado ainda.</p>';

  document.querySelectorAll('[data-ver]').forEach((b) => {
    b.onclick = async () => {
      const c = data[+b.dataset.ver];
      const { data: s, error: er } = await sb.storage.from('contracheques')
        .createSignedUrl(c.arquivo_path, 300);
      if (er) return toast(er.message);
      window.open(s.signedUrl, '_blank');
    };
  });
}

init();
