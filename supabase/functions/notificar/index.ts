// Envia notificação para o celular dos funcionários (Expo Push).
// Chamada pelo portal da empresa, logado. Só envia para funcionários da própria empresa.
// Deploy: supabase functions deploy notificar   (não precisa de chave extra)
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const { funcionario_ids = [], titulo, corpo } = await req.json().catch(() => ({}));
  if (!titulo || !Array.isArray(funcionario_ids) || funcionario_ids.length === 0) {
    return new Response(JSON.stringify({ error: 'Informe titulo e funcionario_ids' }), { status: 400, headers: CORS });
  }

  // Quem chama precisa estar logado como empresa
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const cliente = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: { user } } = await cliente.auth.getUser(token);
  if (!user) return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401, headers: CORS });

  // Confere que os funcionários são da empresa de quem chamou (o RLS do cliente já filtra)
  const { data: meus } = await cliente.from('funcionarios').select('id').in('id', funcionario_ids);
  const ids = (meus ?? []).map((f) => f.id);
  if (ids.length === 0) return new Response(JSON.stringify({ enviados: 0 }), { headers: CORS });

  const admin = createClient(url, service);
  const { data: tokens } = await admin.from('push_tokens').select('token').in('funcionario_id', ids);
  const mensagens = (tokens ?? []).map((t) => ({
    to: t.token,
    title: titulo,
    body: corpo ?? '',
    sound: 'default',
    channelId: 'lembretes',
  }));

  if (mensagens.length) {
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(mensagens),
    });
    if (!r.ok) return new Response(JSON.stringify({ error: 'Falha ao enviar', status: r.status }), { status: 502, headers: CORS });
  }

  return new Response(JSON.stringify({ enviados: mensagens.length }), { headers: CORS });
});
