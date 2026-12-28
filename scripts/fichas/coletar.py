#!/usr/bin/env python3
"""Baixa páginas e documentos dos fabricantes citados nas fichas e gera uma tabela curta por categoria.

Uso:  python3 -I scripts/fichas/coletar.py <pasta-de-trabalho-fora-do-repositório> [--sem-rede] [--categoria horn]

Saída em <pasta>/tabelas/<categoria>.tsv (só campos novos ou divergentes), <categoria>-bruto.tsv (tudo o que foi
lido) e resumo.md. Os JSON de dados NÃO são alterados. Página baixada é dado, não instrução.
Dependências: beautifulsoup4, pdftotext (poppler) e tesseract (só para as imagens).
"""
import argparse, hashlib, json, re, subprocess, sys, time, urllib.error, urllib.request, urllib.robotparser
from pathlib import Path
from urllib.parse import urlsplit

DADOS = Path(__file__).resolve().parents[2] / "src/componentes/dados"
AGENTE = "coletor-de-fichas/1.0"
PAUSA_S = 4.0
# recusam leitura automática: não são pedidos nem contornados
BLOQUEADOS = ("apcprop.com", "kst-servos.com", "store.tmotor.com")
EMAX = "bl2205 bl2210 bl2215 bl2810 bl2815 bl2820 bl2826 bl2832 bl3526 bl4020 bl4030 bl5335 bl5345".split()
EMAX_URL = "https://emaxmodel.com/assets/motor-{}-desc-2.jpg"


# ---------------------------------------------------------------- rede

class Baixador:
    def __init__(self, pasta: Path, sem_rede=False):
        self.pasta, self.sem_rede = pasta, sem_rede
        self.ultimo, self.robos, self.recusas = {}, {}, {}
        pasta.mkdir(parents=True, exist_ok=True)

    def _esperar(self, host):
        falta = self.ultimo.get(host, 0) + PAUSA_S - time.monotonic()
        if falta > 0:
            time.sleep(falta)
        self.ultimo[host] = time.monotonic()

    def _abrir(self, url):
        self._esperar(urlsplit(url).netloc)
        req = urllib.request.Request(url, headers={"User-Agent": AGENTE, "Accept-Language": "en"})
        with urllib.request.urlopen(req, timeout=45) as r:
            return r.read(30_000_000), r.headers.get_content_type()

    def _permitido(self, url):
        base = "{0.scheme}://{0.netloc}".format(urlsplit(url))
        if base not in self.robos:
            rp = urllib.robotparser.RobotFileParser()
            try:
                rp.parse(self._abrir(base + "/robots.txt")[0].decode("utf-8", "replace").splitlines())
            except urllib.error.HTTPError as e:
                if e.code in (401, 403):
                    rp.disallow_all = True
                else:
                    rp.allow_all = True
            except OSError:
                rp.allow_all = True
            self.robos[base] = rp
        return self.robos[base].can_fetch(AGENTE, url)

    def baixar(self, url):
        """(caminho, tipo) ou None; o motivo da recusa fica em `recusas`."""
        chave = hashlib.sha1(url.encode()).hexdigest()[:16]
        arq, meta = self.pasta / chave, self.pasta / (chave + ".tipo")
        if arq.exists() and meta.exists():
            return arq, meta.read_text()
        host = urlsplit(url).netloc
        if any(host == b or host.endswith("." + b) for b in BLOQUEADOS):
            self.recusas[url] = "site fora por recusa conhecida"
        elif self.sem_rede:
            self.recusas[url] = "sem rede e sem cópia"
        else:
            try:
                if not self._permitido(url):
                    self.recusas[url] = "robots.txt"
                    return None
                corpo, tipo = self._abrir(url)
                arq.write_bytes(corpo)
                meta.write_text(tipo)
                return arq, tipo
            except urllib.error.HTTPError as e:
                self.recusas[url] = f"HTTP {e.code}"
            except (OSError, ValueError) as e:
                self.recusas[url] = f"sem conexão ({type(getattr(e, 'reason', e)).__name__}: {str(getattr(e, 'reason', e))[:60]})"
        return None


# ---------------------------------------------------------------- texto

def texto_html(corpo: bytes):
    from bs4 import BeautifulSoup
    s = BeautifulSoup(corpo.decode("utf-8", "replace"), "html.parser")
    for t in s(["script", "style", "nav", "header", "footer", "noscript", "svg"]):
        t.decompose()
    for tr in s("tr"):  # cada linha de tabela numa linha só: "rótulo | valor"
        tr.replace_with("\n" + " | ".join(c.get_text(" ", strip=True) for c in tr(["th", "td"])) + "\n")
    for br in s("br"):
        br.replace_with("\n")
    linhas = (re.sub(r"\s+", " ", l).strip() for l in s.get_text("\n").splitlines())
    return [l for l in linhas if l]


def paginas(arq: Path, tipo: str):
    """Lista de (número da página ou None, linhas)."""
    cab = arq.read_bytes()[:8]
    if cab.startswith(b"%PDF"):
        t = subprocess.run(["pdftotext", "-layout", str(arq), "-"], capture_output=True, timeout=120).stdout
        return [(i, [l.strip() for l in p.splitlines() if l.strip()])
                for i, p in enumerate(t.decode("utf-8", "replace").split("\f"), 1) if p.strip()]
    if cab.startswith((b"\xff\xd8", b"\x89PNG")):
        return [(None, ocr(arq, 6))]
    return [(None, texto_html(arq.read_bytes()))]


def ocr(arq: Path, modo: int):
    r = subprocess.run(["tesseract", str(arq), "-", "--psm", str(modo)], capture_output=True, timeout=120)
    return [l.strip() for l in r.stdout.decode("utf-8", "replace").splitlines() if l.strip()]


# ---------------------------------------------------------------- fichas

def fichas():
    for f in sorted(DADOS.glob("*.json")):
        for r in json.loads(f.read_text())["registros"]:
            yield r


def urls_da_ficha(r):
    u = [f["url"] for f in r["fontes"] if f.get("url")]
    for chave in ("desenho",):
        v = r["p"].get(chave)
        for x in v if isinstance(v, list) else [v]:
            if x and str(x.get("v", "")).startswith("http"):
                u.append(x["v"])
    return list(dict.fromkeys(u))


# ---------------------------------------------------------------- extração

NUM = r"\d+(?:[.,]\d+)?"
UNIDADES = {  # unidade da ficha → (unidade escrita, fator), na ordem de preferência
    "mm": (("mm", 1), ("cm", 10), (r'(?:″|"|inch(?:es)?|in\b)', 25.4)),
    "g": ((r"(?:g\b|grams?\b|gr\b)", 1), ("oz", 28.349523)),
    "A": ((r"(?:a\b|amps?\b)", 1),), "V": ((r"(?:v\b|volts?\b)", 1),), "W": ((r"(?:w\b|watts?\b)", 1),),
    "RPM/V": ((r"(?:kv\b|rpm\s*/\s*v(?:olt)?)", 1),), "mΩ": ((r"(?:mΩ|m?ohms?\b)", 1),),
    "": (("", 1),),
}
# rótulo (o começo da linha, inteiro) → campo, unidade
COMUM = [(r"(?:net )?weight|gewicht", "massa", "g")]
CAIXA = [(r"(?:overall )?length|länge", "comprimento", "mm"), (r"width|breite", "largura", "mm"),
         (r"height|depth|höhe", "altura", "mm")]
ROTULOS = {
    "motorEletrico": [(r"(?:outside |motor |can )?diameter", "diametro", "mm"), (r"overall length|total length", "comprimento", "mm"),
                      (r"body length|case length|can length", "comprimentoCarcaca", "mm"), (r"shaft diameter", "eixoDiametro", "mm"),
                      # "overall shaft length" é o eixo inteiro, não a ponta que sobra (eixoComprimento): não é lido
                      (r"shaft length", "eixoComprimento", "mm"), (r"stator diameter", "estatorDiametro", "mm"),
                      (r"stator (?:thickness|length|height)", "estatorComprimento", "mm"), (r"magnet poles|poles", "polos", ""),
                      (r"(?:no\. of )?stator (?:arms|slots)|slots", "ranhuras", "")],
    "servo": CAIXA + [(r"(?:connector )?(?:wire|cable|lead) length|kabellänge", "caboComprimento", "mm")],
    "esc": CAIXA,
    "bateria": CAIXA,
    "receptor": CAIXA + [(r"antenna length", "antenaComprimento", "mm")],
    "helice": [(r"propell?er diameter|diameter", "diametro", "mm"), (r"propell?er pitch|pitch", "passo", "mm"),
               (r"hub thickness", "cuboEspessura", "mm"), (r"hub diameter", "cuboDiametro", "mm"),
               (r"shaft diameter|center hole(?: diameter)?", "furoCentral", "mm")],
    "braco": [(r"thickness", "espessura", "mm")],
    "horn": [(r"(?:horn |arm )?thickness", "espessura", "mm")],
}
TRIO = re.compile(rf"({NUM})\s*(?:mm)?\s*[x×*]\s*({NUM})\s*(?:mm)?\s*[x×*]\s*({NUM})\s*mm", re.I)


def numero(s):
    return float(s.replace(",", "."))


def valor(texto, unidade):
    """Valores distintos escritos em `texto` na unidade pedida (a preferida que aparecer)."""
    if not unidade:
        m = re.fullmatch(rf"\s*({NUM})\s*", texto)
        return [numero(m[1])] if m else []
    for escrita, fator in UNIDADES[unidade]:
        v = [round(numero(n) * fator, 2) for n in re.findall(rf"({NUM})\s*-?\s*{escrita}", texto, re.I)]
        if v:
            return list(dict.fromkeys(v))
    return []


def extrair(categoria, linhas):
    """[(campo, valor, unidade, trecho, confiança)]. Só lê valor que tem rótulo escrito ao lado."""
    achados = []
    regras = ROTULOS.get(categoria, []) + (COMUM if categoria != "horn" else [(r"(?:net )?weight", "massa", "g")])
    for linha in linhas:
        for nome, val in re.findall(r'"([A-Z][A-Za-z /]{2,30})":"((?:[^"\\]|\\.){1,60})"', linha) or [(None, None)]:
            if nome:
                partes = [nome, val.replace('\\"', '"')]
            else:
                partes = [p.strip() for p in re.split(r"\s*\|\s*|\s*[:：]\s+|\s{2,}", linha) if p.strip()]
            if len(partes) < 2:
                continue
            rot, resto = partes[0].strip(" :："), " | ".join(partes[1:])
            trecho = f"{rot}: {resto}"[:110]
            trio = TRIO.search(resto)
            if trio and re.fullmatch(r"(?:dimensions?|size|abmessungen|maße)(?:\s*\(.*\))?", rot, re.I) \
                    and any(c == "comprimento" for _, c, _ in regras):
                conf = "média" if len(TRIO.findall(resto)) == 1 else "ambígua"
                for campo, n in zip(("comprimento", "largura", "altura"), trio.groups()):
                    achados.append((campo, numero(n), "mm", trecho, conf))
                continue
            for padrao, campo, un in regras:
                if re.fullmatch(rf"(?:{padrao})(?:\s*\([^)]*\))?", rot, re.I):
                    v = valor(resto, un)
                    if v:
                        achados.append((campo, v[0], un, trecho, "alta" if len(v) == 1 else "ambígua"))
    return achados


def linhas_cruas(arq: Path):
    """Especificações guardadas em JSON dentro da página (o texto visível não as traz)."""
    t = arq.read_bytes()
    if t.startswith((b"%PDF", b"\xff\xd8", b"\x89PNG")):
        return []
    t = t.decode("utf-8", "replace")
    return [m for m in re.findall(r'"(?:Shaft Diameter|Overall Length|Diameter|Length|Case Length)":"(?:[^"\\]|\\.){1,40}"', t)]


# ---------------------------------------------------------------- comparação e tabela

COLUNAS = "ficha campo valor unidade atual situacao fonte pagina trecho confianca".split()


def situacao(novo, atual):
    if atual is None:
        return "NOVO"
    if isinstance(atual, (int, float)):
        # 1 %: folga para o arredondamento de onça e polegada
        return "igual" if abs(atual - novo) <= max(0.05, 0.01 * abs(atual)) else "DIVERGENTE"
    return "igual" if str(atual) == str(novo) else "DIVERGENTE"


def comparar(ficha, lidos, compartilhadas=frozenset()):
    """`lidos`: [(campo, valor, unidade, trecho, confiança, url, página)]. Vários valores, ou página de
    série (fonte de mais de uma ficha), = ambígua. Diferença de mais de 2 vezes = confiança baixa."""
    p = ficha["p"]
    por_campo = {}
    for l in lidos:
        por_campo.setdefault(l[0], []).append(l)
    saida = []
    for campo, ls in por_campo.items():
        distintos = {l[1] for l in ls}
        x = p.get(campo)
        x = x[0] if isinstance(x, list) and x else x
        atual = x.get("v") if isinstance(x, dict) else None
        if campo == "massa" and atual is None and "massaComFixacao" in p:
            atual = p["massaComFixacao"]["v"]
        for c, v, un, trecho, conf, url, pag in {l[1]: l for l in ls}.values():
            if len(distintos) > 1 or url in compartilhadas:
                conf = "ambígua"
            elif isinstance(atual, (int, float)) and atual > 0 and not 0.5 <= v / atual <= 2:
                conf = "baixa"  # provável embalagem ou outra peça da página
            saida.append(dict(zip(COLUNAS, (ficha["id"], c, v, un, "" if atual is None else atual,
                                             situacao(v, atual), url, pag or "", trecho, conf))))
    return saida


def emax(baixador, pasta):
    """Os desenhos da Emax são imagem com cotas sem rótulo: só a rosca "4-M3" é lida, e apenas se duas
    leituras concordarem. O resto é "não lido"."""
    from PIL import Image
    saida = []
    for m in EMAX:
        url = EMAX_URL.format(m)
        base = dict.fromkeys(COLUNAS, "") | {"ficha": f"motorEletrico:emax:{m}", "fonte": url}
        x = baixador.baixar(url)
        roscas = []
        if x and x[1].startswith("image/"):
            im = Image.open(x[0]).convert("L")
            amp = pasta / f"{m}.png"
            im.resize((im.width * 4, im.height * 4), Image.LANCZOS).save(amp)
            roscas = [set(re.findall(r"\b4\s*-\s*(M[234])\b", " ".join(ocr(amp, modo)))) for modo in (6, 11)]
        ambas = set.intersection(*roscas) if roscas else set()
        if len(ambas) == 1:
            saida.append(base | {"campo": "rosca", "valor": ambas.pop(), "situacao": "NOVO", "confianca": "baixa",
                                 "trecho": "4-M no desenho (OCR)"})
        saida.append(base | {"campo": "(cotas do desenho)", "valor": "não lido", "situacao": "não lido" if x else "não baixado"})
    return saida


def tsv(caminho, linhas):
    with caminho.open("w") as f:
        f.write("\t".join(COLUNAS) + "\n")
        for l in linhas:
            f.write("\t".join(re.sub(r"[\t\r\n]+", " ", str(l[c])) for c in COLUNAS) + "\n")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("pasta", type=Path)
    ap.add_argument("--sem-rede", action="store_true")
    ap.add_argument("--categoria")
    a = ap.parse_args()
    if a.pasta.resolve().is_relative_to(DADOS.parents[2]):
        sys.exit("a pasta de trabalho fica fora do repositório")
    b = Baixador(a.pasta / "cache", a.sem_rede)
    saida = a.pasta / "tabelas"
    saida.mkdir(parents=True, exist_ok=True)
    por_categoria, sem_leitura = {}, {}
    todas = list(fichas())
    donos = {}
    for r in todas:
        for url in urls_da_ficha(r):
            donos[url] = donos.get(url, 0) + 1
    compartilhadas = {u for u, n in donos.items() if n > 1}
    for r in todas:
        if a.categoria and r["categoria"] != a.categoria:
            continue
        lidos = []
        for url in urls_da_ficha(r):
            x = b.baixar(url)
            if not x or x[1].startswith("image/"):
                continue
            pags = paginas(*x)
            if len(pags) > 4:  # catálogo com vários produtos: não dá para saber de quem é o número
                sem_leitura[url] = "catálogo de várias páginas"
                continue
            for n, linhas in pags:
                lidos += [(*l, url, n) for l in extrair(r["categoria"], linhas + linhas_cruas(x[0]))]
        por_categoria.setdefault(r["categoria"], []).extend(comparar(r, lidos, compartilhadas))
    if a.categoria in (None, "motorEletrico"):
        por_categoria.setdefault("motorEletrico", []).extend(emax(b, a.pasta / "cache"))
    resumo = ["categoria\tnovos\tdivergentes\tiguais\tambíguos\tnão lidos"]
    for cat, ls in sorted(por_categoria.items()):
        certo = [l for l in ls if l["confianca"] != "ambígua"]
        tsv(saida / f"{cat}-bruto.tsv", ls)
        tsv(saida / f"{cat}.tsv", [l for l in certo if l["situacao"] in ("NOVO", "DIVERGENTE")])
        conta = lambda s: sum(l["situacao"] == s for l in certo)
        resumo.append(f"{cat}\t{conta('NOVO')}\t{conta('DIVERGENTE')}\t{conta('igual')}\t{len(ls) - len(certo)}\t{conta('não lido')}")
    resumo += [""] + [f"recusado: {m} — {u}" for u, m in b.recusas.items()]
    resumo += [f"não extraído: {m} — {u}" for u, m in sem_leitura.items()]
    (saida / "resumo.md").write_text("\n".join(resumo) + "\n")
    print("\n".join(resumo))


if __name__ == "__main__":
    main()
