# Folha — notas para continuar o projeto

Leia este arquivo antes de mexer em qualquer coisa.

## O que é
Dois apps (PWA, instaláveis no celular) para a DRG Contábil:
- **Empresa** (`/empresa/`): cadastra funcionários (manual ou planilha), envia contracheques em PDF, acompanha e anula assinaturas, baixa o contracheque assinado.
- **Funcionário** (`/funcionario/`): entra com CPF (senha inicial = CPF, troca obrigatória no primeiro acesso), vê a folha, assina com desenho na tela e pode apagar a assinatura salva ou cancelar uma assinatura própria.

## Onde está tudo
- **Código:** este repositório (GitHub Pages publica a branch `main`).
- **Endereços:**
  - Empresa: https://mochilaxx-dev.github.io/Folha/empresa/
  - Funcionário: https://mochilaxx-dev.github.io/Folha/funcionario/
  - Antigo (Netlify, pausado por limite de créditos, sem atualizações): https://drgpessoal.netlify.app
- **Banco:** Supabase, projeto `Folha` (região us-east-1). A URL e a chave *publishable* estão em `shared/config.js` (são públicas por desenho; a segurança está nas regras RLS).
- **Arquivos SQL:** `supabase/schema.sql` (estrutura inicial) e as migrações `supabase/migracao-*.sql`, que devem ser rodadas **uma vez, na ordem**, no SQL Editor do Supabase.

## Migrações — status
Conferir no SQL Editor quais já foram rodadas (cada uma exige rodar só uma vez):
1. `migracao-login-cpf.sql` — login por CPF, colunas matrícula/função
2. `migracao-2-seguranca.sql` — funcionário só enxerga os próprios dados
3. `migracao-3-assinatura-desenhada.sql` — coluna `imagem_assinatura`
4. `migracao-4-assinatura-salva.sql` — assinatura salva + função `salvar_minha_assinatura`
5. `migracao-5-empresa-ve-assinaturas.sql` — regra para a empresa ler assinaturas
6. `migracao-6-anular-assinatura.sql` — tabela `assinaturas_anuladas` + função `anular_assinatura`
7. `migracao-7-funcionario-cancela.sql` — função `cancelar_minha_assinatura`

Se alguma função "não existe" no app (erro de schema cache), a migração correspondente não foi rodada.

## Pendências
- [ ] **Supabase > Authentication > URL Configuration:** trocar o *Site URL* para `https://mochilaxx-dev.github.io/Folha`.
- [ ] **Supabase > Authentication > Providers > Email:** manter **Confirm email desligado** (os logins de funcionário usam e-mail interno `CPF@folha.app`).
- [ ] **Assinatura da Carla (2026-11):** a assinatura gravada é de uma foto antiga, sem desenho. Decisão tomada: anular e ela assinar de novo pelo app, desenhando. Feito pela tela da empresa (aba Assinaturas → Anular).
- [ ] **Teste completo ponta a ponta:** cadastrar funcionário, importar planilha, enviar PDF, assinar no celular, baixar o contracheque assinado (o desenho deve cair em cima da linha "ASSINATURA DO FUNCIONÁRIO", ao lado do campo DATA).
- [ ] **Ícones PNG** para a instalação no Android (hoje o ícone é a logo JPG).

## Decisões já tomadas (não reverter sem conversar)
- Assinatura é **eletrônica simples** (desenho + nome + data/hora + hash SHA-256 do PDF + user agent). Não há gov.br; a integração exigiria uma plataforma de assinatura (Clicksign, D4Sign, ZapSign, Autentique).
- Foto do papel **foi removida**; só desenho na tela.
- Anular assinatura **não apaga**: move para `assinaturas_anuladas` com motivo (preserva prova).
- Senha inicial do funcionário é o CPF, com troca obrigatória no primeiro acesso (decisão da empresa; risco aceito).
- Empresa e funcionário têm **sessões separadas** (`storageKey` diferente em `shared/common.js`).
- **Sem Play Store nem App Store** (decisão de 2026-12-07, para não pagar taxa). O app continua como site instalável (PWA): no Android, Chrome → "Adicionar à tela inicial"/"Instalar app"; no iPhone, Safari → Compartilhar → "Adicionar à Tela de Início".

## Pontos de atenção técnicos
- Supabase devolve `assinaturas` como **objeto** (não lista) por causa da restrição única em `contracheque_id`. O código aceita os dois formatos.
- Contracheque assinado é gerado no navegador com **pdf-lib** e **pdf.js** (CDN). O campo de assinatura é localizado pelo texto "ASSINATURA DO FUNCIONÁRIO"; se o PDF for imagem, cai no canto inferior.
- Assinatura sem desenho (`imagem_assinatura` nulo) gera o PDF com o campo em branco, nunca com nome digitado.
- O repositório é **público**. Não commitar dados de funcionários, planilhas ou PDFs de contracheque.

## Como continuar em outra sessão
Abrir uma sessão de Claude Code na nuvem conectada a este repositório e pedir: "continue o projeto Folha, leia NOTAS-PARA-CONTINUAR.md".

## Estado em 2026-12-04 (sessão local)
Feito e no ar (branch main):
- **Empresa:** visual cinza e branco, logo DRG nas cores originais, barra lateral com ícones (PC: fina à esquerda com nome; celular: barra inferior), ícones de linha no lugar dos emojis, selos de status.
- **Folha de ponto:** gera PDF mensal (31 dias, feriados nacionais + Sexta-feira Santa + Corpus Christi + feriados informados pela empresa, fins de semana sombreados, horário padrão 08:00–12:00 e 13:00–16:00, total 07:00). Preenche nome/CPF/matrícula/função do cadastro; o campo função pode ser digitado. Opção "Todos os funcionários" gera uma folha por pessoa.
- **Ficha do funcionário:** escolhe um funcionário e vê dados do cadastro e só os contracheques já assinados, com "Baixar assinado".
- **Calendários:** gerados fora do repositório (Downloads do computador do Erick): calendário do Rio 2026 e 2027 com feriados nacionais, estaduais (São Jorge) e municipais (São Sebastião, aniversário da cidade). Conferir São Sebastião e Corpus Christi (muitas cidades tratam como ponto facultativo).

Pendente:
1. **Segunda forma de assinatura** além do desenho. Atenção: a regra atual é "nunca nome digitado no PDF" (ddc3f7b). Decidir antes de implementar.
2. **Férias** (aviso e recibo) no mesmo fluxo do contracheque: exige migração SQL no Supabase.
3. **Repaginar o painel** de novo, com aparência mais profissional.
4. **Conferir a barra lateral no celular** com Ctrl+F5 / reabrir o site.
5. **Ícones PNG** 192 e 512 para instalação no Android e para a loja.
6. **Função dos funcionários:** conferir no cadastro quem está sem função. O Supabase MCP não conectou nesta sessão; a consulta pode ser feita no SQL Editor (`select nome, cpf, matricula, funcao from funcionarios order by nome;`).
7. ~~App na loja~~ — descartado em 2026-12-07: fica só como site instalável (ver "Decisões já tomadas").

Prazo de entrega: 01/01/2027.

## App Android do funcionário: "Meu DP" (2026-12-18)
Pasta `app-android/` (Expo SDK 58, mesma base do app Anilha). É um app de verdade, instalado por arquivo APK, **sem Play Store**.
- Ele abre por dentro o site `https://mochilaxx-dev.github.io/Folha/funcionario/`. Tudo o que a empresa faz no painel (`/empresa/`) aparece no app na hora, e mudanças no site chegam sem reinstalar o app.
- Links para fora do site (ex.: "Abrir PDF em tela cheia") abrem no navegador do celular. O botão voltar do Android volta dentro do app.
- Nome no celular: **Meu DP** (decisão do Erick: nome sem marca de empresa, porque o app pode servir a outras empresas e vai ter todas as informações do DP, não só contracheque). Identificador: `br.com.meudp.app` (não mudar depois de distribuir, senão vira outro app). Ícone neutro roxo com "meu DP".
- Hoje o app abre o site da DRG. Para atender outras empresas será preciso separar os dados por empresa (decidir quando chegar a hora).
- Assinaturas feitas pelo app ficam com `MeuDP/1.0` no user agent (dá para saber que vieram do app).

Gerar o APK (no computador, dentro de `app-android/`):
1. `npm install`
2. `npx eas-cli@latest login` (conta Expo, a mesma do Anilha)
3. `npx eas-cli@latest build -p android --profile apk` — na primeira vez ele pergunta se cria o projeto e a chave de assinatura: responder sim.
4. No fim, o EAS mostra um link para baixar o APK. Enviar esse link aos funcionários (eles autorizam "instalar de fonte desconhecida").

A testar no celular: login, troca de senha, desenho da assinatura, visualização do PDF (no Android o PDF dentro da página pode não aparecer; usar "Abrir PDF em tela cheia").

## Atualização do Meu DP (branch `claude/meu-dp-atualizacao`, 2026-12-18)
**Decisão:** o funcionário usa **só o app** (APK). O site é só do gestor da empresa (`/empresa/`). Os links de e-mail (confirmação e "esqueci a senha") abrem a página `/funcionario/` no navegador só para orientar: "abra o app Meu DP".

**Ainda não está no `main`.** Testar antes de juntar.

O que mudou:
- **Login com e-mail real.** Entra pelo e-mail; "Primeiro acesso" pede e-mail, CPF e senha e manda link de confirmação; "Esqueci minha senha" manda link. Contas antigas (`CPF@folha.app`) continuam entrando pelo CPF.
- **Cadastro:** e-mail agora é obrigatório (manual e planilha, coluna `email`). Ele é o login do funcionário.
- **Pedidos do funcionário** (aba Férias e Meus dados): pedir férias, enviar atestado, corrigir telefone ou endereço. O gestor aprova ou recusa na aba **Pedidos** do portal. Aprovar férias grava no período aquisitivo certo (regra no banco, `decidir_pedido`).
- **Documentos de RH** (aba Documentos do portal): aviso de férias, recibo de férias, informe de rendimentos, 13º, carta de admissão. Aviso e recibo são assinados no app (desenho + nome + hash do arquivo).
- **Comunicados:** o gestor publica na aba Início de todos.
- **Notificações no celular:** o app Android pega o token e grava em `push_tokens`. O portal chama a função `notificar` ao aprovar pedido, enviar documento ou publicar comunicado.
- **Contato RH:** botão WhatsApp na aba Início. Preencher `CONTATO_RH` em `shared/config.js` (ex.: `5521999999999`). Sem número, o botão não aparece.

**Passos que faltam (você):**
1. **SQL Editor:** rodar `migracao-8-dp-completo.sql` (se ainda não rodou) e depois `migracao-9-atualizacao-app.sql`. Cria as tabelas, as regras de acesso e os buckets `documentos-rh` e `atestados`.
2. **Supabase > Authentication > Providers > Email:** ligar **Confirm email** (o login agora usa e-mail real). Obs.: o envio padrão do Supabase tem limite baixo (poucos e-mails por hora). Para uso real, configurar SMTP próprio (ex.: Resend, Brevo) em **Project Settings > Auth > SMTP**.
3. **Supabase > Authentication > URL Configuration:** Site URL `https://mochilaxx-dev.github.io/Folha/` e, em Redirect URLs, `https://mochilaxx-dev.github.io/Folha/funcionario/`.
4. **Deploy da função de notificação:** `supabase functions deploy notificar` (Supabase CLI logado no projeto). Alternativa: criar a função `notificar` pelo painel (Edge Functions) colando o código de `supabase/functions/notificar/index.ts`.
5. **Gerar o APK:** em `app-android/`, `npm install`, depois `npx eas-cli@latest build -p android --profile apk`. O EAS preenche o `projectId` (necessário para o token de notificação). Depois de instalar no celular, aceitar a permissão de notificação.
6. **Testar** no celular: primeiro acesso com e-mail, confirmação, login, esqueci a senha, pedir férias, aprovar no portal, enviar atestado, assinar aviso de férias.
7. Se tudo estiver certo: juntar `claude/meu-dp-atualizacao` no `main`.
