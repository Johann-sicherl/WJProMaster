# Regras — WJGoldDiamond

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).

## 7. Outras faces — WJGoldDiamond

- **WJGoldDiamond** (07/11/2026): face de **modelagem 3D de joias** (nome do Johann). Construtores
  paramétricos no mesmo kernel do WJCAD: aro por tamanho (BR/ISO/EUA), perfis e afunilado, cabeça
  "gema primeiro" (garras ou inglesa), pavé (graduado, fileiras, eternidade, contas ou trilho),
  gravação interna/externa, torção, facetado/frisos, ocar, contração e canais de fundição, ficha
  técnica e preço. Booleanas sempre conferidas pelo volume (`segura`). Arquivo `.wjgd`, pasta "Joias".
  Detalhes e roteiro (J8: escultura, halo, brinco/pingente) em `docs/global/wjgolddiamond.md`.
  08/11/2026 (J7, pedido do Johann: "modelar o anel do jeito que eu preciso", não só predefinições):
  **ornamentos desenhados com o esboço do WJCAD** viram fios envolvidos no aro (Ø e altura por fio,
  simetria, pontos = bolinha ou pedrinha em inglesa), ponta da garra (bolinha/alongada/dupla) e aro dividido.
  08/11/2026 (J8, pedido do Johann): **escultura livre em malha** unida à joia (pincéis com a caneta, dedo
  navega; peso e STL pela união de malhas `manifold-3d`).
  21/11/2026 (J9a, pedido do Johann: modelar a partir de uma foto o anel "ANEL AMOR"): **gemas livres** (qualquer
  lapidação num ponto livre, girada/inclinada, garras próprias com V nas pontas da navete ou inglesa, simetria por
  gema, posicionar tocando na vista) e o modelo **"Anel folhas com oval"** (BR 10, 9 gemas, ~3 g em ouro 750).
  25/11/2026 (J9b, mesmo pedido: anel igual ao da foto, pronto para resina e fundição, tudo em parâmetros): **foto de
  referência guardada só no `.wjgd`** (nunca sai do aparelho), vista fixa com escala pela medida ou **câmera alinhada**
  por pares de pontos; a **perspectiva só existe no modo "Ver pela câmera da foto"** (fora dele a vista continua
  ortográfica); **fios avançados**, **folhas paramétricas** e **concordância** que só acrescenta metal nas junções.
