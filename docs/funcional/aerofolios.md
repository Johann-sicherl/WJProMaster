# Perfis aerodinâmicos, Asa e Veículos no WJCAD (aerofólios)

> Pedido do Johann (25/12/2026), levantado no `main` 6ceb5d8 (PR #193). Decisões no §3; fatias no §11.
> Estado: **F1 ✅ e F2 ✅ (25/12/2026)**; **F3a ✅, F3b ✅ e F3c ✅ (25/12/2026)**, com o comando Toolbox → Asa; **F4 ✅ (25/12/2026)**; próxima: a lacuna 1 (Definir totalmente). Inspiração só de **função**; nomes de terceiros nunca na interface.

## 1. Objetivo

Escolher um perfil aerodinâmico por necessidade, dentro do WJCAD, e modelar com ele: asas, empenagens, corpos de revolução e, no fim, uma aeronave completa.

Fluxo que eu quero:

> Abrir a tela de perfis → filtrar → comparar → tocar em **Usar** → definir corda e demais medidas → sólido paramétrico pronto na árvore, editável com duplo toque.

São quatro entregas:

| | Entrega | Resumo |
|---|---|---|
| A | **Seletor de perfis** | Busca e filtros, desenho do perfil, polares, comparação |
| B | **Perfil no esboço** | O perfil vira uma entidade de esboço presa pela corda, útil em qualquer recurso |
| C | **Asa** e **Corpo de revolução** | Asa por estações (tipo loft); revolução só com perfil simétrico |
| D | **Assistente de veículo** | Monta aeronave paramétrica na Peça (dentro da Aeronave) e calcula o básico de voo |

**Aparelho:** tablet com caneta (principal) e dedo; também mouse no computador e celular.

---

## 2. Hoje no código

**Não existe nada de perfil aerodinâmico.** Já existe e deve ser reaproveitado:

| O quê | Onde | Para que serve aqui |
|---|---|---|
| Engrenagem: gerador paramétrico em um recurso | `src/biblioteca/engrenagens.ts` (motor puro), `src/kernel/engrenagem.ts` (sólido), `painelEngrenagens.ts`; `model.ts:716` e `:1159`, `regenerar.ts:3542`, `esquemas.ts:231`, `comandos.ts:307`, `iconeRecurso.ts:15` | **Molde a seguir** na Asa: motor puro + kernel + painel + recurso editável |
| Aba **Toolbox** | `src/comandos.ts` e `ABAS_M` da Montagem | Lugar dos comandos novos |
| Loft | `src/kernel/loft.ts`, `loftRecurso` em `regenerar.ts:1958` | Já aceita esboços como perfis |
| Revolução | `revolucao` em `regenerar.ts:863` | Sem eixo escolhido, usa a 1ª linha de construção do esboço |
| Texto de esboço | `GeoEsboco` tipo `texto`, em `model.ts` | **Molde da entidade de perfil**: guarda os contornos no documento e prende em ponto |
| Montagem, massa e centro de massa | `src/montagem/` | Assistente de veículo |
| WJFlow | `src/flow/`, `docs/global/wjflow.md` | Ver a asa pronta no túnel de vento; a polar 3D já está planejada lá (A4) |

Observações:

- `src/slicer/perfis.ts` são perfis de **impressão**. Para não confundir, usar a pasta `src/aerofolios/`.
- O título do §5 de `docs/funcional/features.md` ainda diz "planejado" para o Loft, que já existe. Corrigido na F3a.

### Medições já feitas no kernel do projeto

Teste avulso em Node, com `replicad` / OpenCascade do próprio repositório. **Reproduzir antes de confiar**; elas definem o método da seção 7.

| Teste | Resultado | Conclusão |
|---|---|---|
| Asa NACA 2412, corda 200 → 120, com **duas B-splines** por seção (extradorso e intradorso, partidas no bordo de ataque), 61 estações por lado | Volume a −0,07 % (−0,09 % com bordo de fuga aberto) do valor teórico; sólido válido; ~50–80 ms | **Usar este método** |
| Mesma asa com **uma única** B-spline contornando o perfil | Erro de volume de **−21 % a +10 %**; em alguns casos sólido inválido | **Proibido** |
| Três estações (trecho reto + trecho afilado) com loft **suave** | Volume **+9,3 %**; a corda passa ~5 mm do bordo de fuga e ~7 mm do de ataque | O suave "embarriga" onde a planta quebra |
| As mesmas três estações com loft **regrado** por painel | Volume a −0,09 %; bordos no lugar | **Padrão: regrado** |
| 4415 na raiz → 0009 na ponta, com torção; inclusive com número de pontos diferente (35 × 60) | Sólido válido | Perfis diferentes na mesma asa funcionam |
| Revolução do meio perfil NACA 0012 | Volume a −0,02 %, tangente a 90° no nariz, sólido válido | Nariz arredondado, sem bico |
| Spline atual do esboço (Catmull-Rom uniforme) com as 35 coordenadas clássicas do 2412 | Desvio de **0,20 mm** em corda de 200 mm, junto ao bordo de ataque; com 121 pontos em cosseno, 0,008 mm | **Não** jogar os pontos do .dat direto na spline do esboço |

Lido no código, não medido: o loft **com curva-guia ou linha de centro** reamostra cada contorno em 48 pontos iguais e refaz a seção com uma única spline. Isso tende a arredondar o bordo de fuga e deformar o bordo de ataque. Por isso a Asa não deve passar por esse caminho.

---

## 3. Decisões do Johann (25/12/2026)

| # | Decisão | Escolha |
|---|---|---|
| 1 | Origem do catálogo | **NACA de 4 e 5 dígitos gerados por fórmula, já no app** + botão **Importar catálogo** (lê o `.zip` que o Johann baixar e guarda no aparelho/cofre). Nada da UIUC no repositório. |
| 2 | Polares | **Calcular no app** com a rede NeuralFoil (licença MIT), só a inferência portada para TypeScript em Worker. **Os pesos não entram no git** (regra 1.12): são gerados no build. |
| 3 | Importar polares | Também: arquivo de texto do XFOIL/XFLR5, mostrado por cima como "importada". |
| 4 | Primeiro veículo do assistente | **Aeromodelo convencional**; asa voadora depois (⏸). |
| 5 | Espessura mínima do bordo de fuga | **0,8 mm, editável**; 0 = perfil original. |

**Pesos no build (decisão 2, obrigatório na F6):**
1. Versão **fixa** do pacote e conferência do **SHA-256**; se não bater, o build falha com mensagem clara.
2. **Cache dos pesos no CI**, para não baixar a cada publicação.
3. Download falhou e não há cache: o app **publica sem as polares, com aviso**, e o resto funciona normal.
4. Pesos **disponíveis offline** depois do primeiro uso (service worker).
5. **Comando local** para gerar os pesos, para `pnpm dev` e `pnpm teste` funcionarem fora do CI (o teste das polares pula com aviso se os pesos não existirem).

**Não raspar o airfoiltools.com.** Ele é referência de **função**, não de aparência: sem copiar textos, nomes, ícones ou layout.

**Notas da central (conferência no `main` 6ceb5d8, 25/12/2026):** as referências do §2 conferem (`model.ts:717/1159`, `regenerar.ts:863/1958/3542`, `engrenagem.ts:26`, `loft.ts:103` N = 48, `features.md` §5 ainda "planejado"). Não há leitor de ZIP no projeto: usar `DecompressionStream("deflate-raw")` (navegador e Node 18+), sem dependência nova. As fórmulas de ar (ISA e Sutherland) estão em `docs/global/wjflow.md` §3 e no código de `src/flow/`: reaproveitar, sem duplicar.

## 4. Motor puro: `src/aerofolios/` (sem DOM, testável em Node)

### 4.1 Leitura de arquivos

- Aceitar **Selig** (bordo de fuga → extradorso → bordo de ataque → intradorso → bordo de fuga) e **Lednicer** (contagem de pontos na 2ª linha, depois as duas superfícies do ataque para a fuga). Detectar sozinho.
- Tratar: linhas em branco, cabeçalho ausente, vírgula decimal, pontos repetidos, sentido invertido, escala 0–100, corda fora de [0, 1].
- Rejeitar com motivo claro: menos de 10 pontos, contorno que se cruza, superfície faltando.
- Importar `.dat`, `.txt` e `.zip`. No fim, **relatório**: quantos entraram, quantos ficaram de fora e por quê. Nunca falhar em silêncio.
- `.zip`: conferir se já há leitor no projeto antes de pensar em dependência nova. Limitar tamanho e número de arquivos, e nunca usar o nome interno como caminho.

### 4.2 Normalização

Bordo de ataque em (0; 0), bordo de fuga médio em (1; 0). Guardar os pontos originais e a transformação aplicada. Reamostrar em distribuição **cosseno**, 61 estações por lado, sobre uma curva parametrizada pelo comprimento, nunca por interpolação linear.

### 4.3 Geradores

NACA de 4 dígitos e de 5 dígitos (linha média simples e reflexa), com bordo de fuga aberto (original) ou fechado. Dígitos inválidos dão erro claro.

### 4.4 Grandezas de cada perfil

- Espessura máxima (% da corda) e posição
- Arqueamento máximo (%) e posição
- Raio do bordo de ataque (%)
- Espessura do bordo de fuga (%)
- Área da seção (÷ c²) e centroide
- **Simétrico: sim/não**
- **Família**, só quando for segura pelo nome (NACA 4, NACA 5, Eppler, Selig, Clark…); senão, "outros"

**Critério de simétrico:** maior distância da linha média à corda ≤ **0,1 % da corda** (0,05 % até 29/12/2026; o Johann mandou subir: um perfil publicado com 0,07 % junto à fuga reprovava). O catálogo guardado é reavaliado ao abrir (`revisarSimetria`). Não testar igualdade com zero: as coordenadas publicadas são arredondadas, e um NACA 0012 legítimo reprovaria. Quando passar, usar a média das duas superfícies, para ficar exatamente simétrico.

### 4.5 Armazenamento

- Índice leve em memória (nome + grandezas); coordenadas só sob demanda.
- O catálogo importado funciona offline. Se for para o cofre, seguir o padrão do cofre atual.
- **Toda peça guarda dentro dela as coordenadas do perfil usado.** O arquivo abre igual em outro aparelho, sem o catálogo (mesmo princípio do Texto de esboço).

### 4.6 Como ficou (F1, 25/12/2026)

- **Uso:** `perfilNaca("2412", "aberto" | "fechado")` e `perfilDeTexto(texto, arquivo)` devolvem o mesmo `PerfilAero`: lados do ataque à fuga com 61 pontos, grandezas, pontos originais, transformação e avisos. É JSON puro: guardar na peça e reabrir dá os mesmos números, sem o catálogo (critério 14, parte do motor).
- **Bordo de ataque:** vale a corda publicada no arquivo; o ponto mais distante da fuga é só a reserva, para arquivos girados.
- **Espessura e arqueamento** medidos na perpendicular à corda (não à linha média).
- **Também lê, com aviso:** contorno que começa no ataque, ataque à direita, base da fuga desenhada, contagem do Lednicer errada ou ausente, trecho reto dado só pelas pontas.
- **Também recusa:** mais de um elemento (flape), sem espessura, mais de 2.000 pontos, texto misturado às coordenadas.
- **Limites do `.zip`:** 50 MB, 10.000 arquivos, 1 MB por arquivo, 100 MB no total descompactado; senha, ZIP64 e `.zip` dentro de `.zip` são recusados com o motivo.
- **Repetidos:** mesmo nome e mesma forma ficam de fora ("Repetido"); mesmo nome e outra forma entram como "nome (2)".
- **Medido:** pontos a no máximo 0,00008 % da corda da curva teórica (NACA gerado) e 0,0064 % (arquivo com 35 pontos por lado e 6 casas); importação ≈ 2 ms por perfil no computador.
- **Ficou para a F2** (entregue, §5.1): interface, onde guardar o catálogo, Worker da importação e exportar `.dat`.

---

## 5. Entrega A: seletor de perfis

Comando **Toolbox → Perfis aerodinâmicos**. A mesma janela abre de dentro da Asa, do Corpo de revolução e do esboço.

**Filtros** (combináveis, com contagem de resultados ao vivo):

- Nome
- Família
- Espessura mín./máx.
- Arqueamento mín./máx.
- Só simétricos
- Espessura mínima do bordo de fuga
- Favoritos e usados recentemente

**Condição de voo** (alimenta o Reynolds e as polares): corda, velocidade (m/s ou km/h), altitude e temperatura. Mostrar Re e Mach calculados. Reaproveitar as fórmulas de ar do WJFlow (`docs/global/wjflow.md` §3.1), sem duplicar.

**Ordenar por:** nome, espessura, arqueamento e, com polares, Cl máximo, menor Cd no Cl desejado, melhor Cl/Cd e menor |Cm|.

**Escolher pela necessidade** (atalhos que só preenchem filtros e ordenação, sempre visíveis e editáveis):

| Atalho | Critério |
|---|---|
| Treinador / voo lento | Cl máximo alto, espessura 12–16 % |
| Planador | Melhor Cl/Cd |
| Acrobático | Simétrico, 10–15 % |
| Velocidade | Cd baixo em Cl pequeno, 6–10 % |
| Asa voadora | Cm ≥ 0 ou próximo de zero |
| Empenagem | Simétrico, 6–10 % |
| Carenagem / corpo de revolução | Simétrico |

São pontos de partida para aeromodelo; dizer isso na dica.

**Detalhe:** desenho em escala com linha média e corda, tabela de grandezas, gráficos e botões **Usar**, **Comparar** (até 4 sobrepostos), **Favoritar** e **Exportar .dat**.

**Desempenho:** lista virtualizada; filtrar 1.700 perfis sem travar o tablet; cálculo pesado no Worker.

### 5.1 Como ficou (F2, 25/12/2026), sem polares

- **Onde:** Toolbox → **Perfis aerodinâmicos** (Peça e Montagem). `abrirSeletorPerfis()` devolve o `PerfilAero` escolhido ou `null`; aceita `somenteSimetricos` (Corpo aerodinâmico) e `selecionado`. Por ora **Usar** só avisa que a Asa vem depois.
- **Catálogo:** NACA de fábrica + importados. NACA fora da lista ("6412", "NACA 2312") aparece ao digitar o nome.
- **Guardado no aparelho** (IndexedDB `wjaerofolios`), **não no cofre**: o cofre versiona arquivos, e um catálogo de ~1.700 perfis regravado a cada importação pesaria em todas as cópias. Cada aparelho importa o seu `.zip`; as peças levam as coordenadas dentro (§4.5). Favoritos, recentes (12) e condição de voo ficam no `localStorage`.
- **Filtros:** comparam o valor como a tela mostra (1 casa). Arqueamento em módulo. **Bordo de fuga mínimo em mm**, na corda da condição de voo.
- **Ordem:** nome, espessura, arqueamento; os critérios de polar aparecem desligados.
- **Atalhos:** começam do zero e aplicam só a parte geométrica; Planador e Asa voadora não têm nenhuma e só avisam.
- **Worker:** índice dos NACA e importação. A filtragem fica na tela porque é leve: 1.700 perfis sintéticos em ≤ 3 ms no Node e ≤ 4 ms no navegador com a CPU 4× mais lenta.
- **Telas:** três colunas no tablet e no computador; no celular, uma por vez (Filtros, Lista, Detalhe).
- **Pendente:** apagar ou exportar o catálogo importado.

---

## 6. Entrega B: perfil no esboço

Entidade nova de `GeoEsboco`: `aerofolio`, controlada por **dois pontos**, bordo de ataque e bordo de fuga.

- A **corda é a distância** entre os dois pontos: aceita cota, variável global e relações. O ângulo da linha é a incidência.
- Para o solver existem **só os dois pontos**. O contorno é calculado a partir deles. Não criar 120 pontos no PlaneGCS.
- Opções: inverter (extradorso para baixo), espessura mínima do bordo de fuga, trocar perfil, **contorno completo** ou **metade**.
- **Metade** (só simétricos): um lado do perfil + a reta ligando bordo de ataque a bordo de fuga. É o contorno da revolução.
- No kernel, sai como duas B-splines + o segmento do bordo de fuga (se aberto), nunca pela Catmull-Rom do esboço.
- Funciona em Extrusão, Corte, Revolução, Varredura e Loft.
- Copiar, mover, girar, espelhar e padrões funcionam. Aparar e deslocar podem ficar de fora na primeira versão, com aviso claro.
- Conferir todos os `switch` por tipo de `GeoEsboco` (desenho, seleção, distância, interseção, caixa de seleção, DXF, espelho).

### 6.1 Como ficou (F5a-1, 26/12/2026): motor, sem tela

- **Entidade** (`src/model.ts`): `ba`, `bf`, `perfil` (nome, extradorso e intradorso com corda 1, guardados na peça), `inverter`, `metade`, `fugaMinima` (mm; 0 = original). **Trocar o perfil** é trocar esse campo (ainda sem comando).
- **Criar** (`criarAerofolio`, `src/esboco/aerofolio.ts`): dois pontos, a linha de construção da corda e o perfil. Fuga mínima de fábrica 0,8 mm. A tela está em §6.2.
- **Contorno** (`contornoAerofolio`): B-splines cúbicas exatas (as mesmas da Asa) no extradorso e no intradorso, mais a reta da fuga quando aberta. A **metade** é o extradorso + a fuga + a corda, e perfil arqueado é recusado com o motivo. Corda menor que 0,001 mm é recusada.
- **Solver:** só os dois pontos. Cota, variável global, relações e Definir totalmente valem como em qualquer par de pontos.
- **Operações:** mover, girar, copiar, espelhar (inverte o extradorso) e padrões funcionam. **Aparar e deslocar são recusados** com o motivo.
- **Excluir** o perfil deixa a linha de construção e os pontos; excluir a linha não afeta o perfil.
- **Kernel:** extrusão, corte, revolução, varredura e loft testados; faces com nome persistente por trecho (`extradorso`, `intradorso`, `fuga`, `corda`).
- **Fora da peça:** o CG do WJCalcEng integra o contorno inteiro (antes só o 1º dos 3 trechos); na joia o perfil não vira fio e sai com aviso.
- **Medida de volume corrigida** (26/12/2026; era limitação em aberto): uma medida só para volume, massa, centro e inércia, na reconstrução, em cada corpo, no painel e nas massas da Montagem. Erro contra a fórmula ≤ 0,003 % em extrusão, loft, revolução e Asa com 0006, 0009 e 2412, e nas misturas com Asa. Antes:
  - **sem Asa:** extrusão do 0009 +0,11 %, revolução do 0006 +0,15 %; loft do 2412 −0,07 %, do 0009 −1,2 %, do 0006 −2,7 %;
  - **com Asa + extrusão de perfil:** a parte extrudada saía −5 a −8 %. Colada à Asa e do mesmo comprimento: −3,8 % (0006), −3,2 % (0009) e −2,4 % (2412) no total. Uma revolução de perfil na mesma peça saía +0,9 a +1,7 %. Spline comum de poucos pontos não errava;
  - **causa:** a integração refinada do kernel não divide a face de extrusão nos nós da curva; na revolução e na ponta arredondada (+0,01 a +0,1 % na asa) parava cedo demais.

### 6.2 Como ficou (F5a-2, 26/12/2026): a tela

- **Criar:** aba Sketch → **Perfil aerodinâmico** abre o seletor de perfis (cancelar sem escolher sai sem deixar nada); toque no bordo de ataque e no de fuga (ou arraste), com prévia e as relações automáticas na corda.
- **Painel:** nome, **Trocar perfil…** (mantém pontos, cota e relações), **Inverter**, **Contorno** Completo/Metade (arqueado é recusado com o motivo; em metade o seletor mostra só simétricos), **Fuga mínima** (com calculadora) e a corda medida.
- **Editar:** duplo toque/duplo clique no contorno ou na corda reabre o painel; ✓ mantém, ✕ volta ao que era. Vários ajustes viram um passo de desfazer só.
- **Roteiro:** `scripts/roteiro-aerofolio-esboco.cjs` (tablet com caneta e computador com mouse, 66 conferências).

---

## 7. Entrega C: Asa e Corpo de revolução

### 7.1 Recurso `asa`

Um **único recurso** na árvore, com tabela de estações. Não criar um plano e um esboço por estação.

**Campos por estação** (mínimo 2, com adicionar, remover e reordenar):

| Campo | Observação |
|---|---|
| Perfil | Abre o seletor; cada estação pode ter um diferente |
| Corda (mm) | > 0 |
| Posição na envergadura (mm) | Crescente, da raiz para a ponta |
| Enflechamento | Recuo do bordo de ataque em mm **ou** ângulo no 1/4 da corda |
| Diedro | Altura desde a raiz em mm, ângulo desde a raiz **ou** ângulo do painel; + diedro, − anedro |
| Torção (°) | Positivo = nariz para cima (wash-in); negativo = nariz para baixo (washout) |
| Eixo da torção (% da corda) | Onde a seção gira, por estação: 0 = bordo de ataque, 100 = bordo de fuga; padrão 25 |
| Espessura (%) | Escala da espessura; 100 = original |

**Campos gerais:**

- Asa inteira (espelhada) ou meia asa
- Incidência
- Espessura mínima do bordo de fuga
- Ponta reta ou arredondada
- Transição **regrada** (padrão) ou **suave**; no suave, avisar que a forma pode sair da planta e mostrar a diferença
- Mesclar corpo

**Atalhos de planta:** retangular, trapezoidal, reta + afilada, elíptica (≥ 8 estações), enflechada, delta. Só preenchem a tabela.

**Distribuir torção** (F4, decisão do Johann de 25/12/2026): atalho que pede o ângulo da raiz e o da ponta e preenche a torção das estações do meio em linha reta, pela posição na envergadura. Só preenche a tabela: cada valor continua editável depois. Não mexe no eixo da torção.

**Sistema de eixos** (o app usa Y para cima): X = corda, do ataque para a fuga; Y = para cima; Z = envergadura. Origem no bordo de ataque da raiz. Opção **Vertical** para deriva.

**Geometria:**

1. Seção: extradorso e intradorso, cada um uma B-spline cúbica, com a mesma estrutura em todas as estações. Referência: `arestasDoContorno` em `src/kernel/engrenagem.ts`.
2. Bordo de fuga aberto: fechar com uma reta. Se umas estações forem fechadas e outras abertas, igualar todas com a espessura mínima.
3. Espessura mínima do bordo de fuga: abrir o perfil **progressivamente ao longo da corda**, sem degrau e sem cortar o perfil (cortar muda a corda).
4. `ThruSections` por painel. A asa inteira é o espelho da metade, unido na raiz.
5. Conferir o sólido (válido, volume > 0). Se falhar, dizer **qual painel** e o motivo provável.
6. Dar nome persistente às faces (extradorso, intradorso, bordo de fuga, ponta, raiz, por painel), para filete, casca e esboço sobre face resistirem à edição.

**Valores calculados no painel, ao vivo:**

Com painéis de cordas c₁ e c₂ e largura Δ, na meia asa:

- Área da meia asa: S½ = Σ Δ·(c₁ + c₂)/2; área total S = 2·S½
- Alongamento: AR = b²/S
- Corda média aerodinâmica: c̄ = [Σ Δ·(c₁² + c₁c₂ + c₂²)/3] / S½
- Posição do 1/4 da corda média (x), por integração ponderada pela corda
- Afilamento e enflechamento no 1/4 da corda
- Reynolds na raiz, na corda média e na ponta

#### Como ficou (F3a, 25/12/2026), sem interface

- **Onde:** motor puro `src/aerofolios/asa.ts`, sólido `src/kernel/asa.ts`, recurso `asa` em `model.ts`. A árvore já mostra o recurso e um resumo da tabela; o comando e o painel ainda não existem.
- **Tabela:** mm ou graus vale para a asa toda (`modoEnflechamento`, `modoDiedro`), não por estação. A raiz fica em 0; recuo e altura são relativos a ela.
- **Perfis dentro da peça** (`perfis`), sem repetir: `usarPerfil(asa, estação, perfil)` reaproveita o igual e tira o que ninguém usa. ~3 KB por perfil.
- **Seção:** os dois lados nascem de uma spline só, partida no bordo de ataque, com os **mesmos nós em qualquer perfil**. O painel liga pontos correspondentes por retas.
- **Torção** em torno de 25 % da corda (desde a F3c, do eixo de cada estação); **incidência** gira a asa toda em torno do bordo de ataque da raiz (a origem não anda). **Espessura %** não muda o arqueamento.
- **Fuga mínima 0 com estações abertas e fechadas:** as fechadas abrem 0,1 mm, com aviso.
- **Asa inteira regrada** sai de uma vez, sem união na raiz. **Suave:** metade espelhada e unida, com aviso do desvio dos bordos (mm) e do volume (%).
- **Conferência:** sólido válido e volume a menos de 1 % do teórico. Se falhar, a mensagem diz o painel e o motivo. Torção que achata o meio do painel é recusada.
- **Nomes das faces:** `extradorso2`, `intradorso2`, `fuga2` (2 = id da estação onde o painel termina), `ponta`, `raiz`; `E` antes do número no lado espelhado. O id não muda ao pôr ou tirar outra estação, então as referências continuam na face certa.
- **Valores calculados** (`valoresAsa`): sempre os da asa inteira, mesmo com meia asa ou deriva; sem torção nem incidência.
- **Medido no Node do computador:** contorno a no máximo 0,0006 % da corda da fórmula; volume a −0,08 % do teórico com a medida padrão do kernel (0,00005 % com integração fina: o sólido está certo, a diferença é da medida). Reconstrução inteira: ≈ 0,4–0,6 s com 3 estações e ≈ 1,0 s na elíptica de 10.
- **Limites:** Filete na ponta: o raio precisa caber na fuga (com fuga de 1,5 mm, R0,5 passa e R1 não). Mover corpo solta os nomes, como nos outros recursos.

#### Como ficou (F4, 25/12/2026): atalhos, planta ao vivo e desfazer no painel

- **Onde:** conta pura em `src/aerofolios/atalhosAsa.ts` (`scripts/teste-asa-atalhos.ts`); painel em `src/ui/painelAsa.ts`.
- **Atalhos de planta** (caixa recolhida): retangular, trapezoidal, reta + afilada, elíptica (8 a 40 estações), enflechada e delta. Escolher, ajustar as medidas e tocar em **Preencher a tabela**. Raiz e ponta continuam as mesmas estações (mesmo id, então filetes e faces nomeadas seguem), com perfil, torção, eixo e espessura; as do meio recebem o perfil da raiz e o resto em linha reta. A inclinação do diedro (raiz → ponta) fica. O atalho **desliga "Guiar por curvas"**, com aviso antes.
- **Distribuir torção** (caixa recolhida): raiz e ponta; o meio sai pela posição na envergadura. Na asa por curvas, a ponta é onde as curvas acabam.
- **Campo ligado a variável ou expressão** cujo valor vai mudar: o painel diz quais antes de aplicar.
- **Planta ao vivo** (vista de cima; de frente quando há diedro) acima dos valores calculados, desenhada das estações, sem esperar o kernel. **Índice de estações:** tocar no número rola até a caixa dela.
- **↶ / Ctrl+Z dentro do painel** desfaz passo a passo (um atalho inteiro é um passo) sem fechar o comando; depois do ✓, o comando todo é um passo só. ✕ continua descartando tudo.
- **Critérios do §10 conferidos no navegador:** 15 (filtrar → comparar → Usar), 16, 17 e 18 (STEP e STL exportados; o STL, 176.928 triângulos, abre no WJSlicer3D e no WJFlow, que só leem STL; o STEP reabre no WJCAD como um corpo).
- **19, medido no navegador do computador de teste:** asa de 3 estações 294–475 ms; elíptica de 10 estações 586–948 ms; filtrar 1.738 perfis com a CPU 4× mais lenta 0,1–3,4 ms. No tablet real não foi medido.

#### Como ficou (F3c, 25/12/2026): eixo da torção por estação

- **Campo "Eixo da torção (% da corda)"** (`eixoTorcao`), logo abaixo da Torção em cada estação. Aceita variável e equação, e anda com a estação ao reordenar.
- **Peça antiga** (sem o campo) abre com 25 e dá o mesmo sólido, também dentro de montagem e desenho.
- **Asa por curvas:** o eixo é interpolado na envergadura junto com a torção.
- **Só a torção usa o eixo.** O enflechamento em graus e os valores calculados continuam no 1/4 da corda.
- **Eixo no bordo de fuga (100 %):** o ponto parado é o fim da linha da corda, no meio da abertura da fuga.
- **Vários perfis na mesma asa** (raiz, meio e ponta), com torções e eixos diferentes: conferido no tablet simulado.

#### Como ficou (F5b-1b, 26/12/2026): diedro

- O **Diedro** fica na **1ª caixa do painel** ("Diedro e enflechamento"), e vale para a asa toda, em uma de três medidas: **Altura desde a raiz (origem) (mm)**, **Ângulo desde a raiz (origem) (°)** ou **Ângulo do painel (°)**. Positivo = diedro; negativo = anedro. Trocar a medida não muda a asa.
- **Ângulo desde a raiz:** a altura da estação é `posição × tan(ângulo)`, medida da raiz. **Ângulo do painel:** soma painel a painel, como antes.
- A estação nova e os atalhos de planta respeitam a medida escolhida (o atalho preenche em altura e converte sem mudar a forma).
- Com **linha de diedro** nas curvas (§7.4), a caixa só informa que o diedro vem da curva.

### 7.2 Corpo de revolução

Comando **Toolbox → Aeronave ▾ → Corpo aerodinâmico**, para fuselagem, nacele, carenagem, bico ou lastro.

- **Na Revolução** só entra perfil **simétrico**: o eixo é a corda, e os dois lados precisam ser espelho um do outro. Desde a F5b-1b existe a Forma Extrusão plano médio, para qualquer perfil (abaixo).
- Campos: perfil, comprimento (= corda), diâmetro máximo (= espessura; travado à proporção do perfil ou livre), ângulo (360° padrão), furo traseiro opcional.
- **Não criar motor novo:** o comando cria um esboço com a entidade `aerofolio` em modo **metade**, uma linha de construção na corda e o recurso **Revolução** existente em torno dela. Tudo fica editável.
- **Não mostrar a polar 2D como desempenho do corpo.** Ela vale para seção de asa, não para corpo de revolução. Oferecer "Abrir no WJFlow".

#### Como ficou (F5b-1, 26/12/2026)

- **Toolbox → Aeronave ▾ → Corpo aerodinâmico** (`src/aerofolios/corpo.ts`, painel em `src/ui/painelCorpo.ts`): cria o esboço com a metade do perfil, a Revolução e, com furo, outro esboço e o corte em revolução.
- **Cauda na origem, nariz em −X:** mudar a corda no esboço não tira o furo da cauda.
- **Fuga mínima 0** (perfil original): os 0,8 mm da asa mudariam o diâmetro pedido. Editável no painel do perfil, no esboço.
- **Profundidade do furo** medida da boca, onde o corpo tem o diâmetro do furo; a ponta mais fina sai, o painel diz quanto, e a boca fica com parede fina.
- **Os campos do corpo só existem na criação.** Depois do ✓ editam-se o esboço e a Revolução; o furo não se reajusta sozinho se a corda mudar.
- Campo inválido mostra o motivo e segura o ✓; ↶ volta passo a passo dentro do painel; ✕ não deixa nada na árvore.
- **Testes:** `scripts/teste-corpo-aero.ts` (motor) e `scripts/roteiro-corpo-aero.cjs` (tablet com caneta e com dedo, computador; inclui a regressão de Extrusão e Asa).

#### Como ficou (F5b-1b, 26/12/2026): Forma

- Campo **Forma**: **Revolução** (só simétricos) ou **Extrusão plano médio** (qualquer perfil). O seletor de perfis abre sem trava; perfil **arqueado abre em Extrusão**, simétrico em Revolução. Ao trocar o perfil com a Forma em Revolução, o seletor trava em simétricos.
- **Extrusão:** esboço com o perfil inteiro, visto de lado, e Extrusão simétrica (plano médio). **Largura** = largura total (metade para cada lado); nasce com a altura do perfil arredondada (mínimo 1 mm).
- **Altura** = altura total do contorno, **travada** na proporção do perfil ou **livre** (o y do perfil é escalado e o nome diz a porcentagem).
- **Bordo de fuga** 0,8 mm, editável (0 = original). Na Revolução continua 0 (os 0,8 mm mudariam o diâmetro).
- Ângulo e furo traseiro só existem na Revolução.

### 7.3 Loft com perfis

Deve funcionar com o Loft atual e esboços que usem a entidade `aerofolio`, sem guia. Com guia ou linha de centro, medir a deformação do perfil: se passar de 0,1 % da corda, avisar no painel e recomendar o recurso Asa. Melhorar aquele caminho fica fora deste pedido.

#### Como ficou (F5b-2, 27/12/2026)

- **Sem guia nem linha de centro:** o Loft usa o contorno exato do esboço. Medido com mesma família, perfis diferentes, cordas diferentes, torção de até 45°, enflechamento, perfil de arquivo e três perfis: pontas a menos de 0,001 % da corda, volume a 0,001 % da fórmula entre dois perfis, sólido válido.
- **Fuga aberta num perfil e fechada noutro** (corrigido): o sólido saía "válido" com até 99 % a menos de volume, ou o loft falhava. As fugas fechadas agora abrem 0,1 mm só para o loft, como na Asa, com aviso dizendo em quais esboços. O esboço não muda.
- **Com guia ou linha de centro:** o contorno é refeito com 48 pontos e o perfil perde o nariz e a quina da fuga. O painel avisa acima de 0,1 % da corda, com o valor, e recomenda a Asa. Na prática avisa sempre: guia reta 0,56 %; guia quebrada 1,6 %; linha de centro inclinada 7,6° 7,9 % (a seção fica normal à linha e sai do plano do esboço).
- **O que a medida conta:** a distância, nos dois sentidos, entre o perfil do esboço e a seção do sólido; com guia, também a mudança de forma das seções do meio, descontados deslocamento, giro e escala.
- **Limites:** entre três ou mais perfis a superfície é suave e pode sair das retas entre as seções. Torção de 90° ou mais entre dois perfis vizinhos dá volume errado sem aviso: use perfis intermediários.
- **Testes:** `scripts/teste-loft-perfis.ts` e `scripts/roteiro-loft-perfis.cjs` (tablet com toque).

---

### 7.4 Asa guiada por curvas

Pedido do Johann (25/12/2026): variar o perfil da raiz e o da ponta, o enflechamento e a envergadura máxima, e usar como referência uma spline ou uma sequência de linhas do esboço para fazer asas com forma diferente de linha reta na vista de cima e na vista de frente: bordo de ataque e bordo de fuga curvos (enflechamento curvo) e diedro/anedro curvo.

Como fazer (decisão da central, regra 1):

- O recurso Asa aceita, como alternativa à tabela de estações, até 3 curvas de referência de esboços da peça (spline, linhas ou arcos, abertas e contínuas): **Bordo de ataque** e **Bordo de fuga** (vista de cima, plano envergadura × corda) e **Linha de diedro** (vista de frente, envergadura × altura). Cada uma é opcional: sem a curva do bordo de fuga, a corda vem da tabela; sem a linha de diedro, vale o diedro da tabela.
- **Não** usar o Loft com guia (ele reamostra o perfil em 48 pontos e deforma os bordos). A Asa amostra as curvas e gera estações sozinha: em cada estação, corda = bordo de fuga − bordo de ataque, recuo = posição do bordo de ataque, altura = linha de diedro; mais estações onde a curva dobra mais (desvio entre painéis regrados e curva ≤ 0,05 mm; mínimo 8 estações, máximo 60).
- **Envergadura máxima** = onde as curvas acabam ou o valor digitado (o menor dos dois); as curvas são cortadas nela.
- **Perfil da raiz e perfil da ponta** (podem ser diferentes): as estações do meio recebem a interpolação das coordenadas (mesma estrutura de 61 pontos por lado), linear na envergadura; perfil por estação continua possível na tabela.
- Torção e espessura % continuam na tabela e são interpoladas.
- **Associativo:** mudar a curva no esboço atualiza a asa na reconstrução; curva removida = aviso no recurso dizendo qual.
- **Critérios de aceite novos:** asa elíptica feita por spline com volume a < 0,2 % do teórico; bordos sobre as curvas a < 0,05 mm; diedro curvo e anedro com sólido válido; 4415 na raiz → 0009 na ponta com curvas; tempo de reconstrução medido.
- **Fatias:** motor e escolha das curvas na F3b; acabamento do painel e prévia rápida na F4.

#### Como ficou (F3b, 25/12/2026)

- **Onde:** curvas → estações em `src/aerofolios/asaCurvas.ts` (puro); leitura dos esboços em `curvasDaAsa` (`regenerar.ts`); painel `src/ui/painelAsa.ts`.
- **Comando:** Toolbox → Aeronave ▾ → **Asa**; em Perfis aerodinâmicos, **Usar** cria uma asa retangular (1000 × 200) com o perfil. Duplo toque na árvore ou na vista reabre o painel. As curvas são escolhidas pela árvore (a vista não seleciona esboços em nenhum comando).
- **Um esboço por curva**, da raiz à ponta: spline, linhas, arcos, arco de elipse ou parábola. Bordos no Superior, diedro no Lateral (deriva: bordos no Frontal). Vale desenhar para +Z ou −Z; a meia asa sai no lado da curva.
- **Posição de verdade:** com o bordo de ataque, a asa fica onde a curva está, não na origem. A asa inteira exige curvas começando em Z = 0.
- **Estações:** o maior passo com a reta a até 0,045 mm das curvas, de 8 a 60; cantos e estações do meio da tabela sempre ganham uma. Passando de 60, avisa o desvio.
- **Tabela com curvas:** a primeira linha é a raiz, a última é a ponta (onde ela cair) e as do meio valem na posição digitada. Perfil, torção e espessura são interpolados.
- **Bordos que se encontram na ponta:** a asa acaba onde a corda chega a 5× a fuga mínima (ou 1 % da corda da raiz); avisa se isso tirar mais de 2 % da envergadura.
- **Torção e incidência** giram as seções: com elas, os bordos saem das curvas de propósito.
- **Curva que sumiu** (esboço excluído, suprimido ou depois da asa): aviso com o nome da curva; a tabela entra no lugar.
- **Ponta arredondada:** meia elipse do extradorso ao intradorso; soma meia espessura além da última estação. Se não fechar, fica reta com aviso.
- **Volume e massa:** a medida padrão do kernel errava até 1,1 % em perfil simétrico fino e fazia a F3a recusar uma asa toda em NACA 0009. Desde 26/12/2026 toda peça usa a medida única (§6.1), também na lista de massas da Montagem.
- **Medido no Node do computador:** elíptica por spline a −0,07 % do volume teórico, bordos a 0,043 mm das curvas, 36 estações, ≈ 1,7 s por reconstrução da asa inteira. Tempo no tablet real não medido.

---

## 8. Polares

Se a decisão 2 for aprovada:

- Portar **só a inferência** para TypeScript, em Worker: coordenadas → parâmetros CST de Kulfan (18 no total) → rede → Cl, Cd, Cm, transição e confiança.
- Gerar o arquivo de pesos com um script versionado, a partir de uma versão **fixa** do pacote Python, e incluir o texto da licença MIT.
- Carregar os pesos só ao abrir as polares e guardar para uso offline.
- Calcular no **Reynolds da minha condição de voo**, não em faixas fixas.
- Gráficos: Cl × α, Cd × α, Cl × Cd, Cm × α e Cl/Cd × α, com até 4 perfis sobrepostos e Ncrit ajustável (padrão 9).
- Valores: Cl máximo, α de estol, α de Cl = 0, melhor Cl/Cd e seu α, dCl/dα, Cm no 1/4 da corda.
- **Honestidade na tela:** etiqueta "estimado"; trecho com confiança baixa em tracejado; avisar perto do estol, em Re muito baixo e com Mach > 0,3. A referência da rede é o XFOIL, não ensaio em túnel.
- Importar polar de arquivo de texto e mostrar por cima, identificada como importada.
- XFOIL é GPL: **não** portar nem embutir.

### 8.1 Como ficou o motor (F6a, 26/12/2026; sem tela)

- **Rede:** NeuralFoil **0.3.3**, modelo `xlarge` (o padrão do pacote). As 0.4.x tinham até 2 dias na data: a carência do projeto é de 3 (regra 1.11). Trocar de versão: `ORIGEM_PESOS` em `src/aerofolios/pesosPolares.ts`, `pnpm pesos` e regerar a referência.
- **Pesos:** `pnpm pesos` (também no começo do `pnpm build`) baixa o pacote, confere o SHA-256 dele e o do arquivo montado e grava `public/polares/` (fora do git, com a licença): **280 KB**. Hash diferente = falha; sem rede e sem cache = aviso, e o app sai sem polares.
- **No aparelho:** só no primeiro pedido, guardados num cache próprio (`wjpolares`), que sobrevive às versões novas do app. O `sw.js` não mudou.
- **Uso pela tela (F6b/F6c):** `new MotorPolares()` de `src/aerofolios/polaresCliente.ts`:
  - `polar(perfil, { re, ncrit?, mach?, alfas? })` → `{ polar, resumo }`;
  - `varrer(ids do catálogo, condição, { aoLote, sinal, lote? })` → `true` completa, `false` cancelada;
  - `PesosAusentes` traz a mensagem pronta para a tela. `lerPolarTexto(texto, arquivo)` lê a polar importada, no mesmo formato.
- **Valores (`resumo`):** saem do **trecho reto** (4° de maior subida de Cl), não de Cl = 0: em perfil muito arqueado o Cl = 0 cai no estol negativo. Estol = primeiro pico seguido de queda real; sem pico até 22°, vale a regra do item seguinte. Perfil sem trecho reto subindo (60 % de espessura) volta vazio, sem inventar.
- **α de Cl = 0 no perfil simétrico (27/12/2026):** sempre 0°. Em Re baixo o Cl cruza zero mais de uma vez e aparecia −0,5° (0012 em Re 50 mil). Simétrico = curva ímpar, Cl(−α) = −Cl(α) até 10°, com 0,002 de folga.
- **dCl/dα (27/12/2026):** reta por mínimos quadrados de α de Cl = 0 até 6° acima (ou até 2° antes do pico). Antes saía dos 4° mais íngremes, que em Re baixo são o degrau da bolha laminar: o 0012 em Re 200 mil mostrava 0,151 e mostra 0,117, igual ao XFOIL.
- **Cl máximo sem pico (27/12/2026):** em Re baixo o Cl de muitos perfis nunca cai: segue subindo devagar com o ar já descolado (o XFOIL faz o mesmo). O maior valor lido **não** é usado. Critério, do lado seguro (`noLimite`):
  1. **patamar** (`patamar`): primeiro ângulo, a partir de α de Cl = 0 + 6°, em que o Cl sobe nos 2° seguintes menos de **20 %** do que a reta da curva subiria; ele também vale como α de estol;
  2. sem patamar até **12°**: o Cl em 12° e estol vazio. Sem pico, nunca se conta com Cl acima de 12°.
  - NACA 4415 em Re 50 mil: era "≥ 1,06 a 22°", passou a "≈ 0,80 a 11,5° (patamar)"; o XFOIL dá 0,82 a 10,5° e 0,87 a 14°. A missão, a Aeronave e o assistente usam o mesmo valor. O aviso do assistente agora diz que a área **pode faltar**.
  - Custo: em perfil muito espesso (21 % ou mais) com Re de 200 mil a 1 milhão, de topo chato, o valor sai até cerca de 10 % abaixo do XFOIL.
  - Aeronave já criada guarda o Cl máximo do dia em que foi dimensionada; recalcular pelo assistente traz o novo.
- **α é medido da corda do app** (a da Asa). Polar publicada costuma usar o eixo do arquivo, que pode estar girado (AG36: 1,4°): ao sobrepor uma importada, a F6b deve considerar `perfil.transformacao.angulo`.
- **Confiança baixa** = abaixo de 0,9; **Reynolds muito baixo** = abaixo de 50.000 (escolhas da sessão, constantes em `src/aerofolios/polar.ts`).
- **Critério 12, medido:** 9 contornos × 6 condições × 7 ângulos (378 casos) contra o Python original: erro máximo **5 × 10⁻⁸** no Cl e 5 × 10⁻⁹ nos demais (é o arredondamento da tabela). Tabela em `scripts/referencia-polares.json`, gerada por `scripts/gerar-referencia-polares.py`.
- **Varredura medida** (1.650 perfis, 35 ângulos, no computador da sessão): **6 s** no Node; **14 s** no Chromium, incluindo gerar os NACA pela fórmula. No tablet não foi medida.
- **Conferido fora do repositório** com 2.075 perfis reais: nenhum erro; 53 sem estol até 22° e 36 sem Cl = 0 a partir de −12°.

### 8.2 Como ficou a tela (F6b, 26/12/2026)

- **Onde:** no detalhe do seletor de perfis, abaixo das grandezas: **Polares** (etiqueta "estimado") → **Ver polares (Cl, Cd, Cm)**. Os pesos só são baixados nesse toque; aberto uma vez, continua aberto e acompanha o perfil marcado enquanto a página está aberta.
- **Condição:** Re e Mach saem da "Condição de voo" do seletor; **Ncrit** (padrão 9, guardado no aparelho) fica junto dos gráficos. O cálculo é no Worker, com 0,2 s de espera a cada mudança.
- **Gráficos** (SVG próprio, sem dependência): Cl × α, Cd × α, Cl × Cd, Cm × α e Cl/Cd × α. Toque (ou mouse) lê os valores; no Cl × Cd vale o ponto mais próximo. Confiança baixa em tracejado. Nos eixos de Cd o teto é o maior Cd com |α| ≤ 12° (o pós-estol sai pela borda).
- **Até 4 perfis:** o marcado e os da comparação. A cor é do perfil (tirar um não repinta os outros); paleta conferida para daltonismo.
- **Tabela de valores:** uma coluna por curva. "≥" no Cl máximo = o estol não apareceu na faixa; "—" = não saiu.
- **Importar polar** (texto do XFOIL/XFLR5 ou CSV): vai para o perfil marcado, desenhada com pontos e marcada "(importada)", até 4 por perfil. **Vale só enquanto a página está aberta** (não é guardada).
- **α da importada:** `α da corda = α do arquivo − transformacao.angulo` (ângulo anti-horário da corda no arquivo), conferido em teste com um perfil girado. Para o AG36 (ângulo negativo) isso soma cerca de 1,4°. A tela diz quanto ajustou.
- **Avisos:** os da polar calculada (Re baixo, Mach > 0,3, estol, confiança, forma aproximada), os do arquivo importado e Re do arquivo diferente em mais de 10 %.
- **Sem pesos ou sem internet no 1º uso:** a mensagem aparece no lugar dos gráficos, com "Tentar de novo". Fechar o seletor encerra o Worker.
- **Fica para a F6c:** ordenar e filtrar pelos valores das polares.

---

## 9. Entrega D: Assistente de veículo

Dentro da **Aeronave, na Peça** ([aeronave.md](aeronave.md) §8, decisão do Johann em 26/12/2026; antes previsto na Montagem), comando **Assistente de aeronave**. Primeira versão: **aeromodelo convencional** (asa + fuselagem + estabilizador + deriva).

**Entradas:** massa total estimada, velocidade de cruzeiro, velocidade de estol desejada, envergadura máxima, altitude e perfis (sugeridos e trocáveis).

**Saída:** as partes da Aeronave na mesma Peça, cada uma um recurso editável, já posicionadas. Alterar uma parte não pode exigir refazer o assistente.

**Cálculos** (motor puro, com unidade em tudo e as hipóteses à vista):

| Grandeza | Expressão |
|---|---|
| Área pela velocidade de estol | S = 2W / (ρ · V_estol² · CL_máx), com CL_máx ≈ 0,9 · Cl_máx do perfil |
| CL de cruzeiro | CL = 2W / (ρ · V² · S) |
| Inclinação da asa finita (por rad) | a = 2π·AR / (2 + √(AR² + 4)) |
| Arrasto induzido | CDi = CL² / (π · e · AR), e ≈ 0,8 editável |
| Volume de cauda horizontal | V_h = S_h · l_h / (S · c̄), inicial 0,5 |
| Volume de cauda vertical | V_v = S_v · l_v / (S · b), inicial 0,04 |
| Ponto neutro (fração de c̄) | h_n ≈ h_ca + η · V_h · (a_h / a_w) · (1 − dε/dα), com dε/dα ≈ 2·a_w / (π·AR) e η ≈ 0,9 |
| Margem estática | (x_n − x_CG) / c̄; faixa inicial de 5 a 15 % |

- Mostrar na vista: centro de massa (o da Peça + massas pontuais que eu informar, como bateria e motor), ponto neutro, corda média e margem estática, com aviso se estiver instável.
- Rótulo fixo: **"Pré-dimensionamento. Não substitui ensaio nem verificação estrutural."**
- Usar o app só para aeromodelo, drone e estudo; nada de aeronave tripulada.

### 9.1 Como ficou o motor (F7, 26/12/2026; sem tela)

`src/aeronave/assistente.ts`, puro (sem DOM nem kernel). Teste: `scripts/teste-assistente.ts`.

**API para a F8**
- `entradasIniciais()` e `CAMPOS_ASSISTENTE`: rótulo, unidade, valor inicial e limites de cada campo. `validarEntradas(e)` devolve uma mensagem por campo, ou null.
- `dimensionarComPolares(e, polarDe)`: `polarDe = (perfil, c) => motorPolares.polar(perfil, c)`. Pede a polar no Reynolds do estol e repete até a corda assentar (2 polares nos exemplos). `dimensionar(e, polar)` é o mesmo com a polar já pronta.
- A resposta é `{ ok: true, partes, numeros, avisos, hipoteses, cg, instavel, condicao }` ou `{ ok: false, erros }`, com o motivo no campo que resolve. As partes saem sem `id` nem `aeronave`, como em `partesDoModelo`.
- `analisar(partes, condicao, cg?)`: os mesmos números lidos das partes **como estão agora**. É o que a tela chama depois de cada edição, sem refazer o assistente. O Cl máximo guardado em `condicao` é o do Reynolds do dimensionamento: mudou muito a corda ou o perfil, pedir outra polar.
- `centroDeMassa(itens)`: soma a Peça e as massas pontuais (kg, x em mm). `GRANDEZAS`: rótulo e unidade de cada número. `ROTULO_ASSISTENTE` e `USO_ASSISTENTE`: textos fixos.
- `conferirPelaMalha(partes, condicao)`: fórmulas ao lado da malha de vórtices; centenas de ms, chamar em Worker.

**Como dimensiona**
- Área pelo estol. Envergadura = √(alongamento desejado × área), até a máxima, em mm inteiros. Cauda pelos volumes pedidos, com o braço de 3 cordas médias de `modelos.ts`.
- Vh inicial 0,5 e **Vv 0,04** (§9). Fora do assistente, a Aeronave continua com Vv 0,035: **trocar o tipo de cauda depois volta para 0,50 e 0,035**.
- Sem centro de massa informado, `cg` = "recomendado": o x onde ele deve ficar para a margem desejada (10 %), com a faixa de 5 a 15 %. A margem mostrada nesse caso é a meta, não uma medida.
- Margem ≤ 0 = instável, com quantos mm e até onde levar a massa.
- Recusas: campo vazio ou fora do limite (massa até 25 kg), estol ≥ cruzeiro, envergadura pequena demais (com três saídas calculadas), área fora de 2 a 500 dm², perfil sem Cl máximo ou sem polar, falta de asa, estabilizador ou deriva, asa guiada por curvas.
- **Escolhas da sessão, sem fonte:** alongamento desejado 6 (o da missão), afilamento 0,6, recusa abaixo de alongamento 3 e aviso abaixo de 4,5, margem desejada 10 %, incidência 0.

**Exemplo passo a passo** (critério 13; calculado à parte e escrito no teste): 1,5 kg, cruzeiro 15 m/s, estol 9 m/s, 20 °C ao nível do mar, Cl máximo do perfil 1,4.

| Passo | Conta | Valor |
|---|---|---|
| Ar e peso | ρ = p/(R·T); W = 1,5 · 9,80665 | 1,2041 kg/m³; 14,710 N |
| CL máximo da asa | 0,9 · 1,4 | 1,26 |
| Área | 2 · 14,710 / (1,2041 · 9² · 1,26) | 23,94 dm² |
| Envergadura | √(6 · 0,2394) = 1,1985 m, em mm inteiros | 1.198 mm; alongamento 5,995 |
| Cordas | raiz 2S/(b · 1,6); ponta 0,6 · raiz; média aerodinâmica | 249,8; 149,9; 204,0 mm |
| CL de cruzeiro | 1,26 · (9/15)² | 0,4536 |
| CD induzido | 0,4536² / (π · 0,8 · 5,995) | 0,01366 (0,443 N) |
| Inclinações | asa (5,995) e estabilizador (4) | 4,527 e 3,883 /rad |
| Deflexão na cauda | 2 · 4,527 / (π · 5,995) | 0,4808 |
| Ponto neutro | 0,25 + 0,9 · 0,5 · (3,883/4,527) · (1 − 0,4808) | 45,04 % da corda; x = 102,9 mm |
| Centro de massa a 10 % | 102,9 − 0,10 · 204,0 | x = 82,5 mm (72,3 a 92,7) |

**Fórmulas × malha de vórtices** (asa e estabilizador, sem fuselagem, η = 1 e e = 1 nas duas):

| | Alongamento 6 | Alongamento 10 |
|---|---|---|
| Inclinação da asa (/rad) | 4,53 × 4,29 (+5,5 %) | 5,15 × 4,94 (+4,2 %) |
| CD induzido | 0,01092 × 0,01098 (−0,5 %) | 0,00655 × 0,00665 (−1,5 %) |
| Ponto neutro (% da corda) | 47,3 × 44,9 (**2,4 mais atrás**) | 50,3 × 45,9 (**4,5 mais atrás**) |

- **A fórmula do ponto neutro é otimista** nesses alongamentos: mostra margem maior que a da malha. Com alongamento 3,2 o sinal inverte (a malha dá 2,3 % mais atrás).
- Cerca de um terço a dois terços da diferença vem de a fórmula dividir só pela inclinação da asa. Com a do conjunto (asa + cauda), dá 45,7 % e 48,4 %.
- **Recomendação:** manter as fórmulas para a conta ao vivo e, na F8, mostrar também o ponto neutro da malha (em Worker) e usar o **mais à frente dos dois** na margem. A malha não vê fuselagem nem hélice, que levam o ponto neutro ainda mais à frente. Por ora o aviso está nas hipóteses.

**No kernel** (prova avulsa, não versionada): 5 aeromodelos de 0,3 a 20 kg, todos com sólido válido e união para exportar. Em 3 deles a **carenagem do estabilizador foi recusada** com aviso (a ponta da fuselagem de fábrica é fina) e a peça sai sem ela. Engrossar a ponta de 18 para 22, 26 ou 32 % não resolveu em geral: a falha muda de caso. **Corrigido em 27/12/2026:** faltava comprimento atrás da fuga, não espessura; os 5 saem com carenagem (`aeronave.md`, A6).

**Depois, se eu pedir:** asa voadora, planador, VTOL, hidrofólio, aerofólio de carro, hélice por estações, longarinas, nervuras, alívio interno e encaixes entre partes da asa para a mesa da impressora. Registrar como ⏸, não implementar.

### 9.2 Como ficou a tela (F8, 27/12/2026)

- **Onde:** painel da Aeronave (Toolbox → Aeronave), caixa **Assistente** → **Assistente de aeronave…**. A janela (`src/ui/assistenteAeronave.ts`) tem entradas à esquerda e resultado à direita; no celular, uma coluna. "Mais opções" guarda os campos avançados. Os dois perfis abrem no seletor (o da cauda, só simétricos).
- **Calcular:** erro no próprio campo. A polar e a conferência pela malha de vórtices rodam em Worker, sem travar a tela. Mexer em um campo desliga **Criar** até calcular de novo.
- **Resultado:** cartões (área, envergadura, estol, centro de massa, margem, ponto neutro pela fórmula e pela malha, cauda), avisos, todos os números e hipóteses, com o rótulo fixo do §9. A margem usa o ponto neutro **mais à frente dos dois** (§9.1).
- **Criar as partes / Trocar as partes:** com partes na Aeronave pede confirmação, e as massas informadas ficam. Um ↶ depois do ✓ desfaz o que o painel fez.
- **Pré-dimensionamento no painel** (`src/ui/previsAeronave.ts`): os números saem das partes como estão agora e acompanham cada edição, sem refazer o assistente; mudou muito o Reynolds ou o perfil, pede outra polar. Nas vistas de cima e de lado, ponto neutro (**PN**), centro de massa (**CM**) e a corda média.
- **Massas:** "+ Massa" (nome, g, x em mm) e "+ Massa da Peça" (volume × densidade do material, um ponto no centro). A massa da Peça leva embaixo **"Estimativa, não é peso medido"** e a origem da conta; sem material, **1 g/cm³ e corpo maciço** (13 kg no exemplo, que tem 1,5 kg de massa em voo). Digitar outro valor tira o aviso. Sem massa informada, o x mostrado é onde o centro deve ficar.
- **Guardado no grupo** (`src/aeronave/dadosAssistente.ts`): os campos, a condição, a polar usada e as massas; a janela reabre preenchida.
- **Testes:** `scripts/teste-assistente.ts` e `scripts/roteiro-assistente-aeronave.cjs` (tablet, celular e computador). Falta o Johann experimentar no aparelho.

---

## 10. Critérios de aceite

**Motor (Node, dentro do `pnpm teste`):**

1. NACA 0012: espessura 12,0 % em ≈ 30 % da corda; simétrico = sim.
2. NACA 2412: arqueamento 2,0 % em 40 %; simétrico = não.
3. O mesmo perfil em Selig e em Lednicer dá as mesmas grandezas.
4. Um simétrico com coordenadas arredondadas em 4 casas continua simétrico.
5. Arquivos ruins (vazio, cruzado, 3 pontos, texto) geram erro claro, sem travar.
6. Pontos do contorno no kernel a menos de 0,01 % da corda da curva teórica do NACA.
7. Asa trapezoidal e asa com quebra de planta: volume a menos de 0,2 % do teórico, sólido válido, bordos no lugar.
8. Asa com perfis diferentes, torção, diedro e bordo de fuga mínimo: sólido válido e espessura do bordo de fuga medida no sólido.
9. (F5) Revolução do 0012: volume a menos de 0,2 % da integral π∫y²dx; tangente a 90° ± 0,5° no nariz.
10. (F5) Corpo de revolução recusa o 2412 com mensagem que explica o motivo.
11. Área, corda média e alongamento conferidos com asa retangular e trapezoidal feitas à mão.
12. Polares: diferença desprezível contra valores gerados pelo pacote Python original, em pelo menos 5 perfis × 3 Reynolds × 5 ângulos, gravados como referência.
13. Ponto neutro e margem estática conferidos com um exemplo resolvido passo a passo no documento.
14. Salvar, fechar e reabrir sem o catálogo importado: a peça regenera igual. Arquivos antigos abrem sem mudança.

**Interface (Playwright, tablet 1280×800 com toque; conferir também computador e celular):**

15. Filtrar → comparar → Usar → asa pronta, sem teclado físico.
16. Editar corda e trocar perfil com duplo toque; desfazer e refazer.
17. Filete numa aresta da asa continua no lugar depois de mudar a corda.
18. Asa exporta STEP e STL e abre no WJSlicer3D e no WJFlow.
19. Medir e registrar no PR: tempo de reconstrução de uma asa de 3 estações e de uma elíptica de 10, e tempo de filtragem do catálogo inteiro.

---

## 11. Fatias (em sequência; Johann, 25/12/2026: trilha B, já)

| Fatia | Conteúdo | Modelo | Depende de |
|---|---|---|---|
| **F1** ✅ | Motor `src/aerofolios/` (§4): leitura, NACA 4/5, grandezas, simétrico, importação `.zip`, testes | Opus | — |
| **F2** ✅ | Seletor (§5), sem polares; importar catálogo; exportar `.dat` | Sonnet | F1 |
| **F3a** ✅ | Recurso `asa` por tabela no kernel (§7.1), nomes de faces, valores calculados, testes (critérios 6, 7, 8, 11 e 14); sem interface | Opus | F1 |
| **F3b** ✅ | Asa guiada por curvas (motor, §7.4), ponta arredondada, painel mínimo e tablet | Opus | F3a |
| **F3c** ✅ | Eixo da torção por estação (§7.1) e roteiro do tablet com 3 perfis na mesma asa | Opus | F3b |
| **F4** ✅ | **Distribuir torção** (§7.1): ângulo da raiz e da ponta, estações do meio pela posição na envergadura, editáveis depois; acabamento do painel da Asa (o painel simples e a escolha das curvas saíram na F3b), atalhos de planta, prévia rápida, roteiro no tablet | Sonnet | F2, F3c |
| — | **Lacuna 1 (Definir totalmente, Opus)**, sem pausa para teste | Opus | F4 |
| **F5a-1** ✅ | Entidade `aerofolio` no esboço (§6): motor, sem tela (§6.1) | Opus | F2 **e lacuna 1 publicada** (as duas mexem no esboço) |
| **Medida** ✅ | Medida única de volume, massa, centro e inércia com faces curvas (§6.1) | Opus | F5a-1 |
| **F5a-2** ✅ | Tela do perfil no esboço: criar, opções e teste no tablet | Opus | medida de volume |
| **F5b-1** ✅ | Corpo de revolução (§7.2) | Opus | F5a-2 |
| **F5b-1b** ✅ | Forma Extrusão plano médio no Corpo e três medidas de diedro na Asa (§7.1 e §7.2) | Sonnet | F5b-1 |
| **F6a** ✅ | Motor das polares (§8.1): pesos no build, rede em Worker, valores derivados, varredura e leitor de texto; sem tela | Opus | F2 |
| **F6b** ✅ | Tela das polares (§8.2): gráficos, valores, avisos, importar polar | Sonnet | F6a |
| **F6c** | Escolha do perfil pela missão: filtros e ordenação que dependem das polares: [perfil-por-missao.md](perfil-por-missao.md) | Opus | F6a |
| **F5b-2** ✅ | Loft com perfis (§7.3) | Opus | F5a-2 |
| **F7** ✅ | Motor do assistente (§9.1), com testes; sem tela | Opus | F4, F6a |
| **F8** ✅ | Interface do assistente dentro da Aeronave, na Peça (§9.2) | Sonnet | F7 |

Ordem do que falta (central, 26/12/2026): F6c (F6a, F6b, F5b-2, F7 e F8 prontas).

As fatias mexem em `src/model.ts`, `src/main.ts` e `src/kernel/regenerar.ts`: nunca em paralelo entre si.
Cada fatia é publicada sozinha. Em todas: atualizar este arquivo, a skill `wjpromaster-mapa` e, se houver decisão do Johann, `regras/wjcad.md`.

## 12. Fora do escopo

- Raspar ou copiar o airfoiltools.com
- Embutir o banco da UIUC no repositório sem minha autorização
- Portar XFOIL
- CFD novo (é papel do WJFlow)
- Usar estas polares para pás de turbina ou compressor (cascata e Mach alto: não valem)
- Cálculo estrutural
- Refazer o Loft com guias

---

## 13. Malha de vórtices (V1, 26/12/2026)

Nível 1 do plano do WJFlow (`docs/global/wjflow.md` §9). Motor puro em `src/aerofolios/vortices.ts`, sem dependência nova; a tela está na §13.1. Teste: `scripts/teste-vortices.ts`.

- **Método:** anéis de vórtice, frente a 1/4 do painel e ponto de controle a 3/4; esteira reta na direção do ar a partir da fuga; sistema linear próprio (LU). Anéis em vez de ferraduras: os lados acompanham torção, incidência e diedro. A linha média do perfil entra na inclinação da normal.
- **Eixos:** os da peça (§7.1): x para a fuga, y para cima, z na envergadura, mm. Ângulo positivo = nariz para cima, ar em (cos α, sen α, 0). Cm positivo = nariz para cima.
- **API:** `superficieDaAsa(asa, guiada?)` (estações, torção com eixo, incidência, deriva e linha média do recurso Asa) → `malhaVortices({ superficies, simetria, mach, referencia… })` → `resolverVortices(malha, alfa)`. A malha serve para todos os ângulos.
- **Saídas:** CL, CDi (Trefftz) com conferência pela força nos painéis, Cm, CLα e Cmα por radiano, ponto neutro, fator de Oswald, valores por superfície, por faixa (cl, carga, ângulo induzido) e por painel (força, ΔCp).
- **Várias superfícies** na mesma conta, cada uma com `origem` (asa + estabilizador). Com `simetria`, desenha-se só um lado de z = 0 e o resultado é o da aeronave inteira; a deriva no plano fica de fora (não recebe carga sem vento lateral).
- **Malha de fábrica:** 6 na corda, 20 na envergadura; cosseno na envergadura, uniforme na corda. Limite de 3.000 painéis.
- **Mach:** Prandtl-Glauert, até 0,7.

**Validação** (erro medido):

| Caso | Resultado |
|---|---|
| Asa elíptica, CDi = CL²/(π·AR) | +0,1 %; e = 0,999 |
| Asa elíptica AR 8, CLα × Helmbold | −2,4 % |
| Asa retangular, CLα × linha sustentadora (Glauert) | −8,4 % (AR 5), −4,2 % (10), −2,0 % (20), −0,8 % (50) |
| Asa retangular, CLα × Helmbold | −7,1 % (AR 5), −6,1 % (10), −4,5 % (20), −2,6 % (50) |
| Asa retangular, e × linha sustentadora | +2,7 % (AR 5) a +5,3 % (AR 50); não converge, a ponta não é linha |
| Asa esbelta (Jones, NACA 835), CLα = π·AR/2 | −0,01 % (retangular), −1,4 % (delta) |
| Bertin: 45°, AR 5, 1 × 4 painéis, CLα = 3,443/rad ¹ | +0,03 % |
| Warren 12 (Mason, cap. 6), CLα = 2,743 e Cmα = −3,10 ¹ | +0,2 % e −0,05 % |
| NACA 2412, ângulo de sustentação nula (perfil fino: −2,077°) | −2,078° pela fórmula da linha média; −2,114° pelos pontos do perfil |
| Ponto neutro, asa reta AR 20 | 24,7 % da corda |
| Deflexão muito atrás da asa elíptica, 2·CLα/(π·AR) | +1,5 % |
| Força nos painéis × Trefftz, CL | até 0,1 % |
| Força nos painéis × Trefftz, CDi | elíptica −1 %; flecha de 45° −12,6 % (4 × 16) e −4,6 % (16 × 64) |
| Malha de fábrica × 16 × 80 (retangular AR 8) | 0,03 % |

¹ Os livros não abriram na sessão: os valores foram confirmados só em fontes que os citam, e a planta da Warren 12 (raiz 1,5, ponta 0,5, meia envergadura √2, ataque a 53,54°) veio de memória, não da fonte. Conferir no original quando possível.

**Tempo** no Node do computador de teste, um ângulo com derivadas e simetria: 200 painéis 18 ms, 500 ≈ 130 ms, 1.000 ≈ 0,7 s. Não medido no tablet; na tela, rodar em Worker.

**Limites:**
- Não vê separação, estol, espessura do perfil nem viscosidade: não há CL máximo nem arrasto de perfil (este depende das polares, F6a).
- A esteira é reta: sem enrolamento. Sem fuselagem, flapes, vento lateral nem rotação.
- Usar o CDi de Trefftz; o da força nos painéis converge devagar com flecha. O CDi por superfície só existe pela força.
- Esteira que passa rente a outra superfície é amortecida por um núcleo de 1/4 da largura da faixa.
- Asa elíptica: a última estação precisa de corda maior que 0.

### 13.1 Como ficou a tela (26/12/2026)

- **Onde:** janela "Sustentação e arrasto" (`src/ui/malhaVortices.ts`), aberta pelo botão **Sustentação e arrasto…** do painel da Asa (caixa "Planta e valores calculados"; vale a asa em edição) e da **Toolbox** (abre na asa selecionada na árvore; senão, na primeira asa). Entram as asas ativas (até a barra de retrocesso, sem as suprimidas); nas guiadas por curvas, `src/aerofolios/asasDaPeca.ts` lê os esboços e monta as estações. Texto fixo das hipóteses: ar seco, momento em 1/4 da corda média, meia asa soma o outro lado, curva de −4° a 12°, winglet e superfícies móveis fora da conta.
- **Entradas:** asa principal (referência) e as outras marcadas (as da mesma aeronave já vêm marcadas); ângulo de ataque **ou** CL desejado (o ângulo é calculado); velocidade (m/s, com km/h ao lado), altitude e **temperatura** (°C, 20 de início, de −60 a 60; 27/12/2026); malha Normal (6 × 20) ou Fina (12 × 40). Na Normal, superfície com arqueamento de **3 % ou mais** usa 12 na corda (27/12/2026): o Cm do 4412 passa de −0,1019 para −0,1040 (perfil fino: −0,1062). Ponto e curva no Node: asa sozinha de 0,1 para 0,35 s; com estabilizador, de 0,37 para 0,85 s. Meia asa na peça: "Somar o outro lado" (marcada).
- **Saídas:** CL, sustentação em N e kgf, CDi e arrasto induzido em N, Cm (e N·m, em torno de 1/4 da corda média), Oswald, ponto neutro (mm e % da corda média), CL e Cm por grau, CL e Cm por superfície, **densidade do ar usada** (kg/m³: pressão da altitude e temperatura digitada; a 35 °C a força sai 4,9 % menor que a 20 °C, e os coeficientes não mudam); carga (cl·c/c̄, com a elíptica de mesma sustentação) e cl ao longo da envergadura; CL × α, CL × CDi e Cm × α. Toque lê os gráficos.
- **Conta:** no Worker (`src/aerofolios/vorticesWorker.ts`); o ponto pedido aparece primeiro, depois a curva de −4° a 12° de 2 em 2 (**de 4 em 4 acima de 800 painéis**). Mudar uma entrada ou tocar em Cancelar encerra o Worker.
- **Posição na aeronave:** vale o deslocamento da pose; giro 90° = deriva; os outros giros (cauda em V) entram desde 27/12/2026 (§13.2). Deriva no plano de simetria fica de fora, com aviso.
- **Não entram (com aviso na tela):** winglet e deflexão das superfícies de comando. Asa guiada sem nenhuma curva escolhida vale pela tabela; curva inválida (fechada, ramificada) recusa a conta com o motivo.
- **Aviso fixo** com os limites do método em linguagem simples.
- **Tempo** no Chromium do computador de teste (não medido no tablet): asa de fábrica, ponto e 9 ângulos, 0,1 a 0,2 s; três superfícies em malha fina (1.440 painéis), modo CL, 21 s.
- **Testes:** `scripts/teste-tela-vortices.ts` (contra o motor direto e asas da peça), `scripts/roteiro-vortices-tela.cjs` (janela no tablet, celular, computador) e `scripts/roteiro-vortices-botao.cjs` (botão e Toolbox no tablet).

### 13.2 Giro em torno do eixo da fuselagem: cauda em V (27/12/2026)

- **Motor:** `giro` em `SuperficieVortices`, com o sinal da `Pose` da Aeronave (`aplicarPose`): +z sobe para +y; 35 = meia cauda em V, −35 = V invertido, 90 = deriva (soma com `vertical`). Gira em torno do eixo x da peça e só depois soma `origem`. Múltiplos de 90° são exatos.
- **Sem giro nada mudou:** 7 configurações em 2 ângulos (malha e todos os resultados) saíram idênticas às do motor anterior, dígito por dígito; 5 valores ficaram guardados no teste.
- **Raiz no plano de simetria:** incidência e torção tirariam a raiz inclinada do plano (fresta ou cruzamento entre as metades). Ela é levada até o plano pela própria superfície. A fuselagem continua fora da conta.
- **Referência** quando o V é a superfície principal: área e corda da própria superfície (sem projetar), envergadura de ponta a ponta em z. Na tela, a posição na envergadura é a distância ao plano de simetria.
- **Recusados com o motivo:** asa inteira girada (um lado sobe, o outro desce) e os dois lados do V como partes separadas (a simetria somaria em dobro).

| Prova exata (a menos do arredondamento) | |
|---|---|
| Giro 0 e 360 = deitada; giro 90 = deriva; deriva com −90 = deitada | igual |
| Pontos e normais = `aplicarPose` da Aeronave; normal da placa = (0, cos θ, −sen θ) | 1e-9 mm; 1e-12 |
| V de placa a 20°, 35° e 50° = asa com diedro igual, que o motor já calculava | 1e-9 |
| V invertido com ângulo ou incidência trocados: CL trocado | 1e-9; 1e-12 |
| θ de um lado e −θ do outro em voo reto: força lateral total zero | 1e-9 da de cada metade |
| **Uma** superfície inclinada, sem a outra metade: CLα = cos² θ × a deitada (α perto de 0) | 0,001 % |

| Só tendência ou aproximação | Medido |
|---|---|
| **V isolado**, CLα ÷ (cos² θ × a deitada), em 20° / 35° / 50° | alongamento 4: +1,9 / +6,4 / +16,2 %; 10: +0,9 / +3,1 / +7,8 %; 40: +0,2 / +0,6 / +1,6 % |
| θ e −θ como duas superfícies × a metade com simetria (núcleo entre superfícies diferentes, a 20 mm do plano) | CL até 0,01 %, CDi 0,1 % |
| Incidência i no V × ângulo de ataque i/cos θ (35°, 3°) | +1,8 % |

No V as duas metades se influenciam: cos² sozinho subestima a sustentação, mais em cauda curta e muito inclinada. Não há comparação com ensaio de cauda em V. Mutações que o teste derruba: sinal do giro trocado e raiz sem o ajuste ao plano.
