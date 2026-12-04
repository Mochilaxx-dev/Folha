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

async function telaFolha() {
  $('#app').innerHTML = `
    <section class="card">
      <h2>Olá, ${h(funcionario.nome)}</h2>
      <div id="lista"></div>
    </section>`;

  const { data, error } = await sb.from('contracheques')
    .select('id, competencia, arquivo_path, assinaturas(assinado_em, nome_digitado)')
    .order('competencia', { ascending: false });
  if (error) return toast(error.message);

  $('#lista').innerHTML = data.map((c, i) => {
    const a = c.assinaturas?.[0];
    return `
      <div class="item">
        <b>Competência ${h(c.competencia)}</b>
        <small>${a ? '✅ Assinado em ' + dt(a.assinado_em) : '⏳ Pendente de assinatura'}</small>
        <button class="${a ? 'ghost' : ''}" data-i="${i}">${a ? 'Ver contracheque' : 'Ver e assinar'}</button>
      </div>`;
  }).join('') || '<p>Nenhum contracheque disponível ainda.</p>';

  document.querySelectorAll('[data-i]').forEach((b) => {
    b.onclick = () => abrirContracheque(data[+b.dataset.i]);
  });
}

async function abrirContracheque(c) {
  const { data: s, error } = await sb.storage.from('contracheques')
    .createSignedUrl(c.arquivo_path, 600);
  if (error) return toast(error.message);

  const a = c.assinaturas?.[0];
  $('#app').innerHTML = `
    <button id="voltar" class="ghost">← Voltar</button>
    <section class="card">
      <h2>Contracheque ${h(c.competencia)}</h2>
      <iframe class="pdf" src="${s.signedUrl}"></iframe>
      <p><a href="${s.signedUrl}" target="_blank">Abrir PDF em tela cheia</a></p>
      ${a
        ? `<p class="ok">✅ Assinado por ${h(a.nome_digitado)} em ${dt(a.assinado_em)}</p>`
        : `<form id="form-assinar">
             <label class="check"><input type="checkbox" required> Confirmo que recebi e conferi este contracheque.</label>
             <input name="nome" value="${h(funcionario.nome)}" placeholder="Seu nome completo" required>
             <button>Assinar contracheque</button>
           </form>`}
    </section>`;

  $('#voltar').onclick = telaFolha;
  if (!a) $('#form-assinar').onsubmit = (e) => assinar(e, c);
}

async function assinar(e, c) {
  e.preventDefault();
  const nome = new FormData(e.target).get('nome').trim();
  const btn = e.target.querySelector('button');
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
    });
    if (error) throw error;

    toast('Contracheque assinado!');
    telaFolha();
  } catch (err) {
    toast(err.message);
    btn.disabled = false;
    btn.textContent = 'Assinar contracheque';
  }
}

init();
