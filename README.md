# Viu? Atualizou.

Painel mobile first para registrar aula, sala, localização e avisos do grupo, com placar de ATT, advertências, perfis, fotos e históricos.

## Stack

- React + TypeScript + Vite
- Tailwind CSS
- Lucide Icons
- React Router
- Persistência local versionada (`localStorage`)
- Vitest para as regras de domínio

## Executar localmente

Requer Node.js 22.12 ou superior.

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`.

Para validar e gerar a versão de produção:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

Com o servidor de desenvolvimento ativo e o Google Chrome instalado, a checagem visual automatizada cobre as larguras 390, 768 e 1440 px:

```bash
npm run visual:check
```

## Persistência

Na primeira execução, os quatro membros são cadastrados automaticamente. Atualizações, advertências e fotos ficam armazenadas no navegador e continuam disponíveis após recarregar ou fechar a página.

Os totais de ATT e advertências não são duplicados no membro: eles são calculados a partir dos registros. Excluir uma atualização ou advertência recalcula o placar automaticamente, sem permitir valores negativos.

As fotos são redimensionadas e comprimidas antes de serem armazenadas para reduzir o uso da cota do navegador.

> Esta primeira versão funciona sem servidor e mantém dados por navegador/dispositivo. Para uso compartilhado simultâneo entre celulares, a camada em `src/hooks/useAppStore.tsx` pode ser substituída por um repositório Supabase mantendo os mesmos contratos de `src/types`.

## Estrutura

```text
src/
  components/
    features/   componentes do domínio
    forms/      formulários de atualização e advertência
    layout/     shell e navegação responsiva
    ui/         componentes visuais reutilizáveis
  data/         seed, normalização e persistência
  hooks/        estado global e utilitários React
  pages/        rotas da aplicação
  types/        contratos TypeScript
  utils/        datas, ranking, filtros, imagem e clipboard
  __tests__/    testes das regras críticas
```

## Publicação

O build estático é gerado em `dist/`. O projeto inclui regras de fallback de SPA para Netlify (`public/_redirects`) e Vercel (`vercel.json`). Em outras hospedagens, redirecione rotas desconhecidas para `index.html`.
