# Viu Atualizou

## Organização, participação e informação em um só lugar

O **Viu Atualizou** é um sistema de acompanhamento do grupo, criado para centralizar atualizações, histórico, participação dos membros e atividades recorrentes. A aplicação reúne as informações importantes em uma experiência simples, visual e adaptada ao uso cotidiano em dispositivos móveis.

O sistema combina consulta rápida, colaboração entre os integrantes e validações adicionais para operações que alteram dados, mantendo cada atividade associada ao membro responsável.

## Sobre o sistema

O Viu Atualizou transforma registros dispersos em um painel compartilhado de acompanhamento. A partir da área inicial, os membros podem consultar o estado atual do grupo, registrar novas atualizações, acompanhar o histórico e visualizar a participação coletiva.

Além das informações do dia a dia, a aplicação organiza membros, advertências e a dinâmica da **Coca da Vez** em espaços próprios. Assim, o grupo encontra em um único ambiente os registros que precisa consultar, atualizar e acompanhar.

## Funcionalidades

### Painel e atualizações

- Visão geral do estado atual do grupo e das atualizações recentes.
- Registro de atualizações com informações como tipo, aula, sala, local, descrição e data e hora.
- Fotografias associadas às atualizações, com visualização ampliada quando disponível.
- Atualização automática das informações compartilhadas entre os membros.

### Histórico e participação

- Histórico organizado das atividades e atualizações registradas.
- Ranking de participação dos membros a partir dos registros do grupo.
- Consulta individual do perfil e dos dados de participação de cada membro.
- Registro e acompanhamento de advertências, com identificação do membro e do motivo.

### Coca da Vez

- Organização da fila de participantes e identificação do responsável atual.
- Previsão dos próximos participantes e agenda de visitas.
- Histórico de pagamentos e registros relacionados à participação.
- Reorganização da ordem da fila com atualização compartilhada para o grupo.

### Contas e perfis

- Acesso individual por conta de usuário.
- Gerenciamento de nome, e-mail, senha e preferência de tema na área **Minha conta**.
- Fotografia de perfil e atualização da imagem exibida nos registros do grupo.
- Controle de acesso às áreas internas por sessão autenticada.

### Validação facial

- Cadastro e recadastro da referência facial do próprio usuário.
- Verificação facial para confirmar operações sensíveis antes de sua execução.
- Tratamento de situações como câmera indisponível, sessão expirada, ausência de rosto, múltiplos rostos ou validação inconclusiva.

A detecção facial é diferente da confirmação de identidade: a captura de um rosto, por si só, não libera acesso nem autoriza uma operação. A autorização depende da resposta positiva do fluxo de verificação associado à conta autenticada.

## Experiência e interface

- Interface mobile-first, pensada para consultas e registros rápidos pelo celular.
- Navegação dedicada para início, atualizações, histórico, ranking, membros e Coca da Vez.
- Componentes visuais consistentes para cards, avisos, diálogos, formulários e estados vazios.
- Tema claro e tema escuro, com preferência vinculada à conta do membro.
- Layout responsivo para diferentes tamanhos de tela.
- Uso de fotografias, avatares, indicadores de estado e calendário para tornar as informações mais fáceis de interpretar.

## Segurança e confiabilidade

O Viu Atualizou utiliza autenticação individual e associa as operações ao usuário autenticado. As áreas internas dependem de uma sessão válida, e operações sensíveis passam por validações adicionais antes de alterar informações compartilhadas.

O sistema também aplica controle de permissões, validações no servidor e registro de auditoria para operações protegidas. A confirmação facial é tratada como uma etapa de verificação vinculada à sessão e à operação solicitada, não como um efeito visual ou uma autorização baseada apenas em tempo de captura.

## Tecnologias

| Camada | Tecnologias principais |
| --- | --- |
| Interface | React, TypeScript, Vite e Tailwind CSS |
| Navegação e interação | React Router, Motion e Lucide React |
| Dados e autenticação | Supabase Auth, PostgreSQL e Row Level Security |
| Operações protegidas | Supabase Edge Functions e RPCs transacionais |
| Validação facial | `face-api.js` com modelos faciais mantidos no projeto |

## Identidade do produto

Com uma identidade visual baseada em superfícies claras, acentos esmeralda e suporte ao tema escuro, o Viu Atualizou foi estruturado para ser consultado com frequência e continuar legível em diferentes contextos de uso.

Mais do que um painel de registros, o sistema oferece ao grupo um espaço compartilhado para acompanhar o que aconteceu, o que está acontecendo e quais são os próximos compromissos.
