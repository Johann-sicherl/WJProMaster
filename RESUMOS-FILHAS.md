# Resumos finais das sete filhas (27/12, 19:03), como chegaram

São relatos delas; a 42ª não conferiu.

## session_01MWdNyezr7GFC2u8Pd3hvqB

Correção aerodinâmica: os 5 itens estão feitos e enviados. Ramo claude/correcao-aerodinamica, commit final b64437a. Sem PR.
AVISO: passei do teto. Medi tarde (get_session dava 0): ~301 mil tokens, contra 170 mil. Paro aqui; pode arquivar.

1. Cl máximo sem pico: usa o começo do patamar (2° seguintes subindo < 20 % da reta, a partir de α0+6°) ou, sem patamar, o Cl a 12°. 4415 em Re 5e4: "≥ 1,06 a 22°" virou "≈ 0,80 a 11,5° (patamar)" (XFOIL 0,82 a 10,5° e 0,87 a 14°). Missão, Aeronave e assistente usam o mesmo valor; o aviso agora diz que a área PODE FALTAR.
2. Campo Temperatura na janela da malha (20 °C de início, −60 a 60) e cartão "Densidade do ar". Missão e assistente já tinham temperatura.
3. dCl/dα pela reta de α0 a α0+6°: 0012 em Re 2e5 foi de 0,151 para 0,117 (XFOIL 0,117).
4. Arqueamento ≥ 3 %: 12 painéis na corda. Cm do 4412 de −0,1019 para −0,1040 (ref. −0,1062). Tempo no Node: 0,1→0,35 s só asa; 0,37→0,85 s com estabilizador.
5. Simétrico: α de Cl = 0 é 0°.

ACEITE: frente 1, 453 de 478 (eram 440); frente 2, 83 de 87 (eram 74). Nenhum caso que passava reprovou; tolerâncias e referências iguais.
Dos itens pedidos, NÃO saíram da lista:
- dCl/dα do 4415 de fuga fechada, Re 1e6: 6,4 % contra 6 % (era 33 %); diferença da curva da rede.
- α0 em Re 5e4 do 0012 (o app mostra 0°, a referência do teste toma o 1º cruzamento, −1,28°) e do 23012 (não mudou).
DÚVIDA: corrigir essa referência? Recomendo sim; não mexi.
Verdes: teste-polares, vortices, missao, varredura-missao, assistente, tela-vortices, mapa, check e build. Roteiro da janela: 108 conferências, 0 falhas; olhei uma captura a 35 °C de cada aparelho. O roteiro-vortices-botao já estava quebrado (botão Asa foi para o menu da Aeronave): consertei, 15/15.

NÃO TESTADO: pnpm teste completo; tablet real; na tela, os textos "≈ … (patamar)", "(sem pico)" e o aviso do assistente (só no motor); roteiros da missão e do assistente.
EFEITOS: perfil de 21 % ou mais, Re 2e5 a 1e6: Cl máximo até ~10 % abaixo do XFOIL. Aeronave já criada guarda o Cl máximo antigo até recalcular.
main.ts, model.ts e kernel intocados. Docs: aerofolios.md, perfil-por-missao.md, frente-1.md §3, frente-2.md §5.

## session_01MWdNyfegCWY6t6S6AmUyMr

CONCLUÍDO: interferência e massa da Montagem. Ramo claude/correcao-interferencia-massa, commit final 4b65a38 (enviado, sem PR). Base: claude/afericao-frente-5.

Resultado
1. Interferência: par que falha, com STL, sem sólido ou não calculado aparece como não verificado, com os dois nomes e o motivo. "Nenhuma interferência" só com todos os pares conferidos. Pane do kernel no meio também vira "não verificado".
2. STL não derruba mais a conferência dos outros.
3. Massa: malha fechada somada (pino + STL = 72,566 g). Malha aberta ou componente sem volume: fora da soma, citado pelo nome.
4. Peça com sólido + STL: soma os dois, com inércia por Steiner. STL aberto fica fora, com aviso.
5. Aeronave: unida ao abrir Propriedades de massa, sem tocar em regenerar.ts; volume igual ao da Peça. Convencional de 1000 mm no Node: ~8 s, +~6 s se outra peça foi calculada depois; resultado guardado. Abrir a montagem não ficou mais lento. A lista de materiais não espera a união: deixa a massa em branco e diz por quê.
Achado novo, corrigido: peça com corpos sobrepostos dava lista vazia onde há 6000 mm³. Agora confere sólido a sólido; nesses casos o volume sai como "até X".
Corrigido também: a janela de resultados saía da tela no celular e a aba Cofre cobria números (estilo comum, vale também para a Peça).

Testes: teste-interferencia-massa 43/43; aferição 123 → 129 de 143, tolerâncias iguais (saíram de REPROVADOS 1.16 e 4.5 a 4.9); suíte 93/93, rodada 3 por vez; check e build verdes. Roteiro verde em tablet 1280×800 com toque, tablet em pé, celular e computador, capturas olhadas.

CONTINUA ERRADO: 1.8, 1.17, 1.18 (booleano com esferas). No 1.17 o kernel devolve volume 0 sem erro, e a tela ainda diz "Nenhuma interferência". Depende da outra conversa.

Não testado: tablet real; tempo da união no tablet; janela de massa da Peça no navegador (só o cálculo); junção com o ramo do booleano.

Escolha para confirmar: você pediu os pares do STL como "não verificados". Fiz isso só quando as caixas se cruzam; com caixas separadas não há como interferir, e o par conta como conferido. Recomendo manter, senão um STL longe gera avisos falsos.

## session_01MWdNyhAhzXDVHZPRsrGqSQ

MEDIR: TAREFA CONCLUÍDA. Ramo claude/correcao-medir (a partir de claude/lote-fendas-estrutura), commit final 036bccc, tudo no GitHub. Sem PR e sem merge.

Aferição da frente 5: 123 → 132 de 143 casos. Saíram dos conhecidos 2.1, 2.2, 2.3, 3.2, 3.3, 3.4, 3.7, 6.4 e 8.6, sem mudar tolerância nem referência. Nenhum caso que passava reprova. Os 11 restantes são de interferência, booleano e massa (outras conversas).

O que mudou (só src/kernel/avaliar.ts; main.ts não precisou mudar):
1. Face × aresta: ângulo com a face (0° paralela, 90° perpendicular, 30° na rampa), nas duas ordens de toque.
2. Dois cilindros paralelos: "Centro a centro" = distância perpendicular (coaxiais 0). Não paralelos: "Menor distância entre eixos" (retas sem fim). Esfera em parte: centro da superfície.
3. "Distância normal": tolerância de 0,01°, a mesma constante da barra de status; aparece em 50 de 50 posições.
4. W: extremo exato em reta, arco e elipse; refino nas outras curvas. Círculo com a emenda girada: 1,96 % → 0. NACA 2412: 0,34 % → 0,007 %.

Validação: pnpm teste, 98 de 98 scripts com saída 0 (rodados em paralelo, 3 por vez); check, teste-mapa e build ok. Nenhum valor esperado dos testes antigos mudou. Navegador em tablet 1280×800 com toque: roteiro-medir.cjs (novo) e roteiro-distancia-faces.cjs verdes.
Testes novos em teste-recursos.ts. Documentos: regras/wjcad.md (convenções), funcional/avaliar.md, afericao/frente-5.md §6 (a tabela completa virou §7 e mostra o estado de antes), mapa.

Não testado: celular, computador e tablet físico; no navegador, W só no círculo sem emenda girada, e a esfera e a "Distância normal" só no Node.

Fora do pedido, continua errado (pela leitura do código, não medi): "Centro a centro" de um cilindro com ponto, borda circular, esfera ou cone usa a origem do eixo, então entra desvio axial; cone e toro usam o centro da área da face.
Recomendo corrigir em outra tarefa: do cilindro ao outro centro, usar a distância perpendicular ao eixo; no cone, tratar o eixo como o do cilindro.

Conversa em ~207 mil tokens, acima do teto: paro aqui. Pode arquivar.

## session_01MWdNyeKPJLqpx1Qax5WrmP

E6b-1 (kernel) PRONTA, com push: ramo claude/estrutura-e6b, sha c2dde66. Sem PR. Passei um pouco dos 170 mil tokens: paro aqui, pode arquivar.

ENTROU
- regenerar.ts: opção `estruturas`; confere no fim da reconstrução; corpos da estrutura depois dos do sólido; `ResultadoRegeneracao.estruturas`; falha vira aviso no recurso; `unir: "sempre"` pula a estrutura; volume, massa e faces da peça não mudam.
- estrutura.ts: a vista das partes suprimidas, desatualizadas ou fora do documento é solta; o cálculo fica guardado.
- worker.ts (só acréscimos): `gerarEstrutura`, `cancelarEstrutura`, `esquecerEstruturas`, mensagem `progressoEstrutura`. Não toquei em interferência, massa, booleanas.ts nem fundirComFolga.
- cliente.ts: `gerarEstrutura(id, { aoProgredir, sinal: AbortSignal })` → `{ cancelado, refeitas }`; `esquecerEstruturas()`; contador na chave do cache.
- §10.9 e mapa atualizados; teste novo na lista "teste" do package.json.

TESTES: check e build ok; 41 testes rodados (estrutura, mapa e os que importam regenerar, worker, cliente, partes ou ligacao-uniao), todos com saída 0. NÃO rodei o `pnpm teste` completo nem mesclei o main: fazer antes do PR.
- teste-estrutura-kernel.ts (novo, ~4 s): cliente.ts e worker.ts de verdade em Node, com Worker de mentira. Prova os itens do pedido, menos a vista solta, que está em teste-estrutura-recurso.ts (ampliado).

ESCOLHAS
- Teste novo em vez de só ampliar o da E6a: precisa trocar os imports `?url` antes de carregar o worker.
- Falha ao conferir é aviso, não erro vermelho.
- Cancelamento guarda só o maior seq cancelado, porque pedido novo já cancela o anterior.

SEM PROVA: Worker real no navegador (manifold.wasm no pacote publicado, Cancelar com a tela respondendo, tempo e memória no tablet).

E6b-2: main.ts, árvore, campos de corpo, esquemas.ts linha 246 e roteiro no navegador. Mandar a reconstrução pendente antes de gerar e SEMPRE chamar `regenerar` depois, também no cancelado e no erro; `esquecerEstruturas()` antes do `regenerar` do documento novo.

## session_01MWdNyee4CspPhNJJdhJyUh

Componentes B6 (tela da base): PRONTA. Ramo claude/componentes-b6, commit final 5bed36e, já enviado. Sem PR, sem merge.
Entrou: src/ui/painelComponentes.ts e .css: 8 categorias, busca, filtros (4 à vista + "Mais filtros", "Sem este dado"), comparar (2/3/4 colunas, por condição), ficha (fonte, tipo, divergência; ausente nunca é 0), copiar e editar / medir o meu, excluir, ↶. Base vazia tratada. Sem ligação ao app.
Para a B7a: abrirComponentes(hospedeiro, { fichas, gravarFichas, usados, aoPor, aoFechar }). O painel não grava nada sozinho; sem aoPor não há "Pôr". Atalhos do CAD com foco no painel ficam para a B7a.
Roteiro: scripts/roteiro-componentes.cjs serve a página por rota do Playwright sobre `pnpm dev --port 5199` (nenhuma página nova no app). Fichas fictícias só nele.
Também: linha no mapa e §1.6 em docs/global/componentes-aeromodelo.md. package.json intocado.
Testes: check ok; pnpm teste completo saiu 0, sem FALHA (inclui teste-mapa); build ok; roteiro todo verde em tablet 1280×800 (toque, alvos ≥ 44 px), celular 390×844 e computador 1440×900, capturas olhadas. O roteiro rodou antes dos commits finais de docs, sem mudança de código depois.
Não testado: tablet real; ligação ao app; dados reais e a carga padrão dos JSON; lista grande na tela; troca de perfil com o painel aberto. O roteiro não faz parte do pnpm teste.
Escolhas (segui a recomendada):
1) Ficha nova sai com forma "padrao". Recomendo a B2 tratar como a variante comum da categoria; alternativa: a tela perguntar a variante.
2) Torque em kgf·cm e empuxo em gf, também na edição (antes de corrigir, "9" valeria 9 N·m).
3) Braço e horn novos não editam furos, então um braço medido do zero não fica completo para desenhar. Recomendo editor de furos numa fatia própria, antes ou junto da B7a.
Tamanho desta conversa: ~227 mil tokens na última usage, acima dos 170 mil (e dos 200 mil da regra 12); o get_session marcava 0. Nada ficou pendente: paro aqui; pode arquivar.

## session_01MWdNyhmifRf9sFM4mCV8Pe

PASSAGEM: booleano com esferas. INCOMPLETO, parei por tamanho (~228 mil tokens). Ramo claude/correcao-booleano-esferas, commit 053358b, no GitHub. NÃO mesclar: `operar` ainda lança "reprovado" sem tentar de novo.
CAUSAS (medidas, esferas R20×R15):
1. Simplificação: ao juntar arestas e faces na mesma passada, a calota limitada por um círculo inteiro que atravessa a emenda vira a esfera inteira. Em 593 posições (344 ao acaso, 249 da grade), com entradas novas: comum errado em 158, corte em 93, união em 2; bruto certo em todas. Ocorre também em peça comum: bloco − esfera na lateral −X.
2. Quando erra, a simplificação ESTRAGA os sólidos de entrada: a união seguinte com eles já sai errada no bruto (81 de 593).
3. Bruto perdido em (20; −15; 0): o círculo encosta tangente na emenda da esfera. Provado: girar a emenda 1e-6° ou deslocar 1e-7 mm resolve.
4. Parte dos erros da aferição (0,01 a 0,03 %) é da MEDIDA, não da forma: volumeFino em esfera recortada (0; −15; 0) dá 8376,95, certo 8377,58; VolumeProperties com eps 1e-5 acerta em ~4 ms. É de avaliar.ts (outra conversa).
FEITO em booleanas.ts: `simplificar` ensaia em cópia (0,3 ms) e, se falhar, mantém os VÉRTICES dos arcos da calota (KeepShape). Na sonda, 154 posições × 3 operações certas, inclusive após novo corte; sem calota, segue o caminho de hoje. `resultadoConfere` compara por raios, só com pares curvos arriscados. Acusou comum e corte do caso 3; a união passava, ajustei a regra e NÃO testei de novo nesse caso.
TENTATIVAS (sonda, amostra de 45 s por par; o juiz é a própria conferência): esfera×cilindro 3 reprovados de 709 e toro×cilindro R5 1 de 337, todos recuperados afastando 3e-8 mm; toro×esfera 3 de 374, um só com 3e-6 mm e um, (−30; 20; 20) união, sem saída.
EM ABERTO, resolver antes de confiar: outra sonda (bruto-grade) viu toro×cilindro R20 deitado errado em 12 de 96 posições e cilindros R20×R10 com comum 0 em (10; −10; 0), mas a conferência não reprovou nada desses pares (0 de 324 e 0 de 911). As emendas e a ordem das posições diferem; não sei se a conferência deixa passar ou se a medida adaptativa da sonda erra. Conferir com integração própria.
CUSTO: a conferência leva 14 a 76 ms por operação arriscada, booleana 33 a 235 ms. Falta reduzir (malha mais grossa) e medir a reconstrução antes/depois.
FALTA: nova tentativa em `operar` (AFASTAMENTOS já definidos) e mensagem de erro em português; `fundirComFolga` (usar `simplificar(op)` + conferência); apagar o export `_teste`; scripts/teste-booleanas.ts (grade, giros, recursos da Peça, memória); package.json e mapa; §7 em frente-5.md (o código já a cita); REPROVADOS da frente 5; apagar scripts/sonda-booleanas/.
NÃO RODADO: nenhum dos testes do aceite nem build. Só tsc e teste-mapa, verdes. Recursos da Peça e nomes de faces não testados.
Sugestão: abrir conversa nova (Opus) neste ramo com este resumo.

## session_01MWdNyg3eZau9ciYbGKfXx3

B4 (componentes): código pronto e no ramo claude/componentes-b4, commit 5b3aa20 (já com a B1, f1e7599). Paro aqui: passei dos 170 mil (184 mil na última medição, 17:34). Falta só fechar a suíte completa.
ENTROU
- src/componentes/lugar.ts: giros X→Y→Z pela mão direita, prender/soltar da parte, `unidades` (parte, montadoEm, espelho), `massaDoComponente`, `somarMassas`, `textoDaMassa`.
- src/componentes/avisos.ts: `colisoes` (caixas orientadas) e `foraDaCasca`. Mais scripts/teste-componentes-lugar.ts, package.json e mapa.
TESTES
- pnpm check, teste novo, teste-mapa e pnpm build: verdes. Esperados por conta à mão ou three.js (Euler e OBB, 3.000 pares).
- pnpm teste completo NÃO terminou: em série foi interrompido por mim; em paralelo o limite de 10 min cortou. Dos 93 comandos, 85 começaram; cerca de 81 terminaram e nenhum saiu com erro. Os ~12 últimos da lista (da estrutura em diante) foram cortados ou não rodaram: rodar na junção ou no CI.
- Tempo, só nesta máquina: 60 componentes espelhados = colisão 148 ms, casca 441 ms. Tablet não medido.
ESCOLHAS
- Espelho sempre no Z = 0 da aeronave, depois da pose da parte. O par pode bater no próprio espelho e avisa.
- Massa: balança → ficha (`massa`, não `massaInstalada`) → null. Zero, "na" ou dois pesos diferentes na ficha = sem peso, listado por lado. Estrutura OU sólido, nunca os dois.
- Um aviso por par, o pior: corpo > varredura > folga; folga com folga não conta. Tolerância 0,05 mm.
- Casca: mede cantos e arestas a cada 4 mm; não confere o lado espelhado; asa aberta na raiz e na ponta, fuselagem tampada.
PARA A B2/B5
- Apoio não traz o encaixe do que é montado (eixo do motor, estria do servo). Sem `encaixe`, vale a origem da mãe. Recomendo a B2 devolver um `encaixe` (Lugar).
- `giro` do Bloco não tem convenção no contrato: usei graus, X→Y→Z fixos, em torno do centro do bloco. Os geradores precisam seguir.
- `formaDaAsa` recusa asa com móveis, winglet ou transição suave com 3+ estações: ali a B5 deve mostrar "não conferido", não "sem aviso".
- PoseLivre está em lugar.ts; model.ts pode importar de lá. `unidades` devolve `soltos` (parte ou mãe inexistente, ou círculo) para avisar.
- Não atualizei componentes-aeromodelo.md (fora dos meus arquivos): faltam a B4 como entregue e estas escolhas.
