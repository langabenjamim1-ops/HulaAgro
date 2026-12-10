# Hula Agro — Landing Page + Login Premium

Este pacote contém a implementação da proposta premium escolhida, preparada como actualização incremental do projecto Next.js existente.

## Ficheiros

- `app/page.tsx` — landing page com navegação, hero, mascote, cartões de indicadores, faixa de funcionalidades, benefícios e footer.
- `app/entrar/page.tsx` — login dividido em duas colunas, imagem de exploração/mascote, formulário, recuperação de palavra-passe e acesso Google via Supabase OAuth.
- `public/images/marketing/` — logótipo, mascote e fotografia do aviário utilizados nas duas páginas.

## Instalação

Copie os ficheiros deste pacote para a raiz do projecto Hula Agro, substituindo os ficheiros com os mesmos caminhos. Não substitua `app/layout.tsx`, `lib/supabase/client.ts`, `app/inscrever` ou qualquer outro módulo.

Na raiz do projecto execute:

```powershell
npx tsc --noEmit
npm run build
```

## Nota sobre Google OAuth

O botão "Continuar com o Google" chama realmente `supabase.auth.signInWithOAuth({ provider: 'google' })`. Para funcionar, o fornecedor Google tem de estar activado e configurado no painel Supabase, incluindo os URLs de redireccionamento autorizados. Se ainda não estiver configurado, o acesso por email e palavra-passe continua disponível.

## Compatibilidade

A página de login mantém a autenticação existente por `signInWithPassword`, o redireccionamento para `/dashboard` e a recuperação através de `/redefinir-senha`. A página de inscrição e as restantes rotas não são alteradas.
