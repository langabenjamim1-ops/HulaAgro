# Hula Agro — Landing page e Login

## Ficheiros incluídos

- `app/page.tsx` — nova landing page comercial.
- `app/entrar/page.tsx` — novo layout de login, mantendo `signInWithPassword` do Supabase.
- `app/redefinir-senha/page.tsx` — página para concluir a recuperação da palavra-passe solicitada no login.
- `public/images/marketing/hula-ai-mascot.png` — mascote avícola Hula Agro usada na landing page e no login.
- `public/images/marketing/poultry-farm.jpg` — fotografia da exploração avícola usada como fundo.
- `public/images/marketing/hula-agro-logo.png` — logótipo existente do projecto.

## Aplicação

Extrair o ZIP na raiz do projecto, permitindo substituir os ficheiros com os mesmos caminhos. Não substituir `package.json`, configurações, APIs, dashboard ou ficheiros Supabase.

## Autenticação

O login continua a utilizar o cliente Supabase existente em `lib/supabase/client.ts` e redirecciona para `/dashboard` após autenticação bem-sucedida. A recuperação envia o email com `resetPasswordForEmail` e usa `/redefinir-senha` para actualizar a palavra-passe.

A autenticação Google não foi adicionada porque não foi encontrada uma implementação/configuração Google OAuth no código analisado; não foi criado um botão que aparentasse funcionar sem integração.

## Verificação

Foi tentado `tsc --noEmit`, mas o ZIP não inclui `node_modules`; por isso o TypeScript não conseguiu resolver módulos como `next/server` e `react`. É necessário executar os testes no ambiente local após instalar as dependências:

```powershell
pnpm install
npx tsc --noEmit
pnpm build
```
