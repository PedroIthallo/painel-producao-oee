"""
Gera um dados.js com dados 100% FICTÍCIOS no mesmo formato que o painel lê.

Nada aqui vem de empresa real: setores, máquinas, operadores, produtos,
defeitos e pedidos de melhoria são inventados e os números são sorteados
com uma semente fixa (o resultado é sempre o mesmo).

Uso:
    python gerar_dados_ficticios.py            # gera dados.js
    python gerar_dados_ficticios.py --inicio 2026-06-01 --fim 2026-11-26
"""
import argparse
import json
import random
from datetime import date, datetime, timedelta

SEMENTE = 42

# ---------------------------------------------------------------- cadastros
SETORES = {
    # setor: (meta de OEE, máquinas, peças por processo típicas, ciclo médio em segundos)
    "Usinagem":         (0.70, ["CENTRO USINAGEM 01", "CENTRO USINAGEM 02", "FRESA 01", "FURADEIRA 01", "FURADEIRA 02"], 1, 45),
    "Torno CNC":        (0.72, ["TORNO CNC 01", "TORNO CNC 02", "TORNO CNC 03"], 1, 60),
    "Estamparia":       (0.68, ["PRENSA 01", "PRENSA 02", "PRENSA 03", "PRENSA 04"], 2, 6),
    "Dobradeira":       (0.65, ["DOBRADEIRA 01", "DOBRADEIRA 02"], 1, 18),
    "Rebarbação":       (0.75, ["MESA", "LIXADEIRA ROTATIVA 01", "ESMERIL 01", "ESMERIL 02"], 1, 20),
    "Lixadeira":        (0.70, ["LIXADEIRA 01", "LIXADEIRA 02", "LIXADEIRA 03"], 1, 25),
    "Injeção Plástica": (0.78, ["INJETORA 01", "INJETORA 02", "INJETORA 03", "INJETORA 04"], 4, 35),
    "Fundição":         (0.62, ["INJETORA ALUMÍNIO 01", "INJETORA ALUMÍNIO 02", "INJETORA ALUMÍNIO 03", "FORNO 01"], 2, 55),
}

NOMES = ["ANA", "BRUNO", "CARLA", "DANIEL", "EDUARDA", "FELIPE", "GABRIELA", "HENRIQUE", "ISABELA", "JOÃO",
         "KARINA", "LUCAS", "MARIANA", "NICOLAS", "OLIVIA", "PAULO", "RAFAELA", "SAMUEL", "TATIANE", "VINÍCIUS",
         "WESLEY", "YASMIN", "ANDRÉ", "BEATRIZ", "CAIO", "DÉBORA", "ÉRICO", "FERNANDA", "GUSTAVO", "HELENA",
         "IGOR", "JÚLIA", "LEANDRO", "MELISSA", "OTÁVIO", "PRISCILA", "RENAN", "SABRINA", "TIAGO", "VALÉRIA"]
SOBRENOMES = ["ALMEIDA", "BARBOSA", "CARDOSO", "DIAS", "FERREIRA", "GOMES", "LIMA", "MARTINS", "NUNES",
              "OLIVEIRA", "PEREIRA", "RIBEIRO", "SANTOS", "SOUZA", "TEIXEIRA", "VIEIRA", "MOREIRA", "ROCHA"]

PECAS = ["SUPORTE", "TAMPA", "CARCAÇA", "BASE", "ABRAÇADEIRA", "FLANGE", "ALOJAMENTO", "DISSIPADOR",
         "PRESILHA", "ARO", "HASTE", "CONECTOR", "ESPAÇADOR", "BUCHA", "CANOPLA", "PLACA"]
PROCESSOS = {
    "Usinagem": ["USINAR", "FURAR", "ROSQUEAR", "FRESAR"],
    "Torno CNC": ["TORNEAR", "FACEAR", "ROSQUEAR"],
    "Estamparia": ["ESTAMPAR", "CORTAR", "REPUXAR", "FURAR"],
    "Dobradeira": ["DOBRAR", "CALANDRAR"],
    "Rebarbação": ["REBARBAR", "LIXAR", "ESMERILHAR"],
    "Lixadeira": ["LIXAR", "POLIR"],
    "Injeção Plástica": ["INJETAR"],
    "Fundição": ["INJETAR ALUMÍNIO", "FUNDIR"],
}

# motivos que valem para todos os setores e os específicos (mesma regra do painel real)
MOTIVOS_GERAIS = {3: 0.05, 4: 0.05, 5: 0.06, 10: 0.03, 11: 0.04, 13: 0.10, 14: 0.08, 15: 0.22,
                  16: 0.03, 17: 0.08, 20: 0.07, 21: 0.04, 25: 0.03, 8: 0.01, 9: 0.01}
MOTIVOS_SETOR = {"Injeção Plástica": {2: 0.12, 6: 0.02, 7: 0.02, 12: 0.02, 24: 0.03},
                 "Fundição": {2: 0.12, 6: 0.03, 7: 0.02, 12: 0.03, 22: 0.05, 23: 0.03},
                 "Torno CNC": {18: 0.12}}

DEFEITOS = [("D01", "BOLHA"), ("D02", "TRINCA"), ("D03", "REBARBA EXCESSIVA"), ("D04", "MEDIDA FORA"),
            ("D05", "RISCO"), ("D06", "FALHA DE PREENCHIMENTO"), ("D07", "AMASSADO"), ("D08", "ROSCA DANIFICADA"),
            ("D09", "POROSIDADE"), ("D10", "MANCHA")]

TIPOS_MELH = ["Melhoria de processo", "Dispositivo", "Segurança", "Manutenção", "Layout", "Qualidade", "5S"]
STATUS_MELH = [("Concluído", "C"), ("Em andamento", "A"), ("Pendente", "P"), ("Aguardando peça", "")]
ACOES = ["Criar dispositivo para", "Revisar padrão de trabalho de", "Instalar proteção em", "Reduzir setup de",
         "Melhorar iluminação de", "Organizar ferramentas de", "Trocar mangueira de", "Ajustar gabarito de",
         "Implantar checklist de", "Reposicionar bancada de"]


def nome(rng):
    return f"{rng.choice(NOMES)} {rng.choice(SOBRENOMES)}"


def faixa(v, lo, hi):
    return max(lo, min(hi, v))


def dias_uteis(ini, fim):
    d = ini
    while d <= fim:
        if d.weekday() < 5:
            yield d
        d += timedelta(days=1)


def montar_cadastro(rng):
    """Operadores fixos por setor, produtos por setor e um 'talento' por operador/máquina."""
    usados, operadores = set(), {}
    for s, (_, maqs, _, _) in SETORES.items():
        lista = []
        while len(lista) < len(maqs) + 2:
            n = nome(rng)
            if n not in usados:
                usados.add(n)
                lista.append(n)
        operadores[s] = lista
    produtos = {s: [f"{rng.choice(PECAS)} {rng.randint(100, 999)}" for _ in range(10)] for s in SETORES}
    talento = {n: rng.uniform(0.85, 1.12) for ops in operadores.values() for n in ops}
    maq_fator = {m: rng.uniform(0.92, 1.06) for _, maqs, _, _ in SETORES.values() for m in maqs}
    return operadores, produtos, talento, maq_fator


def apontamento(rng, d, setor, maq, op, produtos, talento, maq_fator, ini_h):
    meta, _, pp_base, ciclo = SETORES[setor]
    h = round(rng.choice([2, 3, 4, 4, 4.5, 5]) + rng.uniform(-0.3, 0.3), 2)
    fim_h = ini_h + h
    r = {"d": d.isoformat(), "a": setor, "m": maq, "o": op}

    # 3% retrabalho, 2% sem processo (ficam fora do OEE, aba própria)
    sorte = rng.random()
    if sorte < 0.03 or sorte > 0.98:
        r.update({"t": "R" if sorte < 0.03 else "S", "p": "RETRABALHO" if sorte < 0.03 else "SEM PROCESSO",
                  "h": h, "q": 0, "r": 0, "D": 0, "P": 0, "Q": 0, "s": {}})
        r["hf"] = f"{int(fim_h):02d}:{int((fim_h % 1) * 60):02d}"
        return r, fim_h

    # paradas: almoço no apontamento que cruza 12h; demais sorteadas pelo peso do motivo
    paradas = {}
    if ini_h < 12 <= fim_h:
        paradas[1] = 1.0
    pesos = {**MOTIVOS_GERAIS, **MOTIVOS_SETOR.get(setor, {})}
    alvo_parada = h * faixa(rng.gauss(0.16, 0.08), 0.0, 0.55)
    while alvo_parada > 0.05:
        c = rng.choices(list(pesos), weights=list(pesos.values()))[0]
        dur = round(min(alvo_parada, rng.uniform(0.1, 1.2)), 2)
        paradas[c] = round(paradas.get(c, 0) + dur, 2)
        alvo_parada -= dur

    paradas_sem_almoco = sum(v for c, v in paradas.items() if c != 1)
    disp_h = max(h - paradas.get(1, 0), 0.1)
    D = faixa((disp_h - paradas_sem_almoco) / disp_h, 0.0, 1.0)
    P = faixa(rng.gauss(1.0, 0.07) * talento[op] * maq_fator[maq], 0.35, 1.25)
    pp = pp_base
    orc = round(ciclo * rng.uniform(0.85, 1.15), 1)
    q = int(disp_h * D * 3600 * pp / orc * P)
    taxa_ref = faixa(rng.gauss(0.018, 0.015), 0.0, 0.12)
    ref = int(q * taxa_ref)
    Q = (q - ref) / q if q else 1.0

    r.update({
        "p": f"{rng.choice(produtos[setor])} - {rng.choice(PROCESSOS[setor])}",
        "h": h, "q": q, "r": ref,
        "D": round(D, 4), "P": round(P, 4), "Q": round(Q, 4), "e": round(D * P * Q, 4),
        "or": orc, "pp": pp,
        "hf": f"{int(fim_h):02d}:{int((fim_h % 1) * 60):02d}",
    })
    r["s"] = paradas  # sempre presente (vazio quando não houve parada), como no painel real
    if rng.random() < 0.01:
        r["np"] = 1  # erro de performance na planilha (o painel tira da média)
    return r, fim_h


def gerar_registros(rng, ini, fim, setores, cad):
    operadores, produtos, talento, maq_fator = cad
    regs = []
    for d in dias_uteis(ini, fim):
        for s in setores:
            _, maqs, _, _ = SETORES[s]
            escala = operadores[s][:]
            rng.shuffle(escala)
            for i, maq in enumerate(maqs):
                if rng.random() < 0.06:  # máquina sem apontamento no dia
                    continue
                op = escala[i % len(escala)] if rng.random() > 0.02 else "SEM OPERADOR"
                talento.setdefault("SEM OPERADOR", 0.9)
                hora = 7.0
                while hora < 16.5:
                    r, hora = apontamento(rng, d, s, maq, op, produtos, talento, maq_fator, hora)
                    regs.append(r)
    return regs


def gerar_refugo(rng, ini, fim, cad):
    _, produtos, _, _ = cad
    setores_q = ["USINAGEM", "ESTAMPARIA", "INJEÇÃO PLÁSTICA", "FUNDIÇÃO", "FUNDIÇÃO/MONTAGEM", "REBARBAÇÃO", "TORNO CNC"]
    codigos = [f"PC-{rng.randint(10000, 99999)}" for _ in range(60)]
    out = []
    for d in dias_uteis(ini, fim):
        for _ in range(rng.randint(1, 5)):
            b = rng.choice([0] + [rng.randint(200, 5000)] * 9)
            k, f = rng.choice(DEFEITOS)
            out.append({"d": d.isoformat(), "s": rng.choice(setores_q), "c": rng.choice(codigos),
                        "k": k, "f": f, "r": max(1, int((b or 800) * faixa(rng.gauss(0.022, 0.02), 0.001, 0.15))),
                        "b": b, "n": f"OP {rng.randint(40000, 49999)}"})
    return out


def gerar_melhorias(rng, ini, fim):
    out, n = [], 1
    total_dias = (fim - ini).days
    for _ in range(140):
        d = ini + timedelta(days=rng.randint(0, total_dias))
        st, c = rng.choices(STATUS_MELH, weights=[55, 20, 20, 5])[0]
        f = None
        if c == "C":
            f = min(d + timedelta(days=rng.randint(2, 75)), fim)
        setor = rng.choice(list(SETORES))
        item = {"n": str(n), "d": d.isoformat(), "s": setor, "so": nome(rng), "t": rng.choice(TIPOS_MELH),
                "x": f"{rng.choice(ACOES)} {rng.choice(SETORES[setor][1]).lower()}", "r": nome(rng),
                "st": st, "c": c, "pr": rng.choices([1, 2, 3, 4], weights=[10, 25, 40, 25])[0]}
        if f:
            item["f"] = f.isoformat()
        if rng.random() < 0.2:
            item["o"] = "Aguardando aprovação do orçamento." if c != "C" else "Validado com o gestor do setor."
        out.append(item)
        n += 1
    out.sort(key=lambda r: r["d"])
    for i, r in enumerate(out, 1):
        r["n"] = str(i)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--inicio", default="2026-06-01")
    ap.add_argument("--fim", default="2026-11-26")
    ap.add_argument("--saida", default="dados.js")
    a = ap.parse_args()
    ini, fim = date.fromisoformat(a.inicio), date.fromisoformat(a.fim)

    rng = random.Random(SEMENTE)
    cad = montar_cadastro(rng)
    registros = gerar_registros(rng, ini, fim, list(SETORES), cad)
    # histórico do ano anterior só da Fundição (usado na tela Manutenção)
    historico = gerar_registros(rng, date(ini.year - 1, 1, 1), date(ini.year - 1, 12, 31), ["Fundição"], cad)
    for r in historico:  # o histórico só precisa das horas e paradas
        for k in ("p", "or", "pp", "hf", "np"):
            r.pop(k, None)

    dados = {
        "gerado": datetime.combine(fim, datetime.min.time()).replace(hour=17, minute=30).strftime("%d/%m/%Y %H:%M"),
        "metas": {s: v[0] for s, v in SETORES.items()},
        "registros": registros,
        "historico": historico,
        "refugo": gerar_refugo(rng, ini, fim, cad),
        "refugoFonte": "Controle de refugo (dados fictícios)",
        "melhorias": gerar_melhorias(rng, ini, fim),
        "melhoriasInfo": {"fonte": "Registro de melhoria e processos (dados fictícios)", "aba": "Pedidos",
                          "conclusaoReal": True, "faltando": []},
    }
    with open(a.saida, "w", encoding="utf-8") as f:
        f.write("// DADOS FICTÍCIOS gerados por gerar_dados_ficticios.py. Nenhum dado é de empresa real.\n")
        f.write("window.DADOS = ")
        json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"{a.saida}: {len(registros)} apontamentos, {len(historico)} no histórico, "
          f"{len(dados['refugo'])} refugos, {len(dados['melhorias'])} pedidos de melhoria")


if __name__ == "__main__":
    main()
