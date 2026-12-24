# Escolas

Banco e regras prontos (migração `20261230000101`). As telas atuais (`/painel/escola`, `/app/escola`) ainda usam só turma e chamada: o resto espera o visual novo. Leitura da gestão em `src/lib/escola/catalogo.ts`, do aluno em `src/lib/escola/aluno.ts`, escrita em `src/modulos/escola/acoes.ts`.

## Escola > Módulo > Turma
- `escolas` > `escola_niveis` (**módulo**, nome antigo da tabela) > `escola_turmas`.
- O conteúdo mora no módulo. A turma guarda só datas, presença, entregas e resultado, então **turma nova não copia nada**.
- `abrir_turma()` já cria o calendário e marca os trabalhos e provas que dizem em qual aula saem (`aula_numero`, `prazo_dias`).
- Módulo sem número de aulas não abre turma. Aulas, notas de corte e médias são da igreja: entram vazias.

## Conteúdo
- `escola_conteudos`: a aula N do módulo vale pra aula N de toda turma. `escola_aulas.tema` muda o título só naquela turma.
- `escola_materiais`: link, PDF ou vídeo, do módulo, de uma aula ou extra de uma turma. Tudo por link; envio de arquivo entra com a tela.
- `escola_atividades`: trabalho (texto ou arquivo) ou prova (`escola_questoes`: múltipla escolha, dissertativa, arquivo).
- **Prova respondida não muda.** `nova_versao_atividade()` cria a cópia pras próximas turmas; quem já está fazendo fica na antiga.
- O gabarito (`correta`) nunca sai pro aluno: `atividadeDoAluno` não seleciona a coluna e esconde os pontos até a nota fechar.

## Turma
- `remarcar_aula()` move uma aula ou empurra o calendário, leva junto o que ainda não foi liberado e avisa a turma.
- **Check-in**: `abrir_checkin()` gera 5 letras válidas por 30 minutos; o aluno digita. O professor corrige na chamada (`salvar_chamada`).
- **Entrega**: trabalho pode ser trocado até a correção; prova é uma vez só. Devolvida, o aluno refaz mesmo fora do prazo. Objetiva corrige na hora; em branco vale zero.
- `escola_diario` tem uma linha por aluno: presença, entregas, média, progresso e `falta` (o que impede a aprovação).
- Progresso = aulas que já aconteceram + entregas obrigatórias feitas, sobre o total.

## Aprovação
- Precisa de presença mínima, tudo que é obrigatório entregue, nota de corte de cada atividade e média do módulo. O que estiver vazio não conta.
- `encerrar_turma()` só fecha sem pendência (aula sem chamada, entrega sem nota, atividade sem data). Módulo `automatica`: aprova ou não na hora, com o motivo. Módulo `manual`: cada aluno espera `decidir_matricula()`.
- Aprovado conclui a etapa da trilha e pode entrar no módulo seguinte (`pre_requisito_id`). A gestão pode matricular sem o anterior.
- Escola com `forma_lider`: quem conclui todos os módulos ativos entra em `escola_formados` e o supervisor da célula é avisado. **Ninguém vira líder sozinho**: o supervisor ou quem tem `celulas.editar` confirma.

## Loja
`escola_nivel_produtos` liga o produto ao módulo, sem copiar preço nem estoque. `materiais_da_loja()` diz se a pessoa já tem, precisa retirar (com o código), pagar ou comprar. Quem comprou antes do app marca "já tenho".

## Quem mexe
- Catálogo, conteúdo e provas: `escola.editar`. Turma (datas, chamada, correção, resultado): também o professor, o coordenador e os auxiliares dela.
- Avisos em `regras_lembrete` (`escola_*`), gerados por `gerar_lembretes_atividades()` no cron de notificações.

## Dados fictícios
`supabase/seeds/escolas_demo.sql`, depois de `celulas.sql` e `loja.sql`. Tudo com "[teste]"; some com `remover-dados-ficticios.sql`.
