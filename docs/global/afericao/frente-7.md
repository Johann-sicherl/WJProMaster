# Aferição — frente 7: WJCalcEng

Conferência independente: quem aferiu não escreveu o código. Inventário: `inventario-outras-faces.md`, frente 7. Teste:
`scripts/afericao-frente-7.ts`. A aferição não alterou o código do app; as correções vieram depois.

**Situação em 28/12/2026: E1, E2, E3 e E6 corrigidos. 629 de 675 comparações dentro da tolerância** (eram 599), 46 conhecidas
fora. Grandezas: 26 certas, 16 certas com limite, 6 erradas. Abertos: E4, E5 e E7 a E10. O texto abaixo guarda o que foi medido
na aferição; o que mudou está marcado com "Corrigido".

## Resumo

**48 grandezas: 19 certas, 17 certas com limite, 12 erradas, 0 sem referência.** São 675 comparações, 599 dentro da
tolerância. Os 76 casos reprovados na aferição (hoje 46) estão em `REPROVADOS`, no script: avisam sem derrubar e acusam quando passarem.

O uso comum está certo (334 de 340 comparações; as 6 que falham são o eixo y dos gráficos sem números, 5, e um número pequeno
arredondado). Os erros aparecem em casos que um aluno ou engenheiro digita sem saber que são perigosos:

| # | Gravidade | Erro | Exemplo (na aferição) |
|---|---|---|---|
| E1 ✓ corrigido | **alta** | Integral definida de função periódica sai errada, e o app manda usar o valor errado | ∫₀^4π sen²x = **0** (certo: 2π) |
| E2 ✓ corrigido | **alta** | Integral que diverge sai com número finito, sem dizer que é imprópria (S7.1) | ∫₋₁² 1/x² = **4,652 × 10¹³**; ∫₀² tg x = **5,255724** |
| E3 ✓ corrigido | **alta** | Sistema com solução é dado como impossível ou indeterminado quando os coeficientes têm escalas diferentes | Cramer: 10⁴x = 2·10⁴, y = 300, 10⁻³z = 4 → "**impossível**" |
| E4 | média | Raízes erradas no 2º grau: Δ pequeno vira zero e a raiz pequena perde algarismos (S7.2) | 10⁻⁵x² + 10⁻⁶x + 2·10⁻⁸: raiz dupla **−0,05** (certo: −0,0724 e −0,0276) |
| E5 | média | Número de 0,0001 a 0,01 aparece com 1 ou 2 algarismos | 0,00015 m/s² na tela: **0,0002** |
| E6 ✓ corrigido | média | ∫₀¹ 1/√x e ∫₀¹ ln x: "não existe (diverge)", mas valem 2 e −1 | |
| E7 | média | Atrito aceita μc > μe, μ negativo e θ fora de 0°–90° sem avisar (S7.4) | μe 0,5 e μc 0,9: parte do repouso com a = **−1,2 m/s²** |
| E8 | baixa | "= fração" ao lado de número grande não é igual a ele | 25 000,31831 "= 8325106/333" |
| E9 | baixa | θ = −90°: o passo diz "Trabalho motor" com W = 0 (S7.5) | |
| E10 | baixa | Massa negativa aceita; derivada onde a função não existe; tg(π/2) = 1,633 × 10¹⁶ | f = ln x em −1: "f′(−1) = −1" |

**Suspeitas do inventário:** S7.1, S7.2, S7.4 e S7.5 confirmadas. S7.3 confirmada só como perda pequena: em 10 000 sistemas
sorteados com primeiro pivô de 10⁻³ a 10⁻¹⁰, o pior erro foi 4·10⁻⁴ (com troca de linhas, nos mesmos casos, 10⁻¹² ou menos).
Corrigida junto com o E3: o Gauss troca de linha quando o pivô é desprezível na própria linha.

## 1. Método (gravado no git antes da primeira medição)

Os casos, um a um, com referência e tolerância, estão no script. Números das grandezas: 1.1 a 1.14 (centro de gravidade),
2.1 a 2.26 (álgebra, matrizes, física) e 3.1 a 3.8 (cálculo), na ordem das tabelas 7.1, 7.2 e 7.3 do inventário. São **48
linhas** (o inventário escreveu 45: contou 23 em 7.2, que tem 26). T = número na tela; G = gráficos.

**Referências**, nenhuma tirada do código do app:

| Assunto | Referência |
|---|---|
| Áreas, centroides, inércias | triângulos com integração exata até o 2º grau; inércia pelo centroide deslocando a figura (sem Steiner); solução fechada para círculo e elipse girada |
| Eixos principais | giro da figura e busca do ângulo de maior ∫y² |
| Spline | área do sólido extrudado no kernel 3D a partir do mesmo esboço |
| Equações, sistemas, determinantes, matrizes | frações exatas (BigInt) do número como foi digitado; raiz quadrada com 60 algarismos |
| Inequações | pertinência ponto a ponto numa grade, contra o conjunto escrito na tela |
| Física | solução exata à mão (triângulo 3-4-5 e números redondos) |
| Derivadas | séries de Taylor truncadas (ordens 1 a 4) |
| Integrais | tanh-sinh e valores exatos conhecidos |
| Fórmulas impressas | leitor de fórmulas próprio, sobre o texto que aparece na tela |

Livros: não usei. A rede da sessão recusa os sites de livro aberto e não cito página que não abri. Tudo aqui tem solução
exata, então nenhuma grandeza depende de livro.

**Tolerâncias** (relativas):

| Nome | Valor | Motivo |
|---|---|---|
| EXATO | 1e-9 | conta fechada em precisão dupla |
| 1e-8 | 1e-8 | derivada e primitiva lidas do texto, com várias funções encadeadas |
| INTEGRAL | 1e-6 | integração numérica; a tela mostra 6 casas |
| EXTREMO | 5e-4 | caso malcondicionado: 4 algarismos da notação científica da tela |
| TELA | 5e-3 | número lido da tela tem de ter 3 algarismos significativos certos |
| LIVRE | 1e-3 | spline contra o kernel, a mesma das frentes 2 e 5 |
| PX | 0,11 px | arredondamento das coordenadas do desenho (1 casa) nos dois eixos |

**Fora da faixa:** entrada sem sentido físico ou resultado que não existe tem de gerar aviso, ou não dar número. Para atrito,
exige-se aviso com μc > μe (μe > μc na física de corpos secos), μ negativo e normal negativa.

### Mudanças depois da primeira medição

Nenhuma tolerância mudou. Quatro alterações, todas registradas aqui:
- **caso inválido trocado:** "2 equações, 3 incógnitas" não cabe na tela, que só aceita sistema quadrado. Virou 3×3 com uma
  linha de zeros (passou);
- **critério apertado:** para integral divergente, "avisa" aceitava qualquer aviso, inclusive "use o valor numérico". Agora tem
  de dizer que é imprópria. Seis casos que passavam reprovaram;
- **critério apertado:** para imprópria convergente, o aviso não vale se a tela afirma que diverge. Dois casos reprovaram;
- **casos acrescentados:** cos² e corrente alternada em dois períodos, ∫₋₁² 1/x, ∫₀³ sec x e dois do Cramer.

## 2. Veredito por grandeza

"Com limite" = certo na faixa normal, sem que a tela diga onde deixa de valer. Contagem de 28/12/2026; onde a correção mudou o
veredito, o da aferição está entre parênteses.

| Nº | Grandeza | Casos (ok/total) | Veredito |
|---|---|---|---|
| 1.1 | Área de cada figura | 11/11 | certo (spline inclusive, contra o kernel 3D) |
| 1.2 | Área líquida total | 2/2 | certo |
| 1.3 | x̄, ȳ de cada figura | 12/12 | certo |
| 1.4 | Centroide da área do conjunto | 2/2 | certo |
| 1.5 | CG do conjunto | 4/4 | certo |
| 1.6 | Massa de cada figura e total | 3/3 | certo |
| 1.7 | Ix, Iy, Ixy pelo centroide | 20/22 | com limite L1 |
| 1.8 | J | 5/6 | com limite L1 |
| 1.9 | I₁, I₂ | 10/10 | certo |
| 1.10 | θ do eixo de I₁ | 8/8 | certo |
| 1.11 | Ix, Iy, Ixy na origem | 18/18 | certo |
| 1.12 | Ix, Iy de massa | 12/14 | com limite L1 |
| 1.13 | Iz polar de massa | 6/7 | com limite L1 |
| 1.14 | Colunas da memória | na tela, §4 | certo |
| 2.1 | Fração exata | 7/10 | **errado** E8 |
| 2.2 | 1º grau | 4/5 | com limite L2 |
| 2.3 | Δ | 8/10 | **errado** E4 |
| 2.4 | x₁, x₂ | 14/20 | **errado** E4 |
| 2.5 | Raízes complexas | 6/8 | com limite (E4, Δ < 10⁻¹²) |
| 2.6 | Soma e produto | 19/20 | com limite (abaixo de 10⁻¹² mostra 0) |
| 2.7 | Vértice | 17/18 | **errado** E4 (yv) |
| 2.8 | Sistema até 6×6 e classe | 19/19 | certo (era 17/19, errado, E3) |
| 2.9 | Solução geral | 8/8 | certo |
| 2.10 | D, Dx, Dy, Dz | 25/25 | certo (era 24/25, errado, E3) |
| 2.11 | Cramer | 8/8 | certo (era 5/8, errado, E3) |
| 2.12 | Gauss 3×3 | 7/7 | certo (era com limite, S7.3) |
| 2.13 | Produto de matrizes | 3/3 | certo |
| 2.14 | Inequação | 3/4 (127 400 pontos na grade, 0 erros) | **errado** E4, só com coeficientes pequenos |
| 2.15 | F, m, a | 6/7 | com limite E10, E5 |
| 2.16 | Peso | 3/4 | com limite E5 |
| 2.17 | Resultante, direção, Rx, Ry | 8/8 | certo |
| 2.18 | P∥, P⊥, N no plano | 6/7 | com limite E7 |
| 2.19 | Atrito, situação, sentido | 7/12 | com limite E7 |
| 2.20 | Aceleração com atrito | 7/7 | com limite E7 |
| 2.21 | Ângulo crítico | 2/2 | certo |
| 2.22 | Normal com força inclinada | 3/3 | certo |
| 2.23 | Trabalho F·d·cos θ | 5/6 | **errado** E9 (só o texto; o valor está certo) |
| 2.24 | Potência média | 4/4 | certo |
| 2.25 | Energias cinéticas | 4/5 | com limite E10 |
| 2.26 | Trabalho do peso, ΔEp | 3/3 | certo |
| 3.1 | Derivada simbólica, ordens 1 a 4 | 81/81 | certo |
| 3.2 | Valor no ponto | 83/85 | com limite E10 |
| 3.3 | Reta tangente | 21/22 | com limite E5 |
| 3.4 | Primitiva | 29/29 | certo |
| 3.5 | Integral definida exata | 15/15 | certo (era 10/15, errado, E1) |
| 3.6 | Integral definida numérica | 34/34 | certo (era 18/34, errado, E1, E2 e E6) |
| 3.7 | Área total | 7/7 | certo (era 4/7, errado, E1) |
| 3.8 | Valor no editor | 16/17 | com limite E10 |
| G | Gráficos | 18/23 | curva, marcas, linha y = 0 e setas no lugar; eixo y sem números (§4) |
| T | Número na tela | 6/10 | **errado** E5 |

- **L1:** figura pequena longe da origem perde precisão na inércia. Quadrado de 10 mm: erro de 3·10⁻⁵ % a 10 m, 0,017 % a 50 m
  e 0,3 % a 100 m. Em tamanho de peça não aparece. Causa: a integral é feita na origem e depois subtraída
  (`cg2d.ts:234` e `:569`).
- **L2:** coeficiente abaixo de 10⁻¹⁰ é tratado como zero (`calculadoras.ts:92` `quase0`).

## 3. Erros

Caminhos a partir de `src/calceng/`. "Resultados antigos": o que o Johann pode ter anotado errado.
Linhas de código citadas: as da época da aferição.

**E1. Integral de função periódica (alta).** Caso mínimo: `sen(x)^2` de 0 a 4π. App: valor 0, área total 0, com o aviso "O valor
pela primitiva (6,283185) não confere com a integração numérica (0): use o valor numérico". Certo: 2π. O gráfico na mesma tela
mostra a área cheia. Também cos²x de 0 a 4π = 12,566371 (certo 6,283185) e (311·sen 120πt)² em dois períodos = 0 (certo 1612,02).
- Frequência: sen²(kx) e cos²(kx) de 0 a mπ, com k e m de 1 a 8: **64 erradas em 128**. Com limite que não é múltiplo de π: 0 em 160.
- Causa: `calculo.ts:590` `integralNumerica` começa com só 5 pontos no intervalo inteiro. Se todos caem no mesmo valor da onda,
  a diferença é zero e a conta para. Depois `calculo.ts:780-781` confia no número errado e descarta o exato, que estava certo.
- Resultados antigos: valor eficaz, potência média e energia de sinal alternado, em número inteiro de períodos; e a "área
  total" de seno e cosseno em 2 ou mais períodos. Sinal: o aviso amarelo "não confere". Nesses casos o certo era o valor da
  primitiva. Sem primitiva (ex.: `|sen(x)|` de 0 a 4π = 0, certo 8), não há aviso que denuncie.
- **Corrigido (27/12/2026):** o número de trechos segue a oscilação de seno e cosseno, e, quando a primitiva e a conta numérica não
  batem, uma segunda conta por outro método decide. As 128 combinações acima saem certas. Se nem assim batem, a tela diz "não
  foi possível decidir".

**E2. Integral divergente com número finito (alta, S7.1).** Caso mínimo: `1/x` de −1 a 2.

| Integral | App | Certo |
|---|---|---|
| 1/(x − 1/3), 0 a 1 | 4,116632 | diverge |
| tg x, 0 a 2 | 5,255724 | diverge |
| sec x, 0 a 3 | −8,817088 | diverge |
| 1/(x² − 2), 0 a 2 | 9,330418, depois de 4,7 s com a tela parada | diverge |
| 1/x², −1 a 2 | 4,652 × 10¹³ | diverge |

- Causa: `calculo.ts:757-764` só percebe a descontinuidade se uma das 401 amostras cair em cima dela. 1/x de a (−5 a −1) a b
  (1 a 5) passa sem aviso em 12 de 25 pares.
- Resultados antigos: integral com assíntota dentro do intervalo. O mesmo aviso "não confere" aparece, mas aqui os dois números
  estão errados.
- **Corrigido (27/12/2026):** os pontos em que f pode não existir saem da própria expressão (zeros de denominador, argumento de ln,
  raiz, tg), não da amostra. Perto de cada um mede-se o expoente p de 1/δᵖ: "não existe (diverge)" só com p ≥ 1 medido.

**E3. Sistema com solução dado como sem solução (alta).** Caso mínimo no Cramer: 10⁴x = 2·10⁴; y = 300; 10⁻³z = 4 (D = 10). App:
"D = 0, Sistema impossível (SI)". Certo: x = 2, y = 300, z = 4000. Todos os coeficientes na casa de 10⁻⁴ também dão "D = 0". Em Sistemas:
2,1·10¹¹x = 4,2·10⁸ e y = 3 sai "indeterminado".
- Causa: o que conta como zero é comparado com o maior coeficiente ao cubo, e nunca menos que 1 (`calculadoras.ts:422-423`); em
  Sistemas e Gauss, com o maior da matriz inteira (`:297` e `:338`), e não com o da linha.
- Resultados antigos: respostas SPI ou SI de sistemas com unidades misturadas (Pa com mm, por exemplo) ou coeficientes muito
  pequenos. Quando o app deu x, y, z, os valores estavam certos.
- **Corrigido (28/12/2026):** cada elemento da matriz leva o limite do erro de arredondamento das contas que o formaram, e só vira
  zero o que fica dentro dele. Isso não depende da unidade de linha ou coluna. No Cramer, D é comparado com as suas próprias seis
  parcelas. Um D muito pequeno aparece em notação científica, não "0". Conferência extra com frações exatas: 7 500 sistemas
  sorteados (2×2 a 6×6, inteiros, decimais, unidades de 10⁻¹⁶ a 10¹⁶ misturadas, cerca de 40 % montados com linha dependente),
  nenhuma classe errada; pior erro relativo 3·10⁻¹².
- **O que muda para quem usa:** o número vale como foi digitado. Um sistema quase indeterminado (1/3 escrito 0,33333333333, por
  exemplo) agora tem solução única, com valores muito sensíveis; escrito como conta, 1/3, continua indeterminado.

**E4. 2º grau (média, S7.2).** Dois defeitos em `raizes2` (`calculadoras.ts:222-228`, usada também pela inequação):
- Δ abaixo de 10⁻¹² vira zero, sem olhar o tamanho de a·c. Raízes −0,0724 e −0,0276 viram raiz dupla −0,05; x² = 10⁻¹³ dá 0;
- a raiz pequena perde algarismos quando b² é muito maior que 4ac: x² + 10⁷x + 1 erra 0,35 %; x² − 10⁸x + 1 dá 7,451·10⁻⁹
  (certo 10⁻⁸, erro de 25 %).
- Resultados antigos: só equações com coeficientes na casa de 10⁻⁵ ou b acima de 10⁶.

**E5. Arredondamento na tela (média).** `calculadoras.ts:57` `fmt` usa sempre 4 casas a partir de 10⁻⁴. 0,00015 aparece 0,0002
(erro de 33 %); 0,000149 aparece 0,0001; a tangente a e⁻ˣ em 8 sai com inclinação −0,0003 (certo −0,000335). O número guardado está
certo. O painel do CG usa outra função, com 6 casas, e não tem o problema.
- Resultados antigos: qualquer número entre 0,0001 e 0,01 copiado das calculadoras (não do CG).

**E6. Imprópria que converge dita divergente (média).** `calculo.ts:793` escreve "não existe (diverge)" sempre que a conta
numérica não sai. ∫₀¹ 1/√x = 2 e ∫₀¹ ln x = −1 existem.
- **Corrigido (27/12/2026):** com p < 1 a integral converge: a tela dá o valor (2 e −1) e avisa que é imprópria. Quando a conta não
  permite afirmar nada, como em ∫₀^0,5 1/(x·ln x), aparece "não foi possível decidir".

**E7. Atrito sem conferir a entrada (média, S7.4).** `calculadoras.ts:667` `comAtrito`:
- μc > μe: bloco "em movimento, desce o plano" com a = −1,2 m/s² a partir do repouso (μe 0,5, μc 0,9);
- μ negativo: atrito de −24 N, que acelera o bloco;
- θ = 120°: atrito de −6,25 N com a normal negativa; θ = −36,87°: diz "sobe o plano" para um bloco que desce;
- que μe > μc é o que ensina o OpenStax, University Physics vol. 1, seção 6.2 (visto só em cópia, por busca; não abri o original).

**E8. Fração falsa (baixa).** `calculadoras.ts:76`: a folga cresce com o número (10⁻⁹ × valor), então acima de ~10⁴ quase todo
decimal "vira" fração.

**E9. Texto do trabalho nulo (baixa, S7.5).** `calculadoras.ts:809`: a conta `θ % 180 − 90` dá −180 para −90° e −270°. Com
90° e 270° está certo.

**E10. Entradas sem sentido aceitas (baixa).** Massa −5 kg em Newton (`calculadoras.ts:648`) e massa −3 kg na energia cinética (`:791`);
derivada em ponto onde f não existe (`calculo.ts:674-678`: ln x em −1 mostra −1); tg(π/2) mostra 1,633 × 10¹⁶.

## 4. Na tela (perfil tablet, 1280×800, toque)

Roteiro de navegador próprio, fora do repositório: 19 telas das 15 calculadoras de formulário e 2 do CG, com os valores digitados
com vírgula. **116 conferências, todas boas:** destaques, avisos, número de passos e coordenadas do desenho iguais aos do motor; sem
erro de página nem rolagem lateral. Unidades certas ao lado de cada campo e resultado.

- **CG:** painel, rótulo no desenho e memória conferidos à mão em dois conjuntos (chapa com furo; duas massas). As 12 colunas,
  a linha Σ e os totais batem com conta independente.
- **Gráficos:** curva, marcas, linha y = 0 e setas no lugar (até 0,11 px nas curvas e 1 px nas setas). Faltam os números do eixo
  y em todos os gráficos de função: não dá para ler valor da curva. As setas de força não mostram o valor.
- **Detalhes:** o sinal negativo é "-" no CG e nas potências de dez, e "−" no resto; na memória, dy nulo aparece como 7,105 × 10⁻¹⁵;
  campo com valor abaixo de 0,0000005 mostra "0" ao reabrir (`main.ts:154`); pela leitura do código, o valor guardado não muda.
- **Risco de leitura:** digitar "1.000" vale 1, sem aviso, e o próprio app escreve mil como "1.000". "1.234,5" é recusado.

## 5. Não aferido

- Teclado matemático e impressão em LaTeX (só o texto e o número do editor).
- Celular, computador e tablet em pé.
- Passos intermediários das equações, fora soma, produto, energias, solução geral e reta tangente.
- Contornos com parábola ou perfil aerodinâmico no CG.
