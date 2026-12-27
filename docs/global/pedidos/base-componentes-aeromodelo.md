# Pedido do Johann (27/12/2026): base de componentes de aeromodelo

> Texto dele, sem edição. Especificação de origem; o plano por fatias fica no documento da face.

quero adicionar uma base de modelos para já instalar e posicionar todos os compoenntes de uma aeromodelo, ou seja, já posiiconar todos os modelos desta base abaixo.

Quando o limite voltar, analise esta base de dados abaixo, modele com o WJCAD seguindo os parâmetros abaixo.

## Pedido sobre os modelos (primeira mensagem)

Quero poder deslocar e rotacionar todos os modelo, faça uma bibliote com todos os modelos, modele e coloque dentro de WJPDM_ENTRADA, para eu importar para o WJPDM.

Já faça o vículo com AERONAVE

## Texto da base, versão 2 (27/12/2026; substitui a primeira)

BASE DE DADOS UNIVERSAL DE COMPONENTES PARA AEROMODELISMO
OBJETIVO
Desenvolver uma base de dados universal de componentes para aeromodelismo, reunindo informações técnicas obtidas por meio de consultas a sites especializados, catálogos de fabricantes, manuais técnicos, bases de dados públicas e resultados de ensaios de desempenho.
A base deverá permitir consultas, filtros, comparações, análises de compatibilidade, cálculos de dimensionamento e relacionamento entre componentes.
As fontes externas serão utilizadas exclusivamente para consulta de informações técnicas, sem necessidade de contratação de serviços de integração ou utilização de interfaces de comunicação com sistemas externos.
Existem diversas bases de dados especializadas em aeromodelismo. Entretanto, não foi identificada uma plataforma universal que reúna todas as categorias e todos os parâmetros técnicos apresentados neste documento.
1. SERVOS
Sites e fontes de consulta

* Servo Database: https://servodatabase.com/
* Servo Database — Pesquisa avançada: https://servodatabase.com/advanced-search
* Servo Database — Fabricantes: https://servodatabase.com/brands
* Exemplo KST X20-1035: https://servodatabase.com/servo/kst/x20-1035

Principais fabricantes

* Futaba;
* JR;
* Spektrum;
* Hitec;
* KST;
* JX;
* Savox;
* MKS;
* AGFRC;
* GDW;
* Corona;
* Align;
* GWS;
* EMAX;
* Blue Bird;
* KingMax;
* FrSky.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de servo;
* Comprimento;
* Largura;
* Altura;
* Peso;
* Dimensões de montagem;
* Distância entre furos de fixação;
* Diâmetro dos furos de fixação;
* Tensão mínima de operação;
* Tensão nominal de operação;
* Tensão máxima de operação;
* Torque para cada tensão de alimentação;
* Velocidade para cada tensão de alimentação;
* Amplitude angular de operação;
* Limite mecânico de rotação;
* Frequência mínima de atualização do sinal;
* Frequência máxima de atualização do sinal;
* Largura mínima do pulso PWM;
* Largura máxima do pulso PWM;
* Largura do pulso de posição neutra;
* Tensão do sinal de comando;
* Corrente de operação;
* Corrente em repouso;
* Corrente sem carga;
* Corrente de bloqueio;
* Tipo de motor;
* Tipo de engrenagem;
* Material das engrenagens;
* Material da carcaça;
* Número de rolamentos;
* Número de estrias do eixo;
* Diâmetro do eixo estriado;
* Perfil das estrias;
* Rosca do parafuso de fixação do braço;
* Tipo de modulação;
* Resolução;
* Deadband;
* Protocolo de comunicação;
* Sentido de rotação;
* Possibilidade de programação;
* Temperatura mínima de operação;
* Temperatura máxima de operação;
* Comprimento dos cabos;
* Tipo de conector;
* Grau de proteção;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

Observação: nem todos os servos possuem todos os parâmetros disponíveis nas bases de dados.
2. MOTORES ELÉTRICOS
Sites e fontes de consulta

* eCalc: https://www.ecalc.ch/
* eCalc — Lista de motores cadastrados: https://ecalc.ch/calcmember/components.htm
* eCalc Setup Finder: https://www.ecalc.ch/setupfinder.php?lang=en
* eCalc Prop Calculator: https://ecalc.ch/motorcalc.php
* eCalc — Especificações utilizadas no cadastro de motores: https://www.ecalc.ch/calcmember/submitmotor.htm
* Drive Calculator: https://www.badcock.net/drive_calculator/
* FPV-DB: https://fpv-db.com/
* TH3SEUS: https://www.th3seus.net/components

Informações sobre o eCalc
O eCalc é uma plataforma online especializada em dimensionamento e simulação de sistemas de propulsão elétrica para aviões, helicópteros, aeromodelos com EDF e drones.
Possui uma extensa base de componentes, incluindo:

* Motores elétricos;
* Baterias;
* ESCs;
* Hélices.

O site permite consultar motores cadastrados e simular diferentes combinações de componentes.
Entre os parâmetros utilizados em seus cálculos estão:

* Fabricante;
* Modelo;
* Peso;
* Comprimento da carcaça;
* KV;
* Resistência interna;
* Corrente sem carga;
* Tensão utilizada na medição da corrente sem carga;
* Número de polos magnéticos;
* Limites de potência ou corrente.

A plataforma possui milhares de componentes cadastrados. Entretanto, a quantidade exata e atual de motores não foi confirmada de maneira consistente.
A versão gratuita possui limitações de acesso aos componentes e às funcionalidades de cálculo.
O eCalc deverá ser utilizado como fonte complementar de consulta técnica. Parâmetros mecânicos e dimensionais não disponibilizados deverão ser consultados diretamente nos catálogos dos fabricantes.
Tipos de motores

* Brushed;
* Brushless;
* Inrunner;
* Outrunner;
* Motores para EDF;
* Motores para helicópteros;
* Motores para aviões;
* Motores para drones;
* Motores com caixa de redução.

Principais fabricantes

* Scorpion;
* Hacker;
* AXI;
* Dualsky;
* T-Motor;
* Sunnysky;
* E-flite;
* Turnigy;
* Leopard;
* KDE Direct;
* Xnova;
* Kontronik;
* Neu Motors;
* Plettenberg;
* Cobra;
* Avian.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de motor;
* Peso;
* Diâmetro externo;
* Comprimento total;
* Comprimento da carcaça;
* Diâmetro do eixo;
* Comprimento do eixo;
* Diâmetro do estator;
* Comprimento do estator;
* Dimensões de montagem;
* Distância entre furos de fixação;
* Rosca dos furos de fixação;
* Constante KV (RPM/V);
* Constante de torque;
* Número de polos;
* Número de ranhuras do estator;
* Tensão mínima de operação;
* Tensão nominal de operação;
* Tensão máxima de operação;
* Número mínimo de células da bateria;
* Número máximo de células da bateria;
* Corrente máxima;
* Corrente contínua;
* Corrente sem carga;
* Corrente de pico;
* Resistência interna;
* Potência máxima;
* Potência contínua;
* Rotação máxima;
* Torque máximo;
* Torque contínuo;
* Eficiência;
* Temperatura máxima de operação;
* Tipo de refrigeração;
* Hélices recomendadas;
* ESCs recomendados;
* Baterias recomendadas;
* Empuxo estático;
* Empuxo dinâmico;
* Consumo elétrico;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

3. MOTORES A COMBUSTÃO
Sites e fontes de consulta

* Sceptre Flight — Model Engine Tests: https://sceptreflight.com/Model%20Engine%20Tests/
* RC Universe — Planilhas de motores glow: https://www.rcuniverse.com/forum/glow-engines-114/9193513-glow-engine-information.html
* RC Prop Database: https://rcpropdb.com/
* RC Prop Database — Motores: https://rcpropdb.com/engines.php
* Model Engine News: https://www.modelenginenews.org/drj/index.html
* RC Scrapyard: https://www.rcscrapyard.net/airplane-engines.htm

Tipos de motores

* Glow;
* Gasolina;
* Diesel para aeromodelismo;
* Dois tempos;
* Quatro tempos;
* Monocilíndricos;
* Bicilíndricos;
* Boxer;
* Em linha;
* Radiais;
* Wankel.

Principais fabricantes

* O.S. Engines;
* Saito;
* YS;
* ASP;
* Magnum;
* Super Tigre;
* Thunder Tiger;
* Evolution;
* Enya;
* Rossi;
* MVVS;
* Desert Aircraft;
* DLE;
* GP Engines;
* ZDZ;
* 3W;
* RCGF;
* Moki;
* Laser;
* Zenoah.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de motor;
* Tipo de combustível;
* Tipo de ignição;
* Cilindrada;
* Número de cilindros;
* Diâmetro do cilindro;
* Curso do pistão;
* Taxa de compressão;
* Potência máxima;
* Rotação correspondente à potência máxima;
* Torque máximo;
* Rotação correspondente ao torque máximo;
* Rotação mínima;
* Rotação máxima;
* Rotação de marcha lenta;
* Peso do motor sem escapamento;
* Peso do motor com escapamento;
* Peso do sistema de ignição;
* Peso total instalado;
* Comprimento;
* Largura;
* Altura;
* Diâmetro externo;
* Dimensões de montagem;
* Distância entre furos de fixação;
* Diâmetro dos furos de fixação;
* Diâmetro do eixo;
* Comprimento do eixo;
* Rosca do eixo;
* Dimensões do cubo da hélice;
* Tipo de carburador;
* Tipo de escapamento;
* Tipo de vela;
* Tensão de alimentação do sistema de ignição;
* Consumo elétrico da ignição;
* Percentual de óleo no combustível;
* Percentual de nitrometano;
* Consumo de combustível em marcha lenta;
* Consumo de combustível em potência máxima;
* Consumo de combustível por hora;
* Consumo específico de combustível;
* Capacidade recomendada do tanque;
* Hélices recomendadas;
* Temperatura de operação;
* Intervalo de manutenção;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

Unidades de consumo

* ml/min;
* ml/h;
* L/h;
* g/min;
* g/h;
* kg/h;
* g/kWh.

Observação: o consumo de combustível depende da rotação, carga, hélice, composição do combustível, regulagem do motor e condições ambientais. Não deve ser tratado como um valor constante para todas as condições de operação.
4. TURBINAS, MICROTURBINAS E REATORES
Sites e fontes de consulta

* RC Jet International: https://www.rcjetinternational.com/
* JetCat: https://www.jetcat.de/
* KingTech: https://kingtechturbine.lu/
* Xicoy Turbines: https://www.xicoyturbines.com/

A revista RC Jet International publica tabelas comparativas de desempenho de turbinas, incluindo resultados de ensaios independentes.
Principais fabricantes

* JetCat;
* KingTech;
* Xicoy;
* Jets Munt;
* JetCentral;
* Frank Turbine;
* BF Turbines;
* AMT Netherlands;
* Swiwin;
* Wren;
* PBS.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de turbina;
* Diâmetro externo;
* Comprimento total;
* Dimensões de montagem;
* Peso da turbina;
* Peso da ECU;
* Peso da bomba de combustível;
* Peso dos acessórios;
* Peso total instalado;
* Empuxo mínimo;
* Empuxo nominal;
* Empuxo máximo;
* Rotação mínima;
* Rotação máxima;
* Rotação de marcha lenta;
* Consumo de combustível em marcha lenta;
* Consumo de combustível em potência máxima;
* Consumo de combustível por hora;
* Consumo específico de combustível (SFC);
* Temperatura mínima dos gases de escape;
* Temperatura máxima dos gases de escape (EGT);
* Vazão mássica de ar;
* Taxa de compressão;
* Tempo de aceleração;
* Tempo de desaceleração;
* Tempo de partida;
* Tipo de combustível;
* Percentual de óleo;
* Tipo de partida;
* Modelo da ECU;
* Tensão de alimentação da ECU;
* Consumo elétrico;
* Tipo de bomba de combustível;
* Diâmetro da entrada de ar;
* Diâmetro da saída de gases;
* Dimensões recomendadas do tubo de escape;
* Intervalo de manutenção;
* Vida útil declarada;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

Unidades padronizadas

* Empuxo: N e kgf;
* Rotação: RPM;
* Temperatura: °C;
* Consumo: ml/min, L/h, g/min e kg/h;
* Consumo específico: kg/(N·h);
* Vazão mássica de ar: kg/s.

Sempre que possível, registrar as condições ambientais e operacionais dos ensaios.
5. BATERIAS
Sites e fontes de consulta

* TH3SEUS: https://www.th3seus.net/components
* Gens Ace: https://gensace.de/
* FPV-DB: https://fpv-db.com/
* MyLiPo Battery Finder: https://www.mylipo.de/Battery-finder
* LiPo Battery: https://www.lipobattery.us/rc-li-po-battery/
* TM Batteries: https://www.tmbatteries.com/products/rc-hobby-batteries.html
* eCalc: https://www.ecalc.ch/

A base TH3SEUS possui mais de 800 modelos de baterias cadastrados, principalmente destinados a drones.
Tipos de baterias

* LiPo;
* LiHV;
* Li-ion;
* LiFePO4;
* NiMH;
* NiCd.

Principais fabricantes

* Gens Ace;
* Tattu;
* Turnigy;
* Zippy;
* CNHL;
* SMC;
* Pulse;
* Thunder Power;
* Spektrum;
* Dinogy;
* HRB;
* Ovonic;
* Bonka;
* Revolectrix.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de bateria;
* Composição química;
* Comprimento;
* Largura;
* Altura;
* Peso;
* Capacidade nominal;
* Capacidade real medida;
* Tensão nominal por célula;
* Tensão máxima por célula;
* Tensão mínima por célula;
* Tensão nominal do conjunto;
* Tensão máxima do conjunto;
* Tensão mínima do conjunto;
* Número de células em série;
* Número de células em paralelo;
* Taxa de descarga contínua (C);
* Taxa de descarga de pico (C);
* Corrente máxima de descarga contínua;
* Corrente máxima de descarga de pico;
* Corrente máxima de carregamento;
* Taxa máxima de carregamento;
* Resistência interna por célula;
* Resistência interna total;
* Energia armazenada (Wh);
* Energia específica (Wh/kg);
* Tipo de conector de potência;
* Tipo de conector de balanceamento;
* Comprimento dos cabos;
* Bitola dos cabos;
* Temperatura de operação;
* Tensão de armazenamento;
* Vida útil estimada;
* Número de ciclos;
* Dimensões e desenhos técnicos;
* Arquivo CAD, STEP ou STL, quando disponível.

6. RECEPTORES
Sites e fontes de consulta

* TH3SEUS: https://www.th3seus.net/components
* Spektrum: https://www.spektrumrc.com/
* Futaba: https://futabausa.com/product-category/receivers/
* FrSky: https://www.frsky-rc.com/

A base TH3SEUS possui aproximadamente 150 modelos de receptores, principalmente destinados a drones.
Principais fabricantes

* Futaba;
* JR;
* Spektrum;
* FrSky;
* FlySky;
* Jeti;
* Graupner;
* Multiplex;
* Radiomaster;
* Radiolink;
* PowerBox Systems;
* Sanwa;
* Hitec;
* TBS.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Comprimento;
* Largura;
* Altura;
* Peso;
* Tensão mínima de operação;
* Tensão nominal de operação;
* Tensão máxima de operação;
* Corrente de consumo;
* Número de canais;
* Número de saídas PWM;
* Frequência de transmissão;
* Protocolo de comunicação;
* Alcance declarado;
* Número de antenas;
* Comprimento das antenas;
* Frequência de atualização dos canais;
* Resolução dos canais;
* Largura de pulso dos canais;
* Compatibilidade com transmissores;
* Saída PWM;
* Saída PPM;
* S.Bus;
* S.Bus2;
* SRXL;
* SRXL2;
* CRSF;
* ExpressLRS;
* Telemetria;
* Giroscópio integrado;
* Estabilização de voo;
* Failsafe;
* Redundância de alimentação;
* Compatibilidade com receptores satélites;
* Tipo de conector;
* Corrente máxima suportada pelo barramento de alimentação;
* Temperatura de operação;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

7. ESCs — CONTROLADORES ELETRÔNICOS DE VELOCIDADE
Sites e fontes de consulta

* TH3SEUS: https://www.th3seus.net/components
* Hobbywing: https://www.hobbywing.com/
* Castle Creations: https://www.castlecreations.com/
* YGE: https://www.yge.de/
* eCalc: https://www.ecalc.ch/
* FPV-DB: https://fpv-db.com/

A base TH3SEUS possui aproximadamente 170 modelos de ESCs, principalmente destinados a drones.
Principais fabricantes

* Hobbywing;
* Castle Creations;
* YGE;
* Kontronik;
* Scorpion;
* Jeti;
* Hacker;
* T-Motor;
* APD;
* ZTW;
* Flycolor;
* Sunrise Model;
* E-flite;
* Spektrum;
* Turnigy.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de ESC;
* Comprimento;
* Largura;
* Altura;
* Peso com cabos;
* Peso sem cabos;
* Tensão mínima de operação;
* Tensão nominal de operação;
* Tensão máxima de operação;
* Número mínimo de células suportadas;
* Número máximo de células suportadas;
* Corrente contínua;
* Corrente de pico;
* Tempo máximo em corrente de pico;
* Potência máxima;
* Resistência interna;
* Frequência PWM de chaveamento;
* Frequência do sinal de comando;
* Largura mínima de pulso de comando;
* Largura máxima de pulso de comando;
* Tensão do sinal de comando;
* Tipo de BEC;
* Tensão de saída do BEC;
* Corrente contínua do BEC;
* Corrente de pico do BEC;
* ESC com ou sem BEC;
* Isolamento óptico (OPTO);
* Tipo de motor suportado;
* Rotação elétrica máxima;
* Compatibilidade com número de polos do motor;
* Timing;
* Modo Governor;
* Tipos de Governor;
* Soft Start;
* Freio eletrônico;
* Reversão de rotação;
* Proteção contra sobrecorrente;
* Proteção contra sobretensão;
* Proteção contra subtensão;
* Proteção térmica;
* Proteção contra perda de sinal;
* Telemetria;
* Protocolos de comunicação;
* Tipo de refrigeração;
* Temperatura máxima de operação;
* Tipo de conector;
* Bitola dos cabos;
* Comprimento dos cabos;
* Possibilidade de programação;
* Interface de programação;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

8. HÉLICES
Sites e fontes de consulta

* UIUC Propeller Database: https://m-selig.ae.illinois.edu/props/propDB.html
* APC Propellers: https://www.apcprop.com/
* APC — Arquivos e planilhas técnicas: https://www.apcprop.com/technical-information/file-downloads/
* APC — Dados de desempenho: https://www.apcprop.com/performance-data-new/
* APC — Dados de desempenho antigos: https://www.apcprop.com/technical-information/performance-data/
* Master Airscrew: https://www.masterairscrew.com/
* Xoar: https://shop.xoarintl.com/
* GWS: https://gwsus.com/
* PropFolio: https://propfolio.live/search/
* RC Prop Database: https://rcpropdb.com/
* eCalc: https://www.ecalc.ch/

A UIUC Propeller Database pertence à Universidade de Illinois e disponibiliza resultados de ensaios em túnel de vento de hélices utilizadas em aeromodelos e pequenas aeronaves.
Principais fabricantes

* APC;
* GWS;
* Master Airscrew;
* Xoar;
* Graupner;
* Aero-Naut;
* Mejzlik;
* Falcon;
* Fiala;
* Biela;
* Menz;
* Bolly;
* Vess;
* JXF;
* Bambula;
* KP;
* Plantraco;
* Micro Invent.

Tipos de hélices

* Hélices para motores elétricos;
* Hélices para motores glow;
* Hélices para motores a gasolina;
* Hélices para drones;
* Hélices de passo fixo;
* Hélices de passo variável;
* Hélices dobráveis;
* Hélices tratoras;
* Hélices propulsoras (pusher);
* Hélices bipás;
* Hélices tripás;
* Hélices quadripás;
* Hélices com cinco ou mais pás;
* Hélices para voo acrobático;
* Hélices para voo 3D;
* Hélices para F3A;
* Hélices para IMAC;
* Hélices para modelos escala.

Materiais

* Madeira;
* Nylon;
* Plástico;
* Fibra de vidro;
* Fibra de carbono;
* Materiais compósitos.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Família da hélice;
* Diâmetro em polegadas;
* Diâmetro em milímetros;
* Passo em polegadas;
* Passo em milímetros;
* Número de pás;
* Material;
* Peso;
* Momento de inércia;
* Diâmetro do cubo;
* Espessura do cubo;
* Diâmetro do furo central;
* Diâmetro dos furos de fixação;
* Número de furos de fixação;
* Diâmetro do círculo de furação (PCD);
* Dimensões de fixação;
* Largura das pás;
* Espessura das pás;
* Perfil aerodinâmico;
* Sentido de rotação (CW ou CCW);
* Rotação máxima admissível;
* Aplicação em motor elétrico ou a combustão;
* Empuxo estático;
* Empuxo dinâmico;
* Torque necessário;
* Potência absorvida;
* Eficiência aerodinâmica;
* Coeficiente de empuxo (Ct);
* Coeficiente de potência (Cp);
* Coeficiente de avanço (J);
* Velocidade teórica de passo;
* Velocidade da ponta da pá;
* Dados de desempenho por rotação;
* Dados de desempenho por velocidade de avanço;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

A base deverá abranger todas as combinações de diâmetro, passo, número de pás e materiais encontradas nos catálogos dos fabricantes.
Observações:

* Os dados de desempenho da UIUC são provenientes de ensaios experimentais.
* Os arquivos de desempenho da APC são gerados por métodos computacionais.
* Não existe garantia de que uma única base contenha todas as combinações de diâmetro e passo disponíveis no mercado.

9. BRAÇOS DE SERVO (SERVO ARMS / SERVO HORNS)
Sites e fontes de consulta

* ServoCity: https://www.servocity.com/servo-horns/
* Hitec: https://hitecrcd.com/
* Secraft — Catálogo MacGregor: https://www.macgregor.co.uk/secraft/SEC007.htm
* Gator RC: https://www.gator-rc.com/
* Desert Aircraft Australia: https://www.desertaircraft.com.au/
* Redwing RC: https://www.redwingrc.com/
* RobotDigg — Tabela de estrias: https://www.robotdigg.com/news/168/RC-Servo-Spline-Chart
* HEPF — Tabela de compatibilidade: https://hepf.com/rc-bereich/servo-und-zubehoer/servoarme_s2
* Hitec — Manual dimensional de braços e estrias: https://shop.multiplex-rc.de/userdata/files/HITEC%20SERVO%20ACTUATOR%20HORN%20%26%20SPLINE%20TECHNICAL%20DATA%20SHEET_v3_0_1_26C.pdf

Principais fabricantes

* Secraft;
* SWB;
* Hitec;
* Futaba;
* JR;
* KST;
* MKS;
* Savox;
* Spektrum;
* AGFRC;
* Miracle RC;
* ServoCity;
* DU-BRO.

Tipos de braços

* Braço simples;
* Braço duplo;
* Braço em cruz;
* Braço circular;
* Braço em estrela;
* Braço deslocado (offset);
* Braço ajustável;
* Braço duplo para sistema pull-pull;
* Braço com sistema de aperto lateral;
* Braço reforçado (Heavy Duty);
* Braço com proteção mecânica (Servo Saver).

Materiais

* Nylon;
* ABS;
* Polímeros reforçados;
* Alumínio;
* Alumínio 6061-T6;
* Alumínio 7075-T6;
* Fibra de carbono;
* Aço;
* Titânio.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de braço;
* Material;
* Peso sem parafusos;
* Peso com parafusos;
* Comprimento total;
* Largura total;
* Altura total;
* Espessura;
* Comprimento útil do braço;
* Distância entre o centro do eixo e cada furo;
* Distância entre furos;
* Quantidade de furos;
* Diâmetro de cada furo;
* Rosca de cada furo;
* Diâmetro externo do cubo;
* Diâmetro interno do encaixe estriado;
* Profundidade do encaixe estriado;
* Número de estrias;
* Perfil das estrias;
* Ângulo de deslocamento (offset);
* Tipo de fixação no eixo;
* Rosca do parafuso central;
* Dimensões do parafuso central;
* Dimensões dos parafusos de aperto lateral;
* Torque máximo admissível;
* Força máxima admissível;
* Compatibilidade com fabricantes de servos;
* Compatibilidade com modelos específicos de servos;
* Desenho técnico dimensional;
* Arquivo CAD, STEP ou STL, quando disponível.

Padrões de estrias

* 15T;
* 21T;
* 23T;
* 24T;
* 25T;
* Outros padrões específicos dos fabricantes.

Referências comuns de compatibilidade

* JR: 23T;
* Hitec convencional: 24T;
* Futaba convencional: 25T;
* KST: frequentemente 25T;
* MKS: frequentemente 25T;
* Savox: frequentemente 25T.

ATENÇÃO: o número de estrias, isoladamente, não garante compatibilidade. É necessário verificar o diâmetro, o perfil das estrias, a profundidade do encaixe e o modelo específico do servo.
10. HORNS DE COMANDO (CONTROL HORNS)
Sites e fontes de consulta

* DU-BRO: https://www.dubro.com/
* Gator RC: https://www.gator-rc.com/
* Secraft — Catálogo MacGregor: https://www.macgregor.co.uk/secraft/
* Electric Wingman: https://www.electricwingman.com/control-horns.aspx
* Desert Aircraft Australia: https://www.desertaircraft.com.au/
* Redwing RC: https://www.redwingrc.com/
* Fly RC — Informações técnicas: https://www.flyrc.com/images/drupal/f1107pt-control_horn_basics.pdf

Exemplos de fichas técnicas

* https://www.dubro.com/products/1-2-a-control-horns
* https://www.dubro.com/products/t-style-nylon-control-horns
* https://www.gator-rc.com/products/gator-rc-35mm-carbon-fiber-control-horns-2-pack

Principais aplicações

* Ailerons;
* Profundores;
* Lemes;
* Flaps;
* Spoilers;
* Aerofreios;
* Aceleradores;
* Sistemas pull-pull.

Tipos de horns

* Horn simples;
* Horn duplo;
* Horn ajustável;
* Horn de base plana;
* Horn de base em T;
* Horn com fixação por parafusos;
* Horn com fixação por colagem;
* Horn embutido;
* Horn com haste roscada;
* Horn para sistemas pull-pull;
* Horn para terminal esférico (Ball Link);
* Horn para terminal tipo garfo (Clevis).

Materiais

* Nylon;
* Plástico reforçado;
* Fibra de carbono;
* Fibra de vidro;
* Alumínio;
* Aço;
* G10;
* FR4.

Parâmetros técnicos

* Fabricante;
* Modelo;
* Código comercial;
* Tipo de horn;
* Material;
* Peso unitário;
* Peso com elementos de fixação;
* Comprimento total;
* Largura total;
* Altura total;
* Espessura;
* Comprimento da base;
* Largura da base;
* Altura útil;
* Distância entre a linha de articulação e cada furo de acionamento;
* Distância entre a base e cada furo;
* Deslocamento do furo em relação à linha de articulação (offset);
* Número de furos de acionamento;
* Diâmetro dos furos de acionamento;
* Rosca dos furos;
* Distância entre furos;
* Número de furos de fixação;
* Diâmetro dos furos de fixação;
* Espaçamento dos furos de fixação;
* Profundidade de inserção;
* Dimensões da região de colagem;
* Ângulo de inclinação;
* Tipo de fixação;
* Força máxima admissível;
* Torque máximo admissível;
* Compatibilidade com terminais de comando;
* Compatibilidade com superfícies de comando;
* Desenho técnico dimensional;
* Arquivos CAD, STEP ou STL, quando disponíveis.

11. COMPATIBILIDADE E CINEMÁTICA ENTRE SERVOS, BRAÇOS E HORNS
A base de dados deverá permitir relacionar servos, braços de servo e horns de comando para realizar cálculos mecânicos e cinemáticos.
Parâmetros de entrada

* Modelo do servo;
* Torque do servo;
* Tensão de alimentação do servo;
* Amplitude angular do servo;
* Velocidade do servo;
* Modelo do braço do servo;
* Comprimento útil do braço do servo;
* Furo de acionamento selecionado no braço;
* Modelo do horn de comando;
* Comprimento útil do horn de comando;
* Furo de acionamento selecionado no horn;
* Comprimento da haste de acionamento;
* Posição relativa entre os eixos;
* Ângulo inicial do braço;
* Ângulo inicial do horn;
* Posição neutra da superfície de comando;
* Posição da linha de articulação da superfície de comando.

Resultados calculados

* Relação de transmissão mecânica;
* Vantagem mecânica;
* Força aplicada à haste;
* Torque disponível na superfície de comando;
* Curso linear da haste;
* Amplitude angular da superfície de comando;
* Velocidade angular da superfície de comando;
* Diferencial de acionamento;
* Variação da vantagem mecânica ao longo do movimento;
* Folga mecânica;
* Possíveis interferências;
* Possíveis pontos de travamento;
* Fator de segurança mecânico, quando as cargas e os limites admissíveis forem conhecidos.

A base deverá permitir cadastrar todos os furos de acionamento individualmente, pois cada posição altera o curso, a força e a velocidade da superfície de comando.
Os cálculos deverão considerar a geometria real do conjunto, principalmente em aplicações F3A, F3P, IMAC, 3D, helicópteros e jatos.
12. BASES DE DADOS, PLANILHAS E DOCUMENTOS DISPONÍVEIS PARA CONSULTA
FPV-DB

* Site: https://fpv-db.com/
* GitHub: https://github.com/fpvdb/fpv-db-data
* Hugging Face: https://huggingface.co/datasets/fpvdb/fpv-components
* Documentos disponíveis em formatos CSV e JSON.
* Licença: CC BY 4.0.
* Mais de 1.000 componentes cadastrados.
* Inclui motores, baterias, hélices, ESCs, controladores de voo e outros componentes.
* Inclui dados de testes de motores, empuxo, corrente, rotação e eficiência.

APC Propellers

* https://www.apcprop.com/technical-information/file-downloads/
* https://www.apcprop.com/performance-data-new/

Disponibiliza planilhas Excel, informações técnicas e arquivos de desempenho de hélices.
UIUC Propeller Database

* https://m-selig.ae.illinois.edu/props/propDB.html

Disponibiliza arquivos de texto com resultados de ensaios aerodinâmicos.
RC Universe

* https://www.rcuniverse.com/forum/glow-engines-114/9193513-glow-engine-information.html

Referencia planilhas Excel antigas com dados técnicos de motores glow.
Servo Database

* https://servodatabase.com/
* https://servodatabase.com/advanced-search
* https://servodatabase.com/brands

Base online de servos de diversos fabricantes, com possibilidade de pesquisa por parâmetros técnicos.
TH3SEUS

* https://www.th3seus.net/components

Base multimarcas de motores elétricos, baterias, ESCs, receptores, hélices e outros componentes, com foco principalmente em drones.
eCalc

* https://www.ecalc.ch/
* https://ecalc.ch/calcmember/components.htm
* https://www.ecalc.ch/setupfinder.php?lang=en
* https://ecalc.ch/motorcalc.php

Plataforma proprietária de consulta de componentes e simulação de sistemas de propulsão elétrica.
Deverá ser utilizada para consulta de informações disponibilizadas nas páginas acessíveis, sem necessidade de contratação de serviços adicionais de comunicação ou integração.
Não foi identificada uma opção oficial de download integral de sua base de componentes.
Hitec

* https://shop.multiplex-rc.de/userdata/files/HITEC%20SERVO%20ACTUATOR%20HORN%20%26%20SPLINE%20TECHNICAL%20DATA%20SHEET_v3_0_1_26C.pdf

Manual técnico contendo desenhos dimensionais de braços de servo e especificações dos padrões de estrias.
13. DESENVOLVIMENTO DA BASE DE DADOS UNIVERSAL
Tecnologias sugeridas para o sistema próprio

* Python;
* SQL;
* PostgreSQL;
* Supabase;
* Next.js;
* TypeScript.

As fontes externas deverão ser utilizadas para consulta de informações. Não é necessário estabelecer comunicação direta ou integração automatizada com os sistemas dos fabricantes e plataformas pesquisadas.
Estrutura sugerida de tabelas

1. Fabricantes;
2. Categorias de componentes;
3. Servos;
4. Motores elétricos;
5. Motores a combustão;
6. Turbinas e reatores;
7. Baterias;
8. Receptores;
9. ESCs;
10. Hélices;
11. Braços de servo;
12. Horns de comando;
13. Furos de acionamento dos braços de servo;
14. Furos de acionamento dos horns;
15. Padrões de estrias;
16. Padrões de conectores;
17. Protocolos de comunicação;
18. Materiais;
19. Compatibilidade entre componentes;
20. Testes de desempenho;
21. Desenhos técnicos;
22. Arquivos CAD;
23. Documentos dos fabricantes;
24. Fontes de informações técnicas;
25. Histórico de atualizações;
26. Unidades de medida.

Informações gerais obrigatórias na estrutura dos componentes

* Identificador único;
* Categoria;
* Fabricante;
* Modelo;
* Código comercial;
* Código de referência do fabricante;
* Descrição;
* Comprimento;
* Largura;
* Altura;
* Diâmetro, quando aplicável;
* Peso;
* Material, quando aplicável;
* Imagem do componente;
* Link da página oficial;
* Link do catálogo técnico;
* Link do manual;
* Link do desenho dimensional;
* Link do arquivo CAD;
* Fonte da informação;
* Data de coleta da informação;
* Data da última atualização;
* Situação do produto;
* Status de validação da informação;
* Observações.

Os campos dimensionais deverão existir na estrutura da base, mas poderão permanecer sem valor quando não forem aplicáveis ou quando a informação não estiver disponível.
Padronização das unidades de medida

* Comprimento: mm;
* Largura: mm;
* Altura: mm;
* Diâmetro: mm;
* Espessura: mm;
* Peso: g;
* Área: mm²;
* Volume: cm³;
* Cilindrada: cm³;
* Tensão: V;
* Corrente: A;
* Potência: W;
* Energia: Wh;
* Capacidade de bateria: mAh;
* Resistência elétrica: Ω ou mΩ;
* Frequência: Hz;
* Largura de pulso: µs;
* Rotação: RPM;
* Constante de velocidade: RPM/V;
* Torque: N·m, N·cm ou kgf·cm;
* Força: N;
* Empuxo: N e kgf;
* Velocidade angular: graus/s;
* Velocidade de servo: s/60°;
* Amplitude angular: graus;
* Temperatura: °C;
* Pressão: Pa, kPa ou bar;
* Consumo de combustível volumétrico: ml/min e L/h;
* Consumo de combustível mássico: g/min e kg/h;
* Consumo específico de combustível: g/kWh ou kg/(N·h), conforme o tipo de motor;
* Vazão mássica de ar: kg/s;
* Diâmetro de hélice: polegadas e mm;
* Passo de hélice: polegadas e mm;
* Número de estrias: quantidade inteira.

Os valores deverão ser armazenados em unidades padronizadas, com conversões automáticas para as demais unidades de exibição.
Funcionalidades desejadas

* Cadastro de componentes;
* Atualização de informações;
* Consulta aos links das fontes oficiais;
* Pesquisa por fabricante;
* Pesquisa por modelo;
* Pesquisa por código comercial;
* Pesquisa por categoria;
* Pesquisa por dimensões;
* Pesquisa por peso;
* Pesquisa por tensão de operação;
* Pesquisa por torque;
* Pesquisa por velocidade;
* Pesquisa por frequência;
* Pesquisa por potência;
* Pesquisa por consumo;
* Pesquisa por diâmetro e passo de hélices;
* Pesquisa por número e perfil de estrias;
* Pesquisa por compatibilidade;
* Filtros combinados;
* Comparação técnica entre componentes;
* Comparação dimensional;
* Comparação de peso;
* Comparação de desempenho;
* Conversão automática de unidades;
* Visualização de desenhos técnicos;
* Visualização de arquivos CAD;
* Exportação dos registros próprios em Excel;
* Exportação dos registros próprios em CSV;
* Exportação dos registros próprios em JSON;
* Geração de fichas técnicas;
* Histórico de revisões;
* Identificação de registros duplicados;
* Validação de informações;
* Relacionamento entre componentes compatíveis.

Sistemas de cálculo e dimensionamento desejados

* Dimensionamento de motores elétricos;
* Dimensionamento de motores a combustão;
* Dimensionamento de sistemas de propulsão;
* Dimensionamento de turbinas;
* Seleção de hélices;
* Seleção de ESCs;
* Seleção de baterias;
* Estimativa de corrente elétrica;
* Estimativa de consumo de combustível;
* Estimativa de autonomia;
* Estimativa de empuxo;
* Relação empuxo/peso;
* Estimativa de potência;
* Dimensionamento de servos;
* Dimensionamento de braços de servo;
* Dimensionamento de horns de comando;
* Cálculo de torque;
* Cálculo de força nas hastes;
* Cálculo de curso das hastes;
* Cálculo de amplitude de superfícies de comando;
* Análise cinemática dos comandos;
* Verificação de compatibilidade elétrica;
* Verificação de compatibilidade mecânica;
* Verificação de compatibilidade de protocolos de comunicação;
* Verificação de compatibilidade entre estrias de servos e braços.

14. REQUISITOS DE QUALIDADE E CONFIABILIDADE DOS DADOS

* Priorizar informações oficiais dos fabricantes.
* Consultar catálogos, manuais, fichas técnicas e páginas oficiais.
* Utilizar bases de dados secundárias como fontes complementares.
* Respeitar as condições de acesso e utilização de cada fonte.
* Não exigir contratação de serviços de comunicação ou integração com plataformas externas.
* Não realizar extração automatizada de informações das plataformas.
* Não duplicar componentes já cadastrados.
* Diferenciar modelos, versões e revisões de um mesmo componente.
* Registrar a fonte de cada parâmetro técnico.
* Registrar a data da última verificação.
* Diferenciar informações fornecidas pelo fabricante, informações obtidas por ensaios, informações calculadas e informações estimadas.
* Registrar as condições dos ensaios de desempenho.
* Preservar as unidades originais das fontes para rastreabilidade.
* Padronizar as unidades utilizadas na base.
* Não inventar informações técnicas.
* Não presumir valores ausentes.
* Manter como nulos os campos sem informações verificáveis.
* Diferenciar dados indisponíveis de dados não aplicáveis.
* Identificar divergências entre fontes.
* Permitir revisão manual das informações.
* Validar compatibilidades mecânicas e elétricas antes de classificá-las como confirmadas.
* Manter histórico de alterações.
* Permitir inclusão de novos fabricantes, componentes e parâmetros técnicos sem comprometer a estrutura existente.
* Não presumir que uma base de dados destinada a drones possui cobertura completa de componentes para aviões, helicópteros ou jatos.
* Não presumir que modelos antigos ou fora de fabricação possuem especificações idênticas às versões atuais.
* Registrar o consumo dos motores a combustão e turbinas juntamente com suas respectivas condições de operação.
* Registrar torque e velocidade dos servos juntamente com suas respectivas tensões de alimentação.
* Registrar empuxo, corrente, rotação e potência juntamente com as condições dos ensaios.
* Distinguir resultados de simulações computacionais de resultados de ensaios experimentais.
* Verificar as permissões de reutilização de imagens, desenhos, arquivos CAD e demais materiais protegidos.

Considerações finais
Os parâmetros técnicos deste documento representam tanto os campos encontrados nas fontes pesquisadas quanto os campos desejáveis para a construção de uma base de dados universal.
Nem todos os fabricantes disponibilizam todos os parâmetros, desenhos dimensionais, arquivos CAD, informações de resistência mecânica ou resultados de desempenho.
As quantidades de componentes mencionadas nas bases online são referências da pesquisa realizada e poderão sofrer alterações.
As funcionalidades de cálculo deverão indicar claramente quando os resultados forem estimados ou quando não houver informações suficientes para uma conclusão confiável.
O objetivo principal é construir uma base de dados própria, completa, organizada, confiável e expansível, fundamentada na consulta de informações técnicas verificáveis, sem depender de serviços externos de integração.


## O que mudou na versão 2 (leitura da central)

- Fontes externas **só para consulta**; sem extração automatizada das plataformas, sem integração e sem contratar serviço. Levantamento página a página, com link, data e tipo da informação por parâmetro.
- FPV-DB: arquivos CSV e JSON oferecidos para baixar, CC BY 4.0 (conferir a licença e citar a fonte).
- eCalc: fonte complementar; a versão gratuita é limitada e não há download da base. Medidas mecânicas vêm dos catálogos dos fabricantes.
- Exportação só dos registros próprios. Conferir a permissão antes de reutilizar imagem, desenho ou CAD de terceiros: os modelos 3D são nossos, feitos a partir das medidas.
- Dado de drone não vale como cobertura de avião, helicóptero ou jato; torque e velocidade sempre com a tensão; ensaio separado de simulação.

---

# Complemento do Johann (27/12/2026)

"Quero poder posicionar livremente os componentes, usar mais de um motor, mais de um servo, todas as configurações possíveis, quero que implemente já o amparo estrutural para instalar estes componentes, já com os reforços necessários para impressão 3D."

## Leitura da central (não é frase dele)

- **Posição livre:** X, Y, Z e giro nos três eixos, por arraste ou número, em qualquer parte; sem limite de quantidade por tipo; espelhar para o outro lado opcional. A posição sugerida é só o ponto de partida; colisão ou componente para fora da casca avisa, não bloqueia.
- **Amparo:** cada categoria leva, no próprio dado, o que o apoio precisa: volume ocupado, folga, furação, saída de fio e do braço, sentido da carga e acesso. O apoio nasce do componente e se liga à casca, à longarina ou à caverna mais próxima; mover o componente deixa o apoio desatualizado (decisão 8 da estrutura).
- **Apoios:** berço de servo com tampa e furos; parede de fogo do motor, com furação e nervuras até a fuselagem; nacele ou suporte de motor na asa; bandeja de bateria com passagem de cinta e batente na frente; apoio de ESC com ventilação; apoio de receptor.
- **Impressão:** paredes em múltiplos da linha do bico, raio na raiz do reforço, rampas de até 45° para evitar suporte, orientação que não puxe o motor entre camadas, furo para parafuso ou inserto metálico, caber na mesa da P1S e da Kobra 3.
- **Resistência:** não prometer. Regras geométricas de reforço com fonte; conta de carga (empuxo, torque, peso com fator de carga) como estimativa à parte, dizendo as hipóteses.
- **Conflito a resolver na especificação:** a decisão 10 da estrutura recusa por enquanto asa com superfícies móveis ou winglet, mas servo de aileron pede justamente essa asa. A E5 (superfícies na estrutura) passa a ser pré-requisito do berço de servo na asa e sobe na fila.
- **Ordem sugerida:** E6a e E6b (estrutura no documento) → componentes na Aeronave → amparo na fuselagem (motor, bateria, ESC, receptor, servos da cauda) → E5 → amparo na asa (servos, motores na asa).

## Autorização de gravação no Drive (27/12/2026)

À pergunta da central "Posso gravar os modelos dos componentes na pasta WJPDM_ENTRADA do seu Drive, só nela e só para isso?", o Johann respondeu: "Gravar em WJPDM_ENTRADA". Vale só para criar os modelos deste pedido nessa pasta; não apagar nem alterar o que já está lá, nem mexer em outra pasta.
