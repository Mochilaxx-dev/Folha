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
    </section>
    <section class="card">
      <h2>Minha assinatura</h2>
      ${funcionario.assinatura_salva
        ? `<img class="assinatura-img" src="${funcionario.assinatura_salva}" alt="Minha assinatura">`
        : '<p><small>Você ainda não tem uma assinatura salva.</small></p>'}
      <div class="botoes-assinatura">
        <button class="ghost" id="btn-desenhar">Desenhar</button>
        <button class="ghost" id="btn-foto">Enviar foto do papel</button>
        ${funcionario.assinatura_salva ? '<button class="ghost" id="btn-apagar">Apagar assinatura salva</button>' : ''}
      </div>
      <input type="file" id="foto-assinatura" accept="image/*" class="hidden">
    </section>`;

  $('#btn-desenhar').onclick = telaDesenharAssinatura;
  $('#btn-foto').onclick = () => $('#foto-assinatura').click();
  $('#foto-assinatura').onchange = receberFoto;
  if (funcionario.assinatura_salva) $('#btn-apagar').onclick = apagarAssinaturaSalva;

  const { data, error } = await sb.from('contracheques')
    .select('id, competencia, arquivo_path, assinaturas(assinado_em, nome_digitado)')
    .order('competencia', { ascending: false });
  if (error) return toast(error.message);

  $('#lista').innerHTML = data.map((c, i) => {
    const a = (Array.isArray(c.assinaturas) ? c.assinaturas[0] : c.assinaturas);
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

// Foto do papel: mede o tom do papel da própria foto, separa a tinta do fundo
// e recorta só a área da assinatura (fundo vira transparente)
function processarFoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('arquivo de imagem inválido'));
    img.onload = () => {
      const escala = Math.min(1, 1000 / Math.max(img.width, img.height));
      const w = Math.round(img.width * escala);
      const h = Math.round(img.height * escala);
      const base = document.createElement('canvas');
      base.width = w;
      base.height = h;
      const ctx = base.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const dados = ctx.getImageData(0, 0, w, h);
      const p = dados.data;

      // Brilho de cada pixel e tom do papel (percentil 90, ou seja, a parte mais clara)
      const lum = new Float32Array(w * h);
      for (let i = 0, j = 0; i < p.length; i += 4, j++) {
        lum[j] = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      }
      const ordenado = Float32Array.from(lum).sort();
      const papel = ordenado[Math.floor(ordenado.length * 0.9)];
      const limite = papel - 45;

      // Pixels escuros viram tinta (opaca), claros viram transparentes; registra o contorno da tinta
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const j = y * w + x;
          const alpha = Math.max(0, Math.min(255, ((limite + 25 - lum[j]) * 255) / 50));
          p[j * 4] = 29; p[j * 4 + 1] = 29; p[j * 4 + 2] = 35; p[j * 4 + 3] = alpha;
          if (alpha > 60) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) return reject(new Error('não encontrei a assinatura na foto; tire outra com mais luz'));

      ctx.putImageData(dados, 0, 0);

      // Recorte na área da assinatura, com uma margem
      const margem = 12;
      const sx = Math.max(0, minX - margem);
      const sy = Math.max(0, minY - margem);
      const cw = Math.min(w, maxX + margem) - sx;
      const ch = Math.min(h, maxY + margem) - sy;
      const recorte = document.createElement('canvas');
      recorte.width = cw;
      recorte.height = ch;
      recorte.getContext('2d').drawImage(base, sx, sy, cw, ch, 0, 0, cw, ch);
      resolve(recorte.toDataURL('image/png'));
    };
    img.src = URL.createObjectURL(file);
  });
}

async function receberFoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    telaPreviaFoto(await processarFoto(file));
  } catch (err) {
    toast('Não consegui ler a foto: ' + err.message);
  }
}

function telaPreviaFoto(dataUrl) {
  $('#app').innerHTML = `
    <button id="voltar" class="ghost">← Voltar</button>
    <section class="card">
      <h2>Confira sua assinatura</h2>
      <p><small>O fundo foi removido. Se o traço ficou fraco, tire outra foto com mais luz e sobre o papel.</small></p>
      <img class="assinatura-img" src="${dataUrl}" alt="Prévia da assinatura" style="height:120px">
      <button id="salvar-foto">Salvar assinatura</button>
      <button class="ghost" id="cancelar-foto">Cancelar</button>
    </section>`;
  $('#voltar').onclick = telaFolha;
  $('#cancelar-foto').onclick = telaFolha;
  $('#salvar-foto').onclick = () => salvarAssinaturaSalva(dataUrl);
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
