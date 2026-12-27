# Aferição de todos os cálculos do app (pedido do Johann, 27/12/2026)

"Coloque na programação uma aferição minunciosa de todos os cálculos realizados dentro da aplicação, como sustentação, arrasto (Todos), velocidades, graficos, etc."

> O resto deste arquivo é plano da central, não frase dele. Nada foi aferido ainda.

## Como aferir
- **Referência independente do nosso código:** solução exata, ensaio publicado ou outro programa. Repetir a nossa fórmula no teste não vale como prova. Citar fonte, edição e página; sem fonte, a linha fica "sem referência".
- **Quem afere não é quem escreveu:** conversa separada, que recebe a fórmula e a referência, não a justificativa do autor.
- **Cada grandeza tem ficha:** onde aparece na tela, arquivo e função, fórmula e hipóteses, faixa de validade, referência, casos (comum, extremo e fora da faixa), erro medido, tolerância e veredito (certo, certo com limite, errado, sem referência).
- **A tolerância é fixada antes de medir** e não se afrouxa para passar.
- **Ponta a ponta:** o número mostrado na tela é o do motor (unidade, sinal, arredondamento, vírgula); em gráfico, conferir eixo, escala, unidade, legenda, ponto marcado e valores lidos da curva.
- **Sensibilidade:** dobrar velocidade, área ou densidade e conferir a lei esperada; refinar a malha e ver convergir; errar de propósito e ver o teste acusar.
- **Achado:** erro vira correção com teste no `pnpm teste` e aviso ao Johann de quais resultados antigos mudam. Limite do método vira texto na tela.

## Frentes (em paralelo, um relatório por frente)
| # | Frente | O que entra | Referências candidatas (confirmar) |
|---|---|---|---|
| 1 | Perfis e polares | Cl, Cd, Cm, estol, L/D, Reynolds, importação de polar | XFOIL e ensaios de baixo Reynolds publicados |
| 2 | Asa: sustentação e arrasto induzido | malha de vórtices, CL, CDi, Cm, ponto neutro, Oswald, carga na envergadura, efeito da malha | asa elíptica, linha sustentadora, AVL ou XFLR5, ensaios NACA |
| 3 | **Arrasto total** | hoje a janela só dá o induzido. Acrescentar e aferir: perfil, fuselagem, cauda, interferência e aeronave completa | métodos de arrasto parasita de livro-texto, ensaios |
| 4 | Velocidades, missão e assistente | estol, cruzeiro, densidade e altitude, Mach, massa, centro de massa, margem estática, volumes de cauda | atmosfera padrão, livros de projeto |
| 5 | Geometria e massa | área, volume, centro, inércia, propriedades de seção, medir, folgas | sólidos com solução exata |
| 6 | WJFlow | força, coeficientes, unidades, bloqueio do túnel, malha e convergência | cilindro, esfera e perfil com ensaio publicado |
| 7 | WJCalcEng | cada calculadora | soluções exatas e livros |
| 8 | Engrenagens, fixação e chapa | diâmetros, evolvente, distância entre centros, tabelas ISO e DIN, fator K, planificação | normas e catálogos |
| 9 | WJSlicer3D | tempo, material, purga, custo | impressões reais do Johann e soma direta dos caminhos |
| 10 | WJGoldDiamond, WJPlan, WJCronProject e WJERP | quilates e peso, preço, fórmulas, datas, saldos | tabelas e casos feitos à mão |
| 11 | Gráficos de todas as faces | fidelidade ao motor, eixos, unidades | valores do motor |

As contas novas da base de componentes (empuxo, corrente, autonomia, cinemática) entram com a ficha pronta desde o começo.

## Ordem
Etapa 0: inventário completo por leitura do código e das telas, com o total de grandezas; este quadro é só o ponto de partida. Depois as frentes 1 a 4, por terem mais risco em projeto de aeronave, com a 5 em paralelo; em seguida as demais. Entrega final: relatório único com a ficha de cada grandeza e os limites de cada método.

A frente 6 só afere o que o WJFlow já faz: o WJFlow W1–W4 segue suspenso por decisão dele (15/11).
