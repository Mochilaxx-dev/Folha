-- =====================================================
-- MIGRAÇÃO 3: guarda a assinatura desenhada na tela
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

alter table assinaturas add column if not exists imagem_assinatura text;
