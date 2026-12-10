# Hula Agro — Landing Page Premium V3

Esta actualizacao melhora a landing page comercial do Hula Agro, mantendo a identidade verde-floresta/dourado e os recursos visuais da proposta premium.

## Conteúdo do pacote

- `app/page.tsx` — nova landing page, responsiva, com hero, mascote, funcionalidades, pré-visualização ilustrativa do painel, etapas de utilização, assistente avícola, CTA e footer.
- `public/images/marketing/` — logótipo, mascote e fotografia já utilizados na proposta premium.

## Instalação

Copie os ficheiros para a raiz do projecto, mantendo os mesmos caminhos e substituindo apenas `app/page.tsx` e os recursos visuais correspondentes em `public/images/marketing/`.

Não substitua `app/entrar/page.tsx`, `app/layout.tsx`, ficheiros de autenticação, APIs ou módulos do sistema.

Depois, na raiz do projecto:

```powershell
npx tsc --noEmit
npm run build
```

## Notas

- Os botões de entrada apontam para `/entrar` e os de criação de conta para `/inscrever`.
- A pré-visualização do painel é explicitamente ilustrativa; não apresenta nem inventa dados reais da exploração.
- Não foram adicionadas dependências.
- O login e a autenticação não foram alterados.
