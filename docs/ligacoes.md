# Ligações: evento > célula > escola / ministério > novo líder

Banco e regras prontos (migração `20261231000101`), telas esperando o visual novo. Leitura em `src/lib/ligacoes.ts`, escrita em `src/modulos/ligacoes/acoes.ts`.

## Jornada da pessoa
- `pessoa_jornada`: uma linha por pessoa e igreja, com a data de cada passo (Visitante > Frequente > Batizado > Escola > Ministério). **Nada é marcado à mão**, só o batismo: o resto sai de presença, célula, matrícula e ministério. Corrigiu a origem, corrigiu a jornada.
- Os passos não são obrigatórios nem em ordem. Passo feito pode não ter data (cadastro antigo).
- Frequente = `frequente_presencas` presenças em encontros de célula (padrão 3) ou já ser membro.
- Virar membro da célula torna a pessoa membro da igreja, a partir desta migração. Nunca rebaixa.
- `linha_do_tempo()` junta tudo em ordem. Pedido de oração, nota e motivo de recusa ficam de fora. Vê: a própria pessoa, líder e líder em treinamento da célula, supervisão e `pessoas.ver`.
- Pra não perder datas: `celula_funcoes` (cada papel na célula), `vinculos.membro_desde`, `ministerio_membros.saiu_em`. O que mudou antes da migração não tem histórico.
- Níveis (`niveisDe`) são calculados e somam.

## Evento > célula
- `fila_do_evento()`: inscritos confirmados sem célula, com quem compareceu. Inscrito de outra igreja não entra.
- `sugerir_celulas()`: respeita sexo e idade da célula, põe o mesmo bairro primeiro, depois as que têm lugar. Bairro é texto: precisa estar escrito igual.
- `encaminhar_para_celula()` cria o acompanhamento (motivo `interesse`) e avisa o líder. Encaminhar de novo troca de célula, sem duplicar. Quem faz: `pessoas.cuidar`.
- No dia seguinte ao evento, 9h, quem tem `pessoas.cuidar` recebe quantos ficaram sem célula.

## Célula > escola ou ministério
O líder indica (`indicacoes`); responde quem tem `escola.editar` ou lidera o ministério. Aceitar já matricula ou coloca no ministério. Se a pessoa entrar por outro caminho, a indicação se cumpre sozinha. Recusa pede motivo.

## Funil (`funil_da_igreja`)
Por mês. `visitantes`, `viraram_membro`, `foram_escola` e `servindo` seguem **as mesmas pessoas**: as que chegaram naquele mês e onde estão hoje. `novos_*` e `batismos` contam o que aconteceu no mês, de qualquer pessoa. Só pra quem tem `celulas.ver` na igreja.

## Radar (`celulas_radar`)
- `pronta` = membros na meta + pelo menos um candidato com a escola exigida. `falta_lider`, `falta_gente` e `crescendo` dizem o que falta.
- Meta: `estruturas.meta_membros` da supervisão, senão da rede, senão `celulas_parametros.multiplicar_membros` (12).
- Candidato: líder em treinamento, ou quem concluiu a escola que forma líder. "Ainda não" do supervisor tira da conta.
- `multiplicar_escola`: `nao`, `matriculado` (padrão) ou `concluido`.
- Só avisa a supervisão, uma vez por trimestre. Ninguém é multiplicado sozinho. O termômetro aparece junto, sem travar.

Avisos em `regras_lembrete` (`indicacao_*`, `celula_pronta`, `evento_sem_celula`), gerados por `gerar_lembretes_ligacoes()` no cron de notificações.
