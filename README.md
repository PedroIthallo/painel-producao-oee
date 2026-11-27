# Painel de Produção · OEE, Performance e Paradas

Painel web para gestores de produção acompanharem **OEE, performance, qualidade, paradas, refugo e pedidos de melhoria** por setor, máquina e operador, pronto para apresentar em reunião.

> ⚠️ **Todos os dados deste repositório são fictícios.** Setores, máquinas, operadores, produtos e números foram gerados pelo script `gerar_dados_ficticios.py`. Nenhuma informação pertence a uma empresa real.

![Visão geral do painel](docs/screenshot.png)

## O que o painel mostra

- **Indicadores**: OEE, Disponibilidade, Performance e Qualidade, com comparação com o período anterior e meta de OEE por setor.
- **OEE por período, máquina e operador**, além da matriz operador × máquina (mapa de calor).
- **Paradas**: horas por motivo de parada, participação de cada motivo e tempo por máquina, com destaque para setup, amostra, atividade improdutiva, preparação de matéria-prima e falta de OP.
- **Retrabalho e sem processo**: horas que ficam fora do OEE, numa aba própria.
- **Ranking de operadores**: combina performance, OEE e paradas atribuíveis ao operador.
- **Relatório para impressão/PDF** com resumo e prioridades do período.
- **Qualidade (refugo)**: percentual de refugo por setor, peça e defeito, com meta de 3%.
- **Melhorias e processos**: consulta de pedidos de melhoria (concluídos, em andamento, pendentes), tempo em aberto e comparativo mensal.
- **Manutenção** e **Paradas ao vivo**: horas paradas por mês e acompanhamento do dia.
- **Modo apresentação (PPT)**: slides que trocam sozinhos, para deixar numa TV ou num segundo monitor.
- Filtros de **dia, semana, mês, ano ou período livre**, filtro de operadores, seleção de vários setores e tema claro/escuro.

![Aba de paradas](docs/screenshot-paradas.png)

## Como rodar

O painel é HTML, CSS e JavaScript puro (gráficos com [Chart.js](https://www.chartjs.org/)), sem build.

```bash
git clone https://github.com/PedroIthallo/painel-producao-oee.git
cd painel-producao-oee
python -m http.server 8000
```

Depois, abra `http://localhost:8000` no navegador. Também funciona abrindo o `index.html` direto.

### Gerar outra base fictícia

```bash
python gerar_dados_ficticios.py --inicio 2026-01-01 --fim 2026-06-30
```

O script recria o `dados.js` com apontamentos de produção, histórico da Fundição, refugo e pedidos de melhoria. A semente é fixa, então o resultado sai sempre igual.

## Estrutura

| Arquivo | Função |
|---|---|
| `index.html` | Estrutura das telas |
| `app.js` | Cálculos (OEE, paradas, ranking, refugo, melhorias) e renderização |
| `estilo.css` | Visual, tema claro/escuro e layout responsivo |
| `dados.js` | Base de dados (fictícia) carregada como `window.DADOS` |
| `gerar_dados_ficticios.py` | Gerador da base fictícia |

### Formato dos dados

Cada apontamento de produção em `DADOS.registros`:

| Campo | Significado |
|---|---|
| `d` | data (AAAA-MM-DD) |
| `a` / `m` / `o` | setor, máquina e operador |
| `p` | produto + processo |
| `h` | horas do apontamento |
| `q` / `r` | peças produzidas e refugadas |
| `D` / `P` / `Q` / `e` | disponibilidade, performance, qualidade e OEE da linha |
| `s` | horas paradas por código de motivo, ex.: `{"15": 0.5}` (setup) |
| `t` | `"R"` retrabalho, `"S"` sem processo (fora do OEE) |
| `or` / `pp` | tempo orçado do ciclo (s) e peças por processo |
| `hf` | hora de fim do apontamento |

`DADOS.metas` guarda a meta de OEE por setor. `DADOS.refugo` e `DADOS.melhorias` alimentam as telas de Qualidade e de Melhorias.

## Regras de cálculo

- OEE = Disponibilidade × Performance × Qualidade, com média simples dos apontamentos.
- Retrabalho, sem processo e linhas em branco não entram no OEE.
- Os motivos de parada seguem a lista de códigos de chão de fábrica (01 almoço, 15 setup, 13 falta de OP, 17 preparação de matéria-prima etc.). Alguns motivos valem só para certos setores, como aquecimento na injeção e na fundição, e regulagem no torno CNC.

## Próximos passos

- Chatbot com IA para o gestor perguntar sobre os números do próprio setor.
- Acesso por área (cada gestor vê só o seu setor).
- Mapeamento de colunas configurável para ler planilhas de outras fábricas.
- Integração direta com ERP/MES no lugar das planilhas.

---

Projeto pessoal de portfólio de [@PedroIthallo](https://github.com/PedroIthallo).
