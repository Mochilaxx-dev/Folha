// Preencha com os dados do seu projeto em Supabase > Project Settings > API
// A chave "anon public" é pública por design: a segurança vem das regras RLS do schema.sql.
// NUNCA coloque aqui a chave "service_role".
const FOLHA_CONFIG = {
  SUPABASE_URL: 'https://vomhgdjopktgnkeoaxyb.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_nDB9agyZx9P36Osqjk-p-Q_QYOfcscC',
  // Contato do RH mostrado no app. Preencha: whatsapp só com DDI+DDD+número (ex.: 5521999999999).
  // Deixe whatsapp vazio para o botão não aparecer.
  CONTATO_RH: { whatsapp: '', telefone: '', horario: 'Dúvidas sobre contrato, férias ou documentos.' },
};
