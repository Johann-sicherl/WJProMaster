// Contas do painel da Carenagem (src/aeronave/painelCarenagem.ts): o que ele recusa antes do OK e os textos. As recusas
// são comparadas com o motor (src/aeronave/carenagem.ts) onde ele as dá sem o kernel.
import { calcularCarenagem, leitorRegrado, poseDaAsa } from "../src/aeronave/carenagem";
import { impedimentos, opcoesDeParte, semPrefixo, textoUsado } from "../src/aeronave/painelCarenagem";
import type { FeatureCarenagem, FeatureFuselagem } from "../src/aeronave/tipos";
import { novaFeature, type FeatureAsa } from "../src/model";

let falhas = 0, total = 0;
const ok = (nome: string, cond: boolean, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

const asa = novaFeature("asa", 1) as FeatureAsa;
const fus = novaFeature("fuselagem", 1) as FeatureFuselagem;
const c = { ...(novaFeature("carenagem", 1) as FeatureCarenagem), asa: asa.id, fuselagem: fus.id };
const textos = (x: Partial<FeatureCarenagem> = {}, partes = [asa, fus] as (FeatureAsa | FeatureFuselagem)[]) =>
  impedimentos({ ...c, ...x }, partes).map((i) => `${i.campo}: ${i.texto}`);

ok("asa e fuselagem prontas: nada impede", textos().length === 0, textos().join(" | "));
ok("grupo sem partes: diz que falta criar as duas", textos({ asa: "", fuselagem: "" }, []).join(" ") === "asa: A aeronave ainda não tem asa. Crie uma antes. fuselagem: A aeronave ainda não tem fuselagem. Crie uma antes.");
ok("asa vazia: pede a escolha", textos({ asa: "" }).join() === "asa: Falta escolher a asa.");
ok("fuselagem que sumiu: pede a escolha", textos({ fuselagem: "x" }).join() === "fuselagem: Falta escolher a fuselagem.");
ok("asa suprimida: avisa com o nome", textos({}, [{ ...asa, suprimida: true }, fus])[0]?.includes(`${asa.nome} está suprimida`) === true);

const extrusao: FeatureFuselagem = { ...fus, modo: "extrusao" };
ok("fuselagem por extrusão: avisa", textos({}, [asa, extrusao]).some((t) => t.startsWith("fuselagem:") && t.includes("extrusão")));
let motor = "";
try {
  calcularCarenagem(c, leitorRegrado(asa), poseDaAsa(asa), extrusao);
} catch (e) {
  motor = (e as Error).message;
}
ok("o motor recusa a mesma extrusão", motor.includes("extrusão"), motor);

const tres = [...asa.estacoes, { ...asa.estacoes[asa.estacoes.length - 1], y: 1e4 }];
const suave: FeatureAsa = { ...asa, transicao: "suave", estacoes: tres.length > 2 ? tres : [...tres, tres[0]] };
ok("asa suave de três ou mais estações: avisa", textos({}, [suave, fus]).some((t) => t.startsWith("asa:") && t.includes("suave")));
ok("asa suave de duas estações: não avisa", textos({}, [{ ...suave, estacoes: suave.estacoes.slice(0, 2) }, fus]).length === 0);
ok("asa regrada de três estações: não avisa", textos({}, [{ ...suave, transicao: "regrada" }, fus]).length === 0);
ok("asa suave guiada por curvas: fica com o kernel", textos({}, [{ ...suave, guiada: true, curvaAtaque: { tipo: "esboco" } as never }, fus]).length === 0);

ok("raio zero só impede no tamanho digitado", textos({ automatica: false, raio: 0 }).join().startsWith("raio:") && textos({ automatica: true, raio: 0 }).length === 0);

ok("seleção com escolha válida não tem linha vazia", opcoesDeParte([asa], asa.id, "asa").length === 1);
ok("seleção vazia abre com \"Escolha a asa…\"", opcoesDeParte([asa], "", "asa")[0].join() === ",Escolha a asa…");
ok("sem asa no grupo a caixa diz isso", opcoesDeParte([], "", "asa")[0][1] === "Nenhuma asa na aeronave");
ok("parte suprimida aparece marcada", opcoesDeParte([{ ...asa, suprimida: true }], asa.id, "asa")[0][1] === `${asa.nome} (suprimida)`);
ok("aviso perde o prefixo e ganha maiúscula", semPrefixo("Carenagem: o perfil passa") === "O perfil passa" && semPrefixo("A carenagem encolheu") === "A carenagem encolheu");
ok("tamanho usado em mm com vírgula", textoUsado({ raio: 6.9, cauda: 12.94 }) === "Em uso: raio 6,9 mm e cauda 12,9 mm.");
ok("sem tamanho calculado, diz quando aparece", textoUsado().includes("aparecem quando"));

console.log(`\n${total - falhas}/${total} passaram`);
if (falhas) process.exit(1);
