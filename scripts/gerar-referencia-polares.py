"""Gera scripts/referencia-polares.json com o pacote Python ORIGINAL (NeuralFoil, MIT), para scripts/teste-polares.ts.

Só é preciso rodar de novo ao trocar a versão dos pesos (src/aerofolios/pesosPolares.ts). Num ambiente Python à parte:
    pip install neuralfoil==0.3.3 aerosandbox==4.2.12
    pnpm tsx scripts/teste-polares.ts --coordenadas /tmp/perfis.json
    python scripts/gerar-referencia-polares.py /tmp/perfis.json
Os contornos saem do próprio motor (NACA pela fórmula): nenhum arquivo de perfil de terceiros é usado.
"""
import json
import sys
from pathlib import Path

import aerosandbox
import neuralfoil as nf
import numpy as np

ALFAS = [-8, -4, 0, 4, 8, 12, 16]
CONDICOES = [(5e4, 9), (2e5, 9), (1e6, 9), (5e6, 9), (3e5, 4), (3e5, 12)]
SAIDAS = ["CL", "CD", "CM", "Top_Xtr", "Bot_Xtr", "analysis_confidence"]

perfis = {}
for nome, contorno in json.loads(Path(sys.argv[1]).read_text()).items():
    casos = []
    for re, ncrit in CONDICOES:
        r = nf.get_aero_from_coordinates(np.array(contorno), alpha=np.array(ALFAS, float), Re=re, n_crit=ncrit, model_size="xlarge")
        casos.append([[float(f"{v:.8g}") for v in r[s]] for s in SAIDAS])
    perfis[nome] = casos

saida = Path(__file__).with_name("referencia-polares.json")
saida.write_text(json.dumps({
    "origem": f"Gerado por gerar-referencia-polares.py com neuralfoil {nf.__version__} (xlarge), aerosandbox {aerosandbox.__version__}, numpy {np.__version__}",
    "versao": nf.__version__, "alfas": ALFAS, "condicoes": CONDICOES, "saidas": SAIDAS, "perfis": perfis,
}, separators=(",", ":")).replace('],"', '],\n"') + "\n")
print(saida, saida.stat().st_size, "bytes")
