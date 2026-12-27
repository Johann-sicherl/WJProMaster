// Teste das contas da tela de superfícies e winglet (src/aeronave/telaSuperficies.ts) em Node, sem kernel: o que o "+"
// cria passa no motor, a recusa sai em frase com o que fazer, o winglet de cada forma cabe e os contornos do desenho.
import { paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { partesDoModelo, trocarCauda, type ParteAsa } from "../src/aeronave/modelos";
import {
  comSaida, conferirNaTela, contornosDasSuperficies, desenhoDoWinglet, FORMAS, mudarTipo, novaSuperficie, novoWinglet, plantaDaAsa,
  recusaDoWinglet, superficieNaPonta, tiposOferecidos, usarPerfilNoWinglet, type AsaDaTela,
} from "../src/aeronave/telaSuperficies";
import { campoDaMensagem } from "../src/ui/painelSuperficies";
import { campoDaRecusa } from "../src/ui/painelWinglet";
import type { Superficie } from "../src/aeronave/tipos";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const asa = (): AsaDaTela => {
  const p = paramAsaPadrao();
  p.estacoes.forEach((_, i) => usarPerfil(p, i, perfilNaca("2412")));
  return p as unknown as AsaDaTela;
};

// cada tipo, sozinho numa asa padrão, nasce aceito
for (const tipo of tiposOferecidos(asa())) {
  const f = asa(), s = novaSuperficie(f, tipo);
  if (tipo === "freio") verdade("freio novo já traz a articulação", s.posicao === 60);
  f.superficies = [s];
  const c = conferirNaTela(f)!;
  verdade(`novo ${tipo} cabe`, !c.falhas.size, `${s.de}–${s.ate} ${s.corda}% ${[...c.falhas.values()]}`);
}
// aileron e flap juntos, sem se sobrepor
{
  const f = asa();
  for (const t of ["flap", "aileron"] as const) f.superficies = [...(f.superficies ?? []), novaSuperficie(f, t)];
  verdade("flap e aileron juntos sem recusa", !conferirNaTela(f)!.falhas.size, JSON.stringify(f.superficies!.map((s) => [s.id, s.de, s.ate])));
  verdade("ids diferentes", f.superficies![0].id !== f.superficies![1].id);
  verdade("aileron contrário, flap igual", f.superficies![0].ladoOposto === "igual" && f.superficies![1].ladoOposto === "contrario");
  const [a, b] = contornosDasSuperficies(f, plantaDaAsa(f));
  const pl = plantaDaAsa(f), em = (z: number, k: number) => pl[0].x + ((pl[1].x - pl[0].x) * z) / 500 + ((pl[0].corda + ((pl[1].corda - pl[0].corda) * z) / 500) * k);
  verdade("contorno do flap: de 75 % da corda até a fuga", Math.abs(a.pontos[0][1] - em(40, 0.75)) < 1e-9 && Math.abs(a.pontos[2][1] - em(260, 1)) < 1e-9, JSON.stringify(a.pontos));
  verdade("contorno do aileron no trecho dele", b.pontos[0][0] === f.superficies![1].de);
  // recusas com o que fazer
  const s = f.superficies![1];
  s.ate = 900;
  const c = conferirNaTela(f)!;
  verdade("fora da envergadura: diz a ponta", /ponta da asa fica a 500 mm/.test(c.falhas.get(s.id) ?? ""), c.falhas.get(s.id));
  verdade("mensagem mora no Fim", campoDaMensagem(c.falhas.get(s.id)!) === "ate");
  s.de = 100;
  s.ate = 400;
  const o = conferirNaTela(f)!.falhas.get(s.id) ?? "";
  verdade("sobreposta: manda mudar o trecho", /Mude o início ou o fim/.test(o), o);
  verdade("folga mora na folga", campoDaMensagem("Flap 1: a folga vai de 0,1 mm a 5 mm.") === "folga");
  verdade("corda mora na corda", campoDaMensagem("Flap 1: a corda vai de 5 a 60 % da corda da asa.") === "corda");
  verdade("sem saída extra quando o motor já diz", comSaida("Flap 1: Aumente a folga.") === "Flap 1: Aumente a folga.");
}
// com fenda: os quatro tipos, avanço e descida calculados, frestas e recusas no campo certo
{
  const oferecidos = tiposOferecidos(asa());
  verdade("o + oferece os quatro com fenda", ["flapFenda", "flapFowler", "slat", "slot"].every((t) => oferecidos.includes(t as never)));
  const f = asa();
  for (const t of ["flap", "aileron", "slat"] as const) f.superficies = [...(f.superficies ?? []), novaSuperficie(f, t)];
  verdade("slat convive com flap e aileron", !conferirNaTela(f)!.falhas.size, JSON.stringify([...conferirNaTela(f)!.falhas.values()]));
  const [a] = contornosDasSuperficies({ ...f, superficies: [f.superficies![2]] }, plantaDaAsa(f));
  const pl = plantaDaAsa(f);
  verdade("contorno do slat no bordo de ataque", a.pontos[0][1] < pl[0].corda * 0.2, JSON.stringify(a.pontos));
  for (const tipo of ["flapFowler", "slat"] as const) {
    const g = asa(), s = novaSuperficie(g, tipo);
    g.superficies = [s];
    const p = conferirNaTela(g)!.posicoes.get(s.id)!;
    verdade(`${tipo}: calculados e três frestas`, s.avanco === undefined && p.avanco > 1 && p.descida > 0 && p.frestas.every((x) => x >= s.folga * 0.95), JSON.stringify(p));
    s.avanco = Math.round(p.avanco * 5) / 10;
    const q = conferirNaTela(g)!.posicoes.get(s.id);
    verdade(`${tipo}: avanço digitado vale`, !!q && Math.abs(q.avanco - s.avanco) < 0.05, JSON.stringify(q));
    s.avanco = 999;
    const m = conferirNaTela(g)!.falhas.get(s.id) ?? "";
    verdade(`${tipo}: avanço demais recusado no campo do avanço`, campoDaMensagem(m) === "avanco", m);
    s.avanco = q?.avanco;
    s.descida = 999;
    const d = conferirNaTela(g)!.falhas.get(s.id) ?? "";
    verdade(`${tipo}: descida demais recusada no campo da descida`, campoDaMensagem(d) === "descida", d);
    mudarTipo(s, "flapFenda");
    verdade(`${tipo} → com fenda: avanço e descida saem`, s.avanco === undefined && s.descida === undefined);
  }
  const s: Superficie = { id: 1, tipo: "slat", de: 100, ate: 300, corda: 15, folga: 0.5, deflexao: 20, ladoOposto: "igual" };
  mudarTipo(s, "slot");
  verdade("slat → slot: deflexão zera", s.deflexao === 0);
}
// mudar o tipo traz os campos para dentro da faixa
{
  const s: Superficie = { id: 1, tipo: "aileron", de: 0, ate: 100, corda: 58, folga: 0.5, deflexao: -40, ladoOposto: "contrario" };
  mudarTipo(s, "freio");
  verdade("aileron → freio: corda e abertura na faixa", s.corda === 15 && s.deflexao === 0 && s.ladoOposto === "igual" && s.posicao === 60, JSON.stringify(s));
}
// winglet: toda forma nasce aceita e tem desenho
for (const [forma] of FORMAS) {
  const f = asa(), w = novoWinglet(f, forma), r = recusaDoWinglet(f, w), d = desenhoDoWinglet(w, { x: 0, corda: 200 });
  const numeros = [...d.frente.flat(2), ...d.cima.flat(2)];
  verdade(`winglet ${forma} cabe e desenha`, r === null && numeros.length > 0 && numeros.every(Number.isFinite), r ?? "");
}
{
  const f = asa();
  f.winglet = novoWinglet(f, "inclinado");
  f.winglet.altura = 150;
  const g = novoWinglet(f, "vertical", f.winglet);
  verdade("trocar de forma aproveita a altura", g.altura === 150 && g.forma === "vertical");
  f.winglet.raio = 1;
  const r = recusaDoWinglet(f, f.winglet)!;
  verdade("raio pequeno: diz o mínimo, no campo do raio", /mínimo/.test(r) && campoDaRecusa(r) === "raio", r);
  f.ponta = "arredondada";
  verdade("ponta arredondada: manda trocar", /troque/.test(recusaDoWinglet(f, f.winglet)!));
  f.ponta = "reta";
  f.superficies = [{ id: 1, tipo: "aileron", de: 300, ate: 500, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario" }];
  verdade("superfície até a ponta tira o winglet, com o que fazer", !!superficieNaPonta(f) && /Termine a superfície antes/.test(recusaDoWinglet(f, f.winglet)!));
  usarPerfilNoWinglet(f as never, perfilNaca("0010"));
  const nomes = f.perfis.map((p) => p.nome);
  verdade("perfil do winglet guardado junto com o das estações", nomes.includes("NACA 0010") && nomes.includes("NACA 2412"), nomes.join());
  usarPerfilNoWinglet(f as never, perfilNaca("2412"));
  verdade("volta ao da estação: o do winglet sai", f.perfis.length === 1);
}

// trocar a cauda leva o winglet dela, com o perfil
{
  const partes = partesDoModelo("convencional");
  const est = partes.find((p): p is ParteAsa => p.tipo === "asa" && p.papel === "estabilizador")!;
  est.winglet = { forma: "vertical", altura: 40, inclinacao: 90, raio: 10, enflechamento: 0, cordaPonta: 40, torcao: 0, perfil: est.estacoes[0].perfil };
  usarPerfilNoWinglet(est as never, perfilNaca("0006"));
  const nova = trocarCauda(partes, "t").partes.find((p): p is ParteAsa => p.tipo === "asa" && p.papel === "estabilizador")!;
  const perfil = nova.perfis.find((x) => x.id === nova.winglet?.perfil);
  verdade("troca de cauda mantém o winglet e o perfil dele", nova.winglet?.forma === "vertical" && perfil?.nome === "NACA 0006", perfil?.nome);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
