import { anguloFaces, distanciaFacesParalelas, textoAnguloPrincipal, textoDistanciaSelecao } from "../src/distanciaFaces";
import type { Referencia, Vec3 } from "../src/model";

let falhas = 0;
const ok = (c: boolean, m: string) => { if (!c) { falhas++; console.error("FALHA:", m); } else console.log("ok:", m); };
const face = (centro: Vec3, normal: Vec3 | undefined, geom: "plano" | "cilindro" = "plano"): Extract<Referencia, { tipo: "face" }> =>
  ({ tipo: "face", ass: { geom, centro, area: 100, normal } });

// caixa 20 × 12,5 × 8: faces +Z (z=8) e −Z (z=0); +Y (y=12,5) e −Y (y=0)
const topo = face([10, 6.25, 8], [0, 0, 1]), base = face([10, 6.25, 0], [0, 0, -1]);
const frente = face([10, 0, 4], [0, -1, 0]), fundo = face([10, 12.5, 4], [0, 1, 0]);
ok(distanciaFacesParalelas(topo, base) === 8, "opostas (normais contrárias): 8");
ok(distanciaFacesParalelas(fundo, frente) === 12.5, "opostas em Y: 12,5");
ok(distanciaFacesParalelas(topo, face([3, 3, 2], [0, 0, 1])) === 6, "mesmo sentido: 6 (centro deslocado no plano não muda)");
ok(distanciaFacesParalelas(topo, face([0, 0, 8], [0, 0, 1])) === 0, "coplanares: 0");
ok(distanciaFacesParalelas(topo, frente) === null, "perpendiculares: nada");
const inclinada = (g: number): Vec3 => [0, Math.sin((g * Math.PI) / 180), Math.cos((g * Math.PI) / 180)];
ok(distanciaFacesParalelas(topo, face([0, 0, 0], inclinada(0.005))) !== null, "0,005° ainda paralela");
ok(distanciaFacesParalelas(topo, face([0, 0, 0], inclinada(0.02))) === null, "0,02° não é paralela");
ok(distanciaFacesParalelas(topo, face([0, 0, 0], [0, 0, 5])) === 8, "normal não unitária normalizada");
ok(distanciaFacesParalelas(topo, face([0, 0, 0], undefined)) === null, "sem normal: nada");
ok(distanciaFacesParalelas(topo, face([0, 0, 0], [0, 0, 1], "cilindro")) === null, "cilindro: nada");

ok(textoDistanciaSelecao([topo, base]) === "Distância 8 mm", "texto 8");
ok(textoDistanciaSelecao([frente, fundo]) === "Distância 12,5 mm", "texto 12,5 (vírgula pt-BR)");
ok(textoDistanciaSelecao([topo, face([0, 0, 8 - 1.23456], [0, 0, 1])]) === "Distância 1,235 mm", "até 3 casas");
ok(textoDistanciaSelecao([topo, face([0, 0, 8 - 1234.5], [0, 0, 1])]) === "Distância 1.234,5 mm", "milhar pt-BR");
ok(textoDistanciaSelecao([topo]) === null && textoDistanciaSelecao([topo, base, frente]) === null, "só com exatamente duas");
ok(textoDistanciaSelecao([topo, frente]) === "Ângulo 90°", "perpendiculares: Ângulo 90°");
const f35 = face([0, 0, 0], inclinada(35));
ok(textoDistanciaSelecao([topo, f35]) === "Ângulo 35°", "35° entre os planos");
ok(textoDistanciaSelecao([base, f35]) === "Ângulo 35°", "normais opostas: continua 35° (0°–90°, como o Medir)");
ok(textoDistanciaSelecao([topo, face([0, 0, 0], inclinada(35.126))]) === "Ângulo 35,13°", "até 2 casas, vírgula pt-BR");
ok(Math.abs(anguloFaces(topo, face([0, 0, 0], inclinada(145)))! - 35) < 1e-9, "145° entre normais = 35° entre planos");
ok(anguloFaces(topo, face([0, 0, 0], [0, 0, 1], "cilindro")) === null, "cilindro: sem ângulo");
ok(textoDistanciaSelecao([topo, { tipo: "vertice", p: [0, 0, 0] }]) === null, "face + vértice: texto normal");
// Propriedades de seção: principais iguais → não há um eixo 1
ok(textoAnguloPrincipal({ I1: 1000, I2: 1000, angulo: 0 }) === "qualquer", "I1 = I2: qualquer");
ok(textoAnguloPrincipal({ I1: 1e6, I2: 1e6 - 0.5, angulo: 0 }) === "qualquer", "diferença de ruído (5e−7): qualquer");
ok(textoAnguloPrincipal({ I1: 1e6, I2: 1e6 - 2, angulo: 0 }) === "0°", "diferença real (2e−6): mostra o ângulo");
ok(textoAnguloPrincipal({ I1: 2000, I2: 500, angulo: 0 }) === "0°", "retângulo alinhado: 0°");
ok(textoAnguloPrincipal({ I1: 2000, I2: 500, angulo: -33.456 }) === "-33,46°", "até 2 casas, vírgula pt-BR");
if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1); }
console.log("distância entre faces: tudo certo");
