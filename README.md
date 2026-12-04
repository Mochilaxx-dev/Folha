# Folha — app da empresa e app do funcionário (PWA + Supabase)

Dois apps instaláveis no celular, sem Play Store/App Store:

- **`empresa/`** — o cliente cadastra funcionários, envia contracheques (PDF) por mês e acompanha quem assinou.
- **`funcionario/`** — o funcionário vê a folha do mês, abre o contracheque e assina pelo app. A assinatura aparece no app da empresa.

Assinatura: **eletrônica simples** (aceite com nome digitado, data/hora e hash SHA-256 do PDF visualizado, comparado com o enviado pela empresa).

## Estrutura

```
folha-app/
  supabase/schema.sql      tabelas, regras de acesso (RLS) e bucket de PDFs
  shared/config.js         URL e chave do seu projeto Supabase  <-- preencher
  shared/common.js         funções comuns
  shared/styles.css        visual
  shared/icon.svg          ícone do app
  empresa/                 app da empresa (index.html, app.js, manifest, sw.js)
  funcionario/             app do funcionário (index.html, app.js, manifest, sw.js)
```

## Passo a passo

### 1. Criar o projeto no Supabase
1. Crie uma conta em https://supabase.com e um novo projeto (plano gratuito serve para começar).
2. Em **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Em **Authentication > Providers**, deixe **Email** ativado e mantenha **Confirm email** ligado.
4. Em **Authentication > URL Configuration**, coloque em *Site URL* o endereço onde o app será hospedado (passo 3). Assim o link de confirmação do e-mail funciona.

### 2. Configurar o app
1. Em **Project Settings > API**, copie a **Project URL** e a chave **anon public**.
2. Cole-as em `shared/config.js`.
3. Nunca use a chave `service_role` no app.

### 3. Hospedar (HTTPS é obrigatório para instalar o PWA)
Opções gratuitas: **Netlify Drop** (arrastar a pasta `folha-app` no site), **Cloudflare Pages** ou **GitHub Pages**.
Você terá dois endereços, por exemplo:
- `https://seu-site.netlify.app/empresa/`
- `https://seu-site.netlify.app/funcionario/`

### 4. Instalar no celular
- **Android (Chrome):** abrir o link > menu ⋮ > **Instalar app** (ou "Adicionar à tela inicial").
- **iPhone (Safari):** abrir o link > botão Compartilhar > **Adicionar à Tela de Início**.

### 5. Primeiro uso
1. **Empresa:** crie a conta, confirme o e-mail, entre e cadastre os dados da empresa.
2. **Empresa:** cadastre cada funcionário com **o e-mail que ele vai usar**.
3. **Funcionário:** em "Primeiro acesso", crie a senha com esse mesmo e-mail e confirme o e-mail.
4. **Empresa:** envie o contracheque do mês (PDF, até 5 MB).
5. **Funcionário:** entra, vê a folha, confere e assina. O status muda para "Assinado" no app da empresa.

## Pontos de atenção

- **Ícones PNG:** para o Android mostrar a instalação com certeza, gere ícones PNG de 192×192 e 512×512 e troque o `icon.svg` no `manifest.webmanifest` de cada app.
- **Funcionário com mais de uma empresa:** o app mostra só o primeiro vínculo encontrado. Se isso acontecer, é preciso criar uma tela de escolha.
- **Assinatura simples:** é a mais usada para contracheque e registra quem assinou, quando, em qual aparelho e o hash do documento. Ela não tem a mesma força de uma assinatura gov.br ou ICP-Brasil. Se algum cliente exigir validade jurídica maior, vale integrar o gov.br depois. Confirme o nível que você precisa com seu advogado.
- **Contracheque assinado é imutável:** o banco impede apagar um contracheque que já foi assinado.
- **Não há "esqueci minha senha" nem notificação por push** nesta primeira versão. Podem ser adicionados depois.
- **LGPD:** contracheques são dados pessoais. Informe os funcionários no momento do cadastro e mantenha a política de privacidade da sua empresa atualizada.
- **Teste antes de usar com clientes reais:** crie duas contas de teste (empresa e funcionário) e percorra os passos 1 a 5.
