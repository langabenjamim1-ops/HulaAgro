HULA AGRO — DASHBOARD V2
========================

Este pacote aplica a dashboard V2 sobre o projecto existente.

Ficheiros incluídos:
- components/dashboard/dashboard-client.tsx
- components/dashboard/ambience-live-panel.tsx
- components/sidebar/sidebar.tsx
- app/globals.css

INSTALAÇÃO SEGURA (PowerShell)
1. Extrair este ZIP para uma pasta temporária.
2. Abrir PowerShell na raiz do projecto Hula Agro.
3. Copiar os quatro ficheiros mantendo a estrutura de pastas.
   O script aplicar-dashboard.ps1 faz backup dos ficheiros existentes
   antes de os substituir.

   Exemplo:
   powershell -ExecutionPolicy Bypass -File .\aplicar-dashboard.ps1 `
     -ProjectRoot "C:\Users\langa\Documents\Hulaagro\Sistema"

4. Validar:
   npm run build
   npm run dev

NOTAS IMPORTANTES
- O painel ambiental consome a API existente /api/environment/wialon/live.
- Não são introduzidos valores fictícios de sensores.
- Os KPIs e gráficos dependem dos dados/API já existentes no projecto.
- Este pacote não inclui o projecto completo nem node_modules.
- A compilação deve ser executada no projecto original para validar imports,
  dependências e compatibilidade com a versão actual.
