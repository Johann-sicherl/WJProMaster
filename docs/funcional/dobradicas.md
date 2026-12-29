# Dobradiças das superfícies móveis (Aeronave) — escopo registrado, nada feito

> Pedido do Johann (29/12/2026): "Em Asa foi criado os atalhos de Superfícies móveis, mas não foram pensadas as dobradiças de todos os
> conjuntos, quero poder também editar os valores destas dobradiças, como espessura, comprimento, quantidade de dobradiças ETC.... Faça
> apenas o registro desta alteração, desenhe o escopo e aprimore o meu pedido como de costume."

## 1. Pedido aprimorado

Toda superfície móvel da Asa ganha um **conjunto de dobradiças** escolhido, desenhado e editável: tipo, quantidade, posição, medidas,
folga e fixação. As peças da asa e da móvel já saem no STL com o rasgo, o furo ou o olhal, e com reforço local. Um valor sugerido vem
pronto; cada campo pode ser mudado, e o que não cabe é recusado com a medida que falta.

## 2. O que existe hoje (conferido no código)

- `Superficie` (`src/aeronave/tipos.ts`) guarda trecho, corda, folga e deflexão. **Nenhum campo de dobradiça.**
- `superficies.ts` já acha o eixo real da articulação, faz o nariz da móvel e o berço da asa no mesmo eixo e mede o curso livre. A
  dobradiça tem de ficar **nesse** eixo; não se cria outro.
- O comando do servo (`src/componentes/comando/`) usa o mesmo eixo e põe o horn: dobradiça e horn não podem ocupar o mesmo lugar.

## 3. Tipo por superfície

| Superfície | Opções | Sugestão |
|---|---|---|
| Aileron, profundor, leme, móvel da cauda em V, flap simples | lâmina (cartela), pino, olhais impressos com arame, fita ou pele flexível | olhais com arame |
| Flap bipartido e freio (só o revestimento gira) | olhais com arame, lâmina na pele, fita | olhais com arame |
| Flap com fenda | suporte com braço, com o pivô fora do perfil | suporte com braço |
| Fowler e slat (também deslizam) | trilho ou braços; não é dobradiça simples | etapa própria |
| Slot | fixo: não recebe dobradiça | — |

Olhais com arame são a sugestão por saírem na própria impressão, desmontarem e não dependerem de peça comprada.

## 4. Campos editáveis

- **Comuns:** tipo; quantidade (automática ou digitada); posições (iguais entre si, ou cada uma em mm no vão); distância às pontas; folga
  entre peças; reforço local (liga/desliga e espessura); mesma configuração no outro lado, com opção de separar.
- **Lâmina:** comprimento em cada lado, largura, espessura, folga do rasgo, pino de trava (diâmetro e posição).
- **Pino:** diâmetro do corpo, comprimento em cada lado, diâmetro e largura do nó, folga do furo.
- **Olhais com arame:** diâmetro do arame, diâmetro externo e largura do olhal, olhais por dobradiça (asa e móvel intercalados), folga do
  furo e lateral, saída para pôr e tirar o arame, trava da ponta.
- **Fita ou pele flexível:** face (cima ou baixo), largura, espessura; reduz o curso para um dos lados.
- **Suporte com braço:** altura e recuo do pivô, espessura do braço, diâmetro do pino ou parafuso.

## 5. Regras de projeto

1. No mínimo 2 dobradiças por superfície. A quantidade automática e a distância máxima entre elas precisam de **fonte citada**.
2. Todas na mesma reta do eixo, também em asa enflechada ou com diedro. Trecho em que o arame reto não entra é recusado, com o motivo.
3. A dobradiça não pode cortar pele, longarina, tubo, luva, junta da asa nem horn. Perto do corte entre partes, ela se desloca e avisa.
4. O curso livre é refeito com a dobradiça no lugar e mostrado contra o curso pedido.
5. Medida mínima de impressão conforme o filete e as paredes já escolhidos na Estrutura.
6. Mudar corda, trecho ou enflechamento mantém o que foi digitado; se deixou de caber, avisa e não muda sozinho.
7. Arquivo antigo, sem dobradiça, abre igual e gera a mesma malha.
8. Dobradiça comprada entra como ficha na base de componentes, com fonte por medida.

## 6. Tela

- No painel da Asa, em cada superfície móvel: bloco **Dobradiças**, com tipo, quantidade e "Mais medidas" recolhido.
- Na vista: marcas sobre o eixo; arrastar muda a posição; campo numérico com calculadora; alvo de 44 px no tablet.
- "Copiar para as outras superfícies" e "Voltar ao sugerido".
- Lista de peças: quantas dobradiças, arame (diâmetro e comprimento) e cola ou parafuso.

## 7. Etapas

| Etapa | Entrega |
|---|---|
| D0 | Medidas e critérios com fonte: distância entre dobradiças, medidas de lâmina e pino, folgas para impressão |
| D1 | Motor puro: campos, sugestão, posições, conferências e curso |
| D2 | Olhais com arame nas peças da asa e da móvel, com reforço, no STL |
| D3 | Lâmina, pino e fita |
| D4 | Tela, arraste e lista de peças |
| D5 | Flap com fenda: suporte com braço |
| D6 | Fowler e slat: trilho ou braços |

Depende da E11a (móvel como peça de impressão). Vem antes da tela do comando do servo, que precisa saber onde estão as dobradiças.

## 8. Critérios de pronto

- Cada campo do §4 muda a malha na medida digitada, conferida no STL relido.
- Asa e móvel fecham (malha estanque), giram no curso pedido sem se tocar e o arame passa por todos os olhais.
- Casos: asa reta, enflechada, com diedro, afilada, espelhada e com a superfície cruzando um corte entre partes.
- Asa sem dobradiça: igual byte a byte à de antes. Prova no tablet (1280×800, toque).
- Resistência não é afirmada sem carga e material: sem esses dados, a tela diz que não foi calculada.

## 9. Escolhas pela opção recomendada (o Johann pode mudar)

1. Tipo sugerido: olhais impressos com arame.
2. Asa antiga abre sem dobradiça; superfície nova já nasce com a sugestão.
3. Fowler e slat ficam para o fim, por serem outro mecanismo.
4. Ordem na fila: logo depois do aileron (E11a), antes do winglet, porque sem dobradiça o aileron impresso não tem como ser montado.
