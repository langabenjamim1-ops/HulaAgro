# Hula Agro — Landing page e login da referência premium

Este pacote contém as alterações visuais para aproximar as páginas reais do Hula Agro da imagem de referência enviada.

## Ficheiros incluídos

- `app/page.tsx` — landing page completa, com navegação, hero, mascote, cartões ilustrativos, funcionalidades, benefícios e chamadas para acção.
- `app/entrar/page.tsx` — login em duas colunas, com painel visual avícola, formulário, mostrar/ocultar palavra-passe, recuperação e opção Google.
- `app/redefinir-senha/page.tsx` — página para definir a nova palavra-passe após o link enviado pelo Supabase.
- `public/images/marketing/hula-mascot-hero.webp` — mascote Hula Agro usada no hero.
- `public/images/marketing/hula-hen-login.webp` — fotografia da galinha usada no painel de login.
- `public/images/marketing/poultry-farm.jpg` — fotografia do aviário usada nos fundos.

## Instalação

1. Faça uma cópia de segurança dos ficheiros actuais `app/page.tsx` e `app/entrar/page.tsx`.
2. Extraia este ZIP na raiz do projecto, mantendo as pastas `app` e `public`.
3. Permita a substituição dos dois ficheiros existentes e a criação da rota `app/redefinir-senha/page.tsx`.
4. Confirme que as variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` estão configuradas.
5. Para o botão Google funcionar, active Google em Supabase Authentication → Providers e configure os URLs de redireccionamento autorizados para o domínio da aplicação.
6. No Supabase Authentication → URL Configuration, permita o URL `https://SEU-DOMINIO/redefinir-senha` (e o URL local correspondente) como redirect URL.

## Testes

Na raiz do projecto:

```bash
npx tsc --noEmit
npm run build
```

## Notas funcionais

- O login por email e palavra-passe continua a usar `getSupabaseClient().auth.signInWithPassword` e redirecciona para `/dashboard`.
- O login Google usa `signInWithOAuth` e também redirecciona para `/dashboard`.
- A recuperação envia o email através de `resetPasswordForEmail`; a nova página aplica a palavra-passe através de `updateUser`.
- Os números que aparecem nos cartões flutuantes do hero estão assinalados como exemplos ilustrativos, não são dados reais da exploração.
- A pré-visualização comercial não altera dashboard, módulos, APIs ou tabelas da base de dados.
