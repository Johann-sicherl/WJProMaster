# Fontes da base de componentes de aeromodelo

Levantamento de 27/12/2026 para o pedido em `pedidos/base-componentes-aeromodelo.md`. Nada foi preenchido na base.

## 0. Como ler (limite desta pesquisa)

- **Nenhuma página foi lida direto.** A rede da nuvem recusou todos os hosts testados (403 do proxy), e a ferramenta
  de leitura de páginas também falhou (`ENOTFOUND`). Tudo abaixo vem de **resultados de busca** (títulos, links e o
  resumo que a busca devolve). Trechos entre aspas são os do resumo da busca, não conferidos na página.
- **[B]** = visto em resultado de busca · **[NC]** = não confirmado · **[I]** = inferência · **[O]** = opinião.
- Antes de cadastrar um valor, abrir a ficha no aparelho e conferir. Nenhum número de resultado de busca entra na base.
- "Exige login" não pôde ser testado em nenhuma fonte.

Hosts recusados (para quem for liberar a rede): fpv-db.com, huggingface.co, ecalc.ch, apcprop.com,
m-selig.ae.illinois.edu, servodatabase.com, th3seus.net, hitecrcd.com, kst-servos.com, futabausa.com, savoxusa.com,
mks-servo.com.tw, emaxmodel.com, sunnyskyusa.com, store.tmotor.com, scorpionsystem.com, hacker-motor.com,
dualsky.com, hobbyking.com, hobbywing.com, castlecreations.com, gensace.de, genstattu.com, spektrumrc.com,
horizonhobby.com, frsky-rc.com, radiomasterrc.com, flysky-cn.com, gemfanhobby.com, masterairscrew.com,
xoarintl.com, dubro.com, sullivanproducts.com, shop.multiplex-rc.de, e-fliterc.com, graupner.de, axi.cz,
modelmotors.cz, rcuniverse.com, tytorobotics.com, badcock.net. `github.com/fpvdb` respondeu 403 (fora do escopo de
repositórios da sessão).

## 1. Fontes de dados

| Fonte | O que tem / categorias [B] | Medida mecânica · torque e velocidade · ensaio | Condições e licença [B] | Reproduzir números? [O] | Rede |
|---|---|---|---|---|---|
| [FPV-DB](https://fpv-db.com/) · [GitHub](https://github.com/fpvdb/fpv-db-data) · [HF](https://huggingface.co/datasets/fpvdb/fpv-components) | 1000+ peças de **drone FPV**: motores, baterias, hélices, stacks, câmeras, VTX, quads; CSV e JSON | Ensaio de bancada **dos fabricantes** (empuxo, corrente, rotação) em ~160 motores ([PR de catálogo](https://github.com/awesomedata/apd-core/pull/940)); sem servo | O repositório da própria organização declara "CC BY 4.0", com atribuição por link a fpv-db.com. No site fpv-db.com: **[NC]**. HF: **[NC]** | Sim, com crédito, depois de conferir a licença no site | bloqueada |
| [eCalc](https://www.ecalc.ch/) · [termos (PDF)](https://www.ecalc.ch/calcmember/agb_ecalc_en.pdf) | Simulador de propulsão com base de motores, baterias, ESC e hélices; assinatura | Cálculo (simulação), não ensaio; medidas [NC] | Uso privado e pessoal; uso comercial sem contrato é proibido; "any misuse or extensive use will result in expiration of your membership". Cláusula específica sobre copiar a base: **[NC]** | **Não.** Só para conferir conta à mão | bloqueada |
| [Servo Database](https://servodatabase.com/) | Servos de várias marcas, comparador e avaliações | Dimensões, torque e velocidade [NC quanto a sempre ter a tensão] | Termos não encontrados | Não copiar; usar para achar o fabricante | bloqueada |
| [TH3SEUS](https://www.th3seus.net/components) | Segundo o pedido, componentes de drone; a busca **não achou** o site | [NC] | Não encontrados | Não | bloqueada |
| [UIUC Propeller Database](https://m-selig.ae.illinois.edu/props/propDB.html) | Ensaios em túnel de vento de hélices pequenas, 4 volumes | **Ensaio** (tração/potência × rotação/avanço) e geometria; sem furo/cubo [NC] | A página traz formato de citação; licença dos dados de hélice **não encontrada**. A permissão "GPL-like" de [pd.html](https://m-selig.ae.illinois.edu/pd.html) é dos **perfis**, não vale presumir para hélices | Consultar e citar; antes de redistribuir, pedir ao autor | bloqueada |
| [APC: arquivos](https://www.apcprop.com/technical-information/file-downloads) | Geometria, dados técnicos e desempenho das hélices APC | Geometria; desempenho são **estimativas** (simulação), segundo a própria APC | Há "Terms and Conditions" no rodapé; texto **[NC]** | [NC]; tratar como simulação, nunca como ensaio | bloqueada |
| [Tyto Robotics](https://database.tytorobotics.com/) | Ensaios de motor, hélice e ESC enviados pela comunidade (drone) | Ensaio; [NC] condições e licença | [NC] | Não até ler os termos | bloqueada |
| [Ficha Hitec de braços e estrias](https://shop.multiplex-rc.de/userdata/files/HITEC%20SERVO%20ACTUATOR%20HORN%20%26%20SPLINE%20TECHNICAL%20DATA%20SHEET_v3_0_1_26C.pdf) · [catálogo industrial](https://www.multiplex-rc.de/userdata/files/HiTEC_servos_industry_catalog_2026_V02-EN.pdf) | Braços e estrias; servos | Desenhos cotados (conteúdo [NC]) | [NC] | Medidas sim; o desenho não | bloqueada |
| Fabricantes (seção 2) | Ficha por produto | Variável | Termos de Horizon e Hitec **não encontrados**; marcas são protegidas | Ver abaixo | bloqueadas |

**Riscos de licença.** [I] Medida e característica técnica isolada é fato: a Lei 9.610/98
([texto](https://www.planalto.gov.br/CCivil_03/Leis/L9610.htm)) protege a seleção e organização de uma base de dados,
não os dados em si (art. 7º, XIII). Isso **não** anula termos de uso aceitos (eCalc) nem autoriza copiar uma base
inteira, foto, desenho, texto ou arquivo CAD. Não é parecer jurídico. [O] Caminho seguro: valor a valor da ficha do
fabricante, com fonte e data; modelo 3D desenhado por nós; FPV-DB com crédito; eCalc fora da base.
Dado de drone não vale como cobertura de avião.

## 2. Primeira leva (só a lista)

Tamanhos para aviões de 0,8 a 2 m são [I]. "Fab." = link do fabricante; "dist./loja" = a busca não achou o do
fabricante, procurar antes de cadastrar.

### Servos
| Produto | Link | Origem |
|---|---|---|
| KST X08 V6.0 (8 mm, asa fina) | [PDF](https://cdn.shopify.com/s/files/1/0570/1766/3541/files/X08_V6.0_Technical_Specifcation.pdf) | ficha KST hospedada em loja |
| Hitec HS-55 (~8 g) | [página](https://hitecrcd.com/hs-55-economy-feather-servo/) | fab. |
| Hitec HS-65MG | [página](https://hitecrcd.com/hs-65mg-mighty-metal-gear-feather-servo) | fab. |
| EMAX ES08MA II (~12 g) | [loja](https://www.getfpv.com/electronics/servos/emax-es08ma-ii-12g-mini-metal-gear-analog-servo-for-rc-model.html) | loja |
| KST DS215MG V8.0 (~20 g) | [PDF](https://www.flyingtech.co.uk/wp-content/uploads/2025/06/DS215MG_V8.0Technical_Specifcation.pdf) | ficha KST em loja |
| Hitec HS-85MG | [ficha](https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/489/HS-85MG.pdf) · [linha analógica](https://hitecrcd.com/products/servos/analog) | fab. (cópia em distribuidor) |
| Hitec HS-311 (padrão) | [busca do fab.](https://hitecrcd.com/search/product_home/HS-311) · [ficha](https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/489/HS-311.pdf) | fab. |
| Hitec HS-645MG (padrão, torque) | [ficha](https://media.digikey.com/pdf/Data%20Sheets/Hi-Tech/HS-645MG.pdf) | fab. (cópia); dimensões [NC] |

### Motores elétricos
| Produto | Link | Origem |
|---|---|---|
| Hacker A20 (família) | [manual](https://www.lindinger.at/media/ba/62/a1/1711008694/72295_EN_Manual.pdf) | manual em loja; furação [NC] |
| AXI 2212 (família) | [manual](https://manuals.online/model-motors/engine/axi-2208-gold-line-series/user-manual/xj6q) | cópia do manual; texto ilegível na busca |
| T-Motor AT2317 | [página](https://store.tmotor.com/product/at2317-long-shaft-fixed-wing-motor.html) | fab. |
| E-flite Power 10 | [página](https://www.horizonhobby.com/EFLM4010A) | fab./dist. |
| Scorpion SII-3014-1040KV V2 | [página](https://www.scorpionsystem.com/catalog/aeroplane/motors_1/s-30_v2/SII-3014-1040KV/) | fab. |
| T-Motor AT3520 | [página](https://www.ligpower.com/product/at3520-long-shaft-fixed-wing-motor.html) | loja da própria T-Motor [I] |
| E-flite Power 32 | [manual](https://assets.horizonhobby.com/on/demandware.static/-/Sites-horizon-master/default/dw4e2d9714/Manuals/EFLPower32OutrunnerInstructions.pdf) | fab./dist. |
| Scorpion SII-4020-630KV | [página](https://scorpionsystem.com/catalog/aeroplane/motors_1/sii-40/SII_4020-630) | fab. |

### ESC
| Produto | Link | Origem |
|---|---|---|
| Hobbywing SkyWalker V2 20 A e 40 A | [série](https://www.hobbywing.com/en/products/skywalker-v2-series) · [folheto](https://cdn.shopify.com/s/files/1/0109/9702/files/SKYWALKER_V2_Leafiet_ENs.pdf) | fab.; medidas por modelo [NC] |
| Castle Talon 35 | [página](https://horizonhobby.com/product/talon-35-amp-25v-esc-with-7-amp-bec/CSE010012200.html) | dist. |
| Hobbywing SkyWalker 60 A UBEC | [série](https://www.hobbywing.com/en/products/skywalker-series22) | fab. |
| Castle Talon 60 | [página](https://horizonhobby.com/product/talon-60-60-amp-6s-max-heavy-duty-bec-010016300/CSE010016300.html) | dist. |
| Hobbywing SkyWalker V2 80 A | [alta tensão](https://www.hobbywing.com/en/products/skywalkerv2.html) | fab.; peso diverge entre lojas |
| Castle Talon 90 | [loja](https://motionrc.com/collections/custom-collection-rbn-kfhaw5/products/castle-creations-talon-90a-esc-with-20a-bec-010-0097-00) | loja; dimensões [NC] |

### Baterias (LiPo)
| Produto | Link | Origem |
|---|---|---|
| Tattu 3S 850 mAh | [loja](https://alofthobbies.com/products/tattu-3s-850mah-75c-xt30) | loja |
| Tattu 3S 1300 mAh | [loja](https://readymaderc.com/products/details/tattu-1300mah-45c-3s1p-lipo-battery-xt60) | loja |
| Gens ace 3S 2200 mAh 25C | [loja](https://www.amainhobbies.com/gens-ace-3s-lipo-battery-25c-11.1v-2200mah-ga-b1113/p792030) | loja |
| Tattu 4S 2300 mAh | [loja](https://www.progressiverc.com/products/tattu-4s-2300mah-75c) | loja |
| Gens ace 3S 2200 mAh 60C | [página](https://horizonhobby.com/product/11.1v-2200mah-3s-60c-lipo-battery-deans/GEA3S220060D.html) | dist. |
| Gens ace 6S 2200 mAh 45C | [página](https://www.horizonhobby.com/product/22.2v-2200-capacity-6s-voltage-45c-lipo-ec3/GEA22006S45E3.html) | dist. |

Faltam 4S 4000 e 6S 5000 (aviões perto de 2 m): a busca não achou ficha. Medida muda com a taxa C e a versão: cadastrar pelo código da peça.

### Receptores
| Produto | Link | Origem |
|---|---|---|
| Spektrum AR410 | [página](https://horizonhobby.com/product/ar410-dsmx-4-channel-sport-receiver/SPMAR410.html) | fab./dist. |
| Spektrum AR620 | [página](https://horizonhobby.com/ar620-6-channel-sport-receiver-spmar620) | fab./dist. |
| RadioMaster ER6 | [loja](https://motionrc.com/products/radiomaster-er6-6-channel-elrs-pwm-receiver-hp0157-rx-er6) | loja |
| RadioMaster ER8G | [página](https://radiomasterrc.com/collections/er-series-receivers/products/er8g-er8gv-2-4ghz-elrs-pwm-receiver) | fab. |
| Spektrum AR630 | [página](https://assets.horizonhobby.com/product/ar630-dsmx-6-channel-as3x-and-safe-receiver/SPM-1030.html) | fab./dist. |
| FrSky Archer R8 Pro | [loja](https://www.horusrc.com/ca/frsky-2-4ghz-access-archer-r8-pro-receiver.html) | loja |
| Futaba R3008SB | [loja](https://motionrc.com/products/futaba-r3008sb-8-channel-t-fhss-telemetry-receiver-futl7685) | loja; medidas divergem |

### Hélices
| Produto | Link | Origem |
|---|---|---|
| APC 9x6E, 10x7E, 11x5.5E, 13x6.5E | [arquivos da APC](https://www.apcprop.com/technical-information/file-downloads) | fab. (geometria); cubo e furo por modelo [NC] |
| Master Airscrew GF 10x7 | [página](https://www.masterairscrew.com/products/gf-series-10x7-propeller) | fab.; cubo [NC] |
| Master Airscrew 3 pás 10x7 | [página](https://horizonhobby.com/product/3-blade-series-propeller-10-x-7/MAS1070T.html) | dist. |
| Gemfan Vortex 14x7E | [loja](https://rcdrone.top/products/src-310919-vortex-14-7e-14x7r-electric-glass-fiber-nylon-1-piece-bag) | loja; cubo [NC] |

### Braços de servo e horns
| Produto | Link | Origem |
|---|---|---|
| Braços Hitec 24T/25T | ficha Hitec da seção 1 | fab. (cópia) |
| Du-Bro Super Strength (braços) | [página](https://dubro.com/collections/radio-accessories/products/super-strength-servo-arms) | fab. |
| Du-Bro horn 1/2A (#107) | [loja](https://www.motionrc.com/products/du-bro-nylon-control-horns-1-2a-2-pack-dub107) | loja |
| Du-Bro horn (#105) | [loja](https://www.motionrc.com/products/du-bro-nylon-control-horns-l-r-dub105) | loja |
| Du-Bro horn .40–.91 (#867) | [loja](https://www.motionrc.com/collections/control-horns/products/du-bro-heavy-duty-control-horn-for-40-91-dub867) | loja |
| Du-Bro horn grande escala (#366) | [página](https://horizonhobby.com/product/control-horns-t-style-large/DUB366.html) | dist. |

**Leitura de motores elétricos (27/12/2026, B3):** store.tmotor.com recusou a leitura (403 do site); hacker-motor.com só traz a página da empresa, sem fichas (a loja é outro host, não liberado); em emaxmodel.com não achei motor de avião. Entraram E-flite e Scorpion.

**Recusas na leitura dos servos (B3, 27/12/2026):** fora da rede liberada (403 do proxy): hiteccs.com, cdn11.bigcommerce.com (desenhos da Hitec EUA), savoxusa.com, mks-servo.com.tw e spektrumrc.com; kst-servos.com falhou no TLS. As folhas com desenho vieram dos anexos da loja Multiplex.

## 3. Medidas que costumam faltar (prever campo vazio)

Visto nas buscas (ausente no resumo, pode existir na ficha completa; conferir): furação de motor não apareceu para
E-flite, SunnySky, Scorpion nem Hacker A20/A30; diâmetro do eixo faltou em várias páginas; cubo da hélice só em loja.

[I] Prever como opcionais e sem valor presumido:
- **Servo:** distância e diâmetro dos furos das abas; largura total com abas; altura até as abas; posição do eixo em
  relação ao corpo; altura do eixo/estria; número de dentes e diâmetro da estria; saída e comprimento do fio.
- **Motor:** passo ou círculo dos furos, rosca e **profundidade máxima do parafuso**; diâmetro e comprimento do eixo
  (dianteiro e traseiro); ressalto central; comprimento com e sem eixo; saída dos fios.
- **ESC:** medida com ou sem termorretrátil, fios e capacitor; comprimento e bitola dos fios; posição do dissipador.
- **Bateria:** tolerância e inchaço; comprimento e lado de saída dos fios; se o peso inclui fios e conector.
- **Receptor:** furos (quase nunca há); antenas e folga dos conectores.
- **Hélice:** diâmetro e espessura do cubo, furo e anéis redutores; massa.
- **Braço/horn:** distância de cada furo ao centro (um campo por furo, lista vazia permitida), diâmetro dos furos,
  espessura, estria compatível, furação da base do horn.

Cada campo guarda unidade original, fonte, data e tipo (fabricante, ensaio, simulação, medido por nós). Torque e
velocidade sempre com a tensão. "Medido por nós" [O] é o que vai preencher a maior parte das furações.

**Recusas na B3 de ESC, bateria e receptor (27/12/2026):** o proxy recusou `www.spektrumrc.com`, `spektrumrc.com`, `www.radiomasterrc.com` (sem `www` abre), `genstattu.com` e `rc.futaba.co.jp`; Spektrum lido em `horizonhobby.com`, Futaba em `futabausa.com`, Gens Ace em `gensace.de`; da FrSky só se testou a página inicial.

**Recusas na fatia B3 (hélices, braços e horns, 27/12/2026):** a rede não libera graupner.de, xoarintl.com, sullivanproducts.com nem gemfanhobby.com (403 do proxy, não contornado); a APC não foi usada (403 a leitura automática). Horn: nenhuma ficha lida traz a espessura (a da Du-Bro dá altura e, em dois modelos, a base).

**Lacunas da B3 (27/12/2026):** posição do eixo dos 10 servos Hitec medida no `3D-CAD-Modell (STEP)` anexo a cada página de produto em `shop.multiplex-rc.de` (lido e não versionado; o endereço de cada um está na ficha). Polos e comprimento do eixo dos motores E-flite nas páginas do `horizonhobby.com`. Lado dos conectores do AR620 na página (`end-pin design`); o manual veio de `assets.horizonhobby.com` e não fala disso (`production-na01-horizonhobby.demandware.net` é recusado pela rede).

**Motores Scorpion com desenho cotado (28/12/2026):** +13 fichas (séries A e A2, SII e S-2503), total 26. Sem ensaios de hélice (os Data Charts dos SII ficaram de fora) e sem `livreAtras` (nenhum desenho cota). Série A: `comprimentoCarcaca` vai da face da cruzeta até onde a hélice assenta; a espessura da cruzeta só está em `dimensoesMontagem`. SII: o eixo sai dos dois lados e o gerador o desenha todo à frente. Falta a Emax: os 13 `emaxmodel.com/assets/motor-blNNNN-desc-2.jpg` têm cota (bl2205 a bl5345) e os `-desc-1.jpg` trazem a tabela; o site responde da nuvem.
