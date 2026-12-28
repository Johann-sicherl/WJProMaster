"""Teste do extrator com texto inventado (sem rede): python3 scripts/fichas/teste_coletar.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from coletar import comparar, extrair  # noqa: E402


def campos(categoria, *linhas):
    return {c: (v, conf) for c, v, _, _, conf in extrair(categoria, list(linhas))}


class Extrator(unittest.TestCase):
    def test_tabela_e_unidades(self):
        r = campos("motorEletrico", "Outside Diameter | 20.0 mm (0.79 in)", "Body Length: 1.00 in",
                   "Overall Shaft Length | 50 mm", "Magnet Poles | 12", "Motor Kv | 900")
        self.assertEqual(r, {"diametro": (20.0, "alta"), "comprimentoCarcaca": (25.4, "alta"), "polos": (12.0, "alta")})

    def test_trio_e_json(self):
        r = campos("esc", "Dimensions: 30x15x5mm", "Weight | 10g / 0.35 oz")
        self.assertEqual({c: v for c, (v, _) in r.items()}, {"comprimento": 30, "largura": 15, "altura": 5, "massa": 10})
        self.assertEqual(campos("motorEletrico", '"Shaft Diameter":"0.2\\" (5 mm)"')["eixoDiametro"][0], 5)

    def test_sem_rotulo_nao_le(self):
        self.assertEqual(campos("horn", "25.4 mm", "Use a 2 mm drill", "Thickness of the wing: 8 mm"), {})

    def test_comparacao(self):
        ficha = {"id": "x", "p": {"massa": {"v": 10}, "altura": {"v": 20}}}
        lidos = [("massa", 10.05, "g", "", "alta", "u", None), ("altura", 30, "mm", "", "alta", "u", None),
                 ("largura", 5, "mm", "", "alta", "u", None)]
        r = {x["campo"]: x["situacao"] for x in comparar(ficha, lidos)}
        self.assertEqual(r, {"massa": "igual", "altura": "DIVERGENTE", "largura": "NOVO"})
        self.assertEqual({x["confianca"] for x in comparar(ficha, lidos, {"u"})}, {"ambígua"})


if __name__ == "__main__":
    unittest.main()
