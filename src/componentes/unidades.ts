// Unidades da base de componentes: conversão, leitura do texto da fonte ("2.4 in", "9,4 kgf·cm") e escrita na tela.
// Cada campo guarda o valor na unidade de `CAMPOS`; aqui estão as outras em que a tela pode mostrar.

interface Unidade {
  /** quantas unidades-base valem 1 desta */
  fator: number;
  /** somado antes do fator (°F) */
  soma?: number;
  /** outras escritas aceitas na leitura */
  nomes?: string[];
}

const LBF = 4.4482216152605;
const KGF = 9.80665;
const POL = 25.4;

/** Uma tabela por grandeza; a conversão só existe dentro da mesma tabela. */
const GRANDEZAS: Record<string, Record<string, Unidade>> = {
  comprimento: { mm: { fator: 1 }, cm: { fator: 10 }, m: { fator: 1000 }, pol: { fator: POL, nomes: ["in", "inch", "inches", '"', "”", "″"] }, pés: { fator: 12 * POL, nomes: ["ft"] } },
  massa: { g: { fator: 1, nomes: ["gr", "gf"] }, kg: { fator: 1000 }, oz: { fator: 28.349523125 }, lb: { fator: 453.59237, nomes: ["lbs"] } },
  area: { "mm²": { fator: 1, nomes: ["mm2"] }, "cm²": { fator: 100, nomes: ["cm2"] }, "pol²": { fator: POL * POL, nomes: ["in²", "in2"] } },
  volume: { "cm³": { fator: 1, nomes: ["cm3", "cc", "ml"] }, L: { fator: 1000 }, "pol³": { fator: (POL / 10) ** 3, nomes: ["in³", "in3", "cu·in"] }, "fl oz": { fator: 29.5735295625 } },
  tensao: { V: { fator: 1, nomes: ["vdc"] }, mV: { fator: 1e-3 } },
  corrente: { A: { fator: 1, nomes: ["amp", "amps"] }, mA: { fator: 1e-3 } },
  potencia: { W: { fator: 1, nomes: ["watt", "watts"] }, kW: { fator: 1000 }, cv: { fator: 735.49875, nomes: ["ps"] }, hp: { fator: 745.69987158227, nomes: ["bhp"] } },
  energia: { Wh: { fator: 1 }, J: { fator: 1 / 3600 }, kJ: { fator: 1000 / 3600 } },
  energiaEspecifica: { "Wh/kg": { fator: 1 } },
  capacidade: { mAh: { fator: 1 }, Ah: { fator: 1000 } },
  resistencia: { "mΩ": { fator: 1, nomes: ["mohm", "mohms"] }, "Ω": { fator: 1000, nomes: ["ohm", "ohms"] } },
  frequencia: { Hz: { fator: 1 }, kHz: { fator: 1e3 }, MHz: { fator: 1e6 }, GHz: { fator: 1e9 } },
  tempo: { s: { fator: 1, nomes: ["sec", "seg"] }, ms: { fator: 1e-3 }, "µs": { fator: 1e-6, nomes: ["us", "usec", "µsec"] }, min: { fator: 60 }, h: { fator: 3600, nomes: ["hr", "hrs"] } },
  rotacao: { RPM: { fator: 1, nomes: ["r/min"] } },
  kv: { "RPM/V": { fator: 1, nomes: ["kv"] } },
  torque: {
    "N·m": { fator: 1, nomes: ["nm"] },
    "N·cm": { fator: 0.01, nomes: ["ncm"] },
    "mN·m": { fator: 1e-3 },
    "kgf·cm": { fator: KGF / 100, nomes: ["kg·cm", "kgcm", "kg/cm"] },
    "gf·cm": { fator: KGF / 1e5, nomes: ["g·cm"] },
    "ozf·pol": { fator: (LBF / 16) * (POL / 1000), nomes: ["oz·in", "ozf·in", "oz·pol"] },
    "lbf·pol": { fator: LBF * (POL / 1000), nomes: ["lb·in", "lbf·in", "in·lb"] },
  },
  torquePorCorrente: { "N·m/A": { fator: 1, nomes: ["nm/a"] }, "mN·m/A": { fator: 1e-3, nomes: ["mnm/a"] } },
  forca: { N: { fator: 1 }, kgf: { fator: KGF, nomes: ["kg"] }, gf: { fator: KGF / 1000, nomes: ["g"] }, lbf: { fator: LBF, nomes: ["lb", "lbs"] }, ozf: { fator: LBF / 16, nomes: ["oz"] } },
  velocidadeServo: { "s/60°": { fator: 1, nomes: ["sec/60°", "seg/60°", "s/60", "sec/60", "s/60deg", "sec/60deg", "s", "sec"] } },
  velocidadeAngular: { "°/s": { fator: 1, nomes: ["graus/s", "deg/s"] }, "rad/s": { fator: 180 / Math.PI } },
  velocidade: { "m/s": { fator: 1 }, "km/h": { fator: 1 / 3.6 }, mph: { fator: 0.44704 }, "pés/s": { fator: 0.3048, nomes: ["ft/s"] } },
  angulo: { "°": { fator: 1, nomes: ["graus", "deg", "º"] }, rad: { fator: 180 / Math.PI } },
  temperatura: { "°C": { fator: 1, nomes: ["c", "ºc"] }, "°F": { fator: 5 / 9, soma: -32, nomes: ["f", "ºf"] } },
  pressao: { Pa: { fator: 1 }, kPa: { fator: 1e3 }, bar: { fator: 1e5 }, psi: { fator: 6894.757293168 } },
  consumoVolume: { "ml/min": { fator: 1 }, "ml/h": { fator: 1 / 60 }, "L/h": { fator: 1000 / 60 }, "fl oz/min": { fator: 29.5735295625, nomes: ["oz/min"] } },
  consumoMassa: { "g/min": { fator: 1 }, "g/h": { fator: 1 / 60 }, "kg/h": { fator: 1000 / 60 }, "kg/min": { fator: 1000 } },
  consumoPorPotencia: { "g/kWh": { fator: 1, nomes: ["g/kw·h"] } },
  consumoPorEmpuxo: { "kg/(N·h)": { fator: 1, nomes: ["kg/n/h", "kg/nh"] }, "kg/(kgf·h)": { fator: 1 / KGF, nomes: ["kg/kgf/h", "kg/kg/h"] } },
  vazao: { "kg/s": { fator: 1 }, "g/s": { fator: 1e-3 } },
  inercia: { "kg·m²": { fator: 1, nomes: ["kg·m2"] }, "g·cm²": { fator: 1e-7, nomes: ["g·cm2"] }, "g·mm²": { fator: 1e-9, nomes: ["g·mm2"] } },
  porcentagem: { "%": { fator: 1 } },
  taxaC: { C: { fator: 1 } },
  bitola: { AWG: { fator: 1 } },
  passos: { passos: { fator: 1, nomes: ["steps"] } },
};

/** "kg-cm", "kg.cm", "Kg*cm" e "kg cm" viram a mesma escrita. */
const chaveDe = (u: string): string =>
  u.trim().toLowerCase().replace(/\u03bc/g, "µ").replace(/\u2126/g, "ω").replace(/(?<=[a-z²³])(?:\s*[-.*×•⋅·]\s*|\s+)(?=[a-z])/g, "·");

const achar = (grandeza: string, escrita: string): string | undefined => {
  const tabela = GRANDEZAS[grandeza];
  // maiúscula importa em "mW" × "MW": primeiro a escrita exata
  if (Object.hasOwn(tabela, escrita)) return escrita;
  const k = chaveDe(escrita);
  return Object.keys(tabela).find((u) => chaveDe(u) === k || tabela[u].nomes?.some((n) => chaveDe(n) === k));
};

const grandezaDe = (unidade: string): string | undefined => Object.keys(GRANDEZAS).find((g) => Object.hasOwn(GRANDEZAS[g], unidade));

/** Unidades em que um campo pode aparecer; a do campo vem primeiro. Campo sem unidade: lista vazia. */
export function unidadesPara(unidade: string): string[] {
  const g = grandezaDe(unidade);
  return g ? [unidade, ...Object.keys(GRANDEZAS[g]).filter((u) => u !== unidade)] : [];
}

/** Converte entre unidades da mesma grandeza; grandezas diferentes ou unidade desconhecida: erro. */
export function converter(v: number, de: string, para: string): number {
  if (de === para) return v;
  const g = grandezaDe(de);
  const a = g ? GRANDEZAS[g][de] : undefined;
  const b = g && Object.hasOwn(GRANDEZAS[g], para) ? GRANDEZAS[g][para] : undefined;
  if (!a || !b) throw new Error(`Sem conversão de "${de}" para "${para}"`);
  return ((v + (a.soma ?? 0)) * a.fator) / b.fator - (b.soma ?? 0);
}

/** s/60° ↔ °/s: a conta é a mesma nos dois sentidos. */
export const inverterVelocidadeServo = (v: number): number => 60 / v;

/** Número escrito à mão ou copiado: vírgula ou ponto decimal. Com os dois, o último é o decimal; só um, uma vez, é decimal. */
export function lerNumero(texto: string): number | undefined {
  const t = texto.trim().replace(/\u2212/g, "-");
  if (!/^[+-]?(\d[\d.,]*|[.,]\d+)$/.test(t)) return undefined;
  const dec = Math.max(t.lastIndexOf(","), t.lastIndexOf("."));
  if (dec < 0) return Number(t);
  const sinal = t[dec];
  const outro = sinal === "," ? "." : ",";
  const repetido = t.indexOf(sinal) !== dec;
  if (repetido && t.includes(outro)) return undefined;
  const limpo = repetido ? t.split(sinal).join("") : t.split(outro).join("").replace(sinal, ".");
  const n = Number(limpo);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * "2.4 in" num campo em mm → 60,96. Sem unidade no texto, vale a do campo.
 * Indefinido quando não dá para ler ("10×5", "1/4 in") ou a unidade é de outra grandeza.
 */
export function lerMedida(texto: string, unidade: string): number | undefined {
  const m = texto.trim().replace(/^[≈~]\s*/, "").match(/^([+\-\u2212]?[\d.,]+)\s*(.*)$/s);
  const n = m ? lerNumero(m[1]) : undefined;
  if (!m || n === undefined) return undefined;
  const escrita = m[2].trim();
  if (!escrita) return n;
  const g = grandezaDe(unidade);
  const u = g ? achar(g, escrita) : undefined;
  return u ? converter(n, u, unidade) : undefined;
}

/** Número em pt-BR com até 4 algarismos significativos, sem cortar a parte inteira e sem ponto de milhar. */
export function numeroBR(v: number, significativos = 4): string {
  if (!Number.isFinite(v)) return "—";
  if (v !== 0 && Math.abs(v) < 1e-4) return v.toExponential(2).replace(".", ",");
  const inteiros = v === 0 ? 1 : Math.floor(Math.log10(Math.abs(v))) + 1;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: Math.max(0, significativos - inteiros), useGrouping: false });
}

/** Texto da tela: "≈ 2,942 N·m", na unidade pedida ou na do campo. */
export function textoMedida(v: number, unidade: string, opcoes: { em?: string; aprox?: boolean } = {}): string {
  const em = opcoes.em ?? unidade;
  const junto = em === "°" || em === "%";
  return `${opcoes.aprox ? "≈ " : ""}${numeroBR(converter(v, unidade, em))}${em ? `${junto ? "" : " "}${em}` : ""}`;
}
