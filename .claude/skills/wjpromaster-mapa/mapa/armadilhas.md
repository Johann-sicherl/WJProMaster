# Mapa — armadilhas já conhecidas

> Parte do mapa do código; o índice é `../SKILL.md`. Armadilha nova entra aqui.

- Página nova: entrada em `vite.config.ts` (`rollupOptions.input`), em `PAGINAS` do `public/sw.js` e caixa em `src/inicio/inicio.ts`.
- Erro do OpenCascade = `WebAssembly.Exception` sem texto: traduzir e marcar a feature com erro, sem parar as outras.
- Sólidos grandes: listar faces/arestas com `listarTopo` (linear), não `forma.faces/edges` do replicad (quadrático).
- Conteúdo importado > 1 MB vai ao kernel uma vez (`PREFIXO_ENVIADO`); fora das fotografias do desfazer.
- Y para cima (Frontal = XY, Superior = XZ, Lateral = YZ); arquivos até a versão 2 são migrados em `validarDocumento`.
- Chaves `jlscad:` (localStorage) e cache `jlscad-` não mudam de nome. Versão do cache do `sw.js` não se edita à mão.
- Autosave por janela: `chave@<id>` (id em `window.name`) + a chave comum usada para passar documento entre apps (`#abrir-autosave`).
- COOP `same-origin` quebra o login do Google: usar `same-origin-allow-popups` quando for para o Cloudflare.
- Elemento com o atributo `hidden` e `display` próprio no CSS continua visível (e pode tapar toques): acrescentar `.classe[hidden] { display: none; }`.
- Malha do WJCAD (`ultimaMalha`) tem cada face B-Rep triangulada à parte (vértices repetidos nas bordas): soldar antes de cortar/encadear (o WJSlicer3D passa pelo leitor de STL).
- Comando novo: o recurso entra no documento antes do painel; a fotografia do ✕ (`abrirComando`) é o documento **sem** ele (senão cancelar deixa o recurso com erro).
- Selos de relação (H, V…) ficam no meio da linha e roubavam o toque da Cota: só aceitam toque em Selecionar/Exibir relações.
- `direction: rtl` para "rolar" texto à direita embaralha símbolos e unidade (bidi): usar flex com `justify-content: flex-end` e `overflow: hidden`.
- Cota de distância entre linhas não tem sinal: um salto grande de outra cota pode "espelhar" a espessura (perfil do Johann 80 → 30). Mudar cota sempre por `aplicarValorGradual` (2ª tentativa fina se cruzar), nunca `valor = x` + um `resolver`.
- Sólido vindo de STL: **simplificar pode abrir a malha** (sólido inválido: booleanas perdem material sem erro). Para cortar, forma exata; o kernel avisa no recurso. Funções por face em peças de milhares de faces: nada de `f.center` (integra a superfície) nem laço face × face — indexar por plano (`facesRecurso.ts`).
- Nunca o nome de produto de terceiros na interface; o fluxo segue o CAD de referência, os nomes são nossos.
