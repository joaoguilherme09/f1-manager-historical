# F1 MANAGER — HISTORICAL ERA 2010–2021

Jogo web de gerenciamento de Fórmula 1: assuma uma equipe real de 2010 a 2021, desenvolva o carro, contrate pilotos e funcionários, administre o orçamento e dispute temporadas fiéis à história (equipes, pilotos, chassis, motores, calendários e regulamentos de cada ano).

**Stack:** React 18 + TypeScript + Tailwind CSS (Vite) · motor de jogo em TypeScript puro (`src/engine`) · funções serverless da Vercel (`api/`) · Vercel Blob privado para os saves na nuvem · IndexedDB para os saves locais.

---

## 1. Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173  (a nuvem fica "indisponível" no modo dev; o jogo salva no navegador)
npm test           # simula 12 temporadas completas (2010→2021) e valida invariantes do motor
npm run build      # checagem de tipos + build de produção em dist/
```

Para testar também a API de saves localmente: `npx vercel dev` (requer `vercel login` e o projeto vinculado).

## 2. Publicar na Vercel (primeira vez)

### Opção A — pelo GitHub (recomendado: cada `git push` publica sozinho)
1. Crie um repositório vazio no GitHub (ex.: `f1-manager-historical`) e envie este código:
   ```bash
   git init && git add . && git commit -m "F1 Manager Historical Era"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/f1-manager-historical.git
   git push -u origin main
   ```
2. Em https://vercel.com/new → **Import** o repositório. A Vercel detecta Vite sozinha (build `npm run build`, saída `dist`). Clique em **Deploy**.
3. No projeto: **Storage → Create Database → Blob** → escolha **Private** → **Connect** ao projeto (marque Production e Preview). Isso cria a variável `BLOB_READ_WRITE_TOKEN` automaticamente.
4. (Opcional, recomendado) **Settings → Environment Variables**: crie `SAVE_PEPPER` com um texto aleatório longo (marque como *Sensitive*). Ele "tempera" o hash dos códigos da nuvem. **Defina antes de ter jogadores** — trocar depois torna os saves antigos inacessíveis.
5. **Deployments → ⋯ → Redeploy** para as variáveis valerem.
6. Teste: abra `https://SEU-PROJETO.vercel.app/api/health` → deve mostrar `"cloud": true`.

### Opção B — pela linha de comando
```bash
npm i -g vercel
vercel login
vercel --prod            # cria o projeto e publica
```
Depois siga os passos 3–6 acima no painel.

## 3. Atualizações futuras
- **Com GitHub conectado:** edite, `git commit`, `git push` → a Vercel gera um deploy de *preview* para branches e publica em produção ao enviar para `main`.
- **Sem GitHub:** `vercel --prod` na pasta do projeto.
- Antes de publicar: `npm test && npm run build`.
- Se mudar a estrutura do save (`src/engine/types.ts` → `Career`), aumente `SAVE_VERSION` em `src/engine/career.ts` e trate a migração em `loadCareer` (`src/store/game.ts`).

## 4. Administrar o deploy
- **Reverter uma versão com problema:** Vercel → Deployments → escolha um deploy anterior → **Promote to Production** (ou *Instant Rollback*).
- **Logs da API de saves:** Vercel → projeto → **Logs** (filtre por `/api/saves`).
- **Domínio próprio:** Settings → Domains.
- **Limites do plano Hobby (gratuito):** suficientes para uso pessoal; um save tem ~150–200 KB. Acompanhe em **Usage**.

## 5. Banco de dados e salvamento
| Onde | O quê | Quando |
|---|---|---|
| **IndexedDB do navegador** (fallback localStorage) | Carreira completa por espaço (5 espaços) | A cada ação (300 ms) e ao fechar/ocultar a aba |
| **Vercel Blob privado** via `api/saves.ts` | Mesma carreira + metadados (`saves/<sha256(pepper:código)>/slotN.json`) | ~2,5 s após cada ação |

- Cada aparelho gera um **Código da Nuvem** (`XXXX-XXXX-XXXX-XXXX`, 80 bits aleatórios). Para continuar em outro aparelho: Menu inicial → **Usar código de outro aparelho**. Quem tem o código acessa as carreiras — por isso ele é tratado como segredo e o servidor só guarda o hash.
- O Blob é **privado**: os arquivos só são lidos pela função serverless com o token do servidor (nenhum segredo vai para o navegador).
- Sem a nuvem configurada, o jogo continua funcionando e salva só no aparelho (o indicador no topo mostra "Salvo no aparelho").
- Backup manual: **Salvar & ajustes → Exportar backup (.json)**.

## 6. Estrutura
```
api/saves.ts           API de saves (GET lista / GET slot / PUT / DELETE)
api/health.ts          Diagnóstico (diz se a nuvem está configurada)
src/data/              Dados históricos: seasons.ts (grids e calendários 2010–2021), drivers.ts, tracks.ts, regulations.ts
src/engine/            Motor do jogo (sem React): career, car, race, weekend, ai, people, flow
src/store/             Estado (zustand) e persistência (IndexedDB + nuvem)
src/ui/                Telas e componentes (Tailwind)
tests/sim.test.ts      Teste de integração do motor
```

## 7. Funcionalidades implementadas
- Seleção de temporada (2010–2021) com notas de regulamento e de equipe (11–12 por ano), com carro, orçamento, prestígio e pilotos de cada ano.
- Dificuldade (Fácil / **Realista** padrão / Difícil) e simulação (**Híbrida** padrão / Rápida); até 5 carreiras salvas.
- **Pilotos:** avaliações por ano (idade/experiência), volta lançada, corrida, consistência, chuva, pneus, moral; contratos, renovação, dispensa com indenização, pré-contratos, multa rescisória, pilotos pagantes com patrocínio.
- **Mercado:** só pilotos ativos na época; negociação por atratividade da equipe; a IA repõe vagas.
- **Funcionários** (fictícios): diretor técnico, aerodinâmica, design, powertrain, 2 engenheiros de corrida, pit crew, comercial — contratar, demitir, renovar.
- **Finanças:** patrocínio, premiação, aporte, operações, salários, motor de cliente, manutenção, custos de acidente; gráfico do saldo; **teto orçamentário de 2021**.
- **Desenvolvimento:** 11 peças → 8 atributos; projetos padrão/acelerado com custo, prazo, ganho, risco de falha e retornos decrescentes; motores V8 congelados, clientes limitados ao fornecedor, ATR de 2021; carro em SVG que muda com a era (barbatana 2010/2017, bico alto/degrau/"dedo", carros largos, Halo, asas 2019, corte no assoalho 2021).
- **Instalações:** túnel de vento, CFD, simulador, fábrica, marketing (níveis 1–5, obras de 4 GPs).
- **Fim de semana:** treinos com programas (acerto / long run / simulação de quali), classificação Q1/Q2/Q3 com escolha do pneu do Q2 e abordagem de risco, **Sprint de 2021** (Silverstone, Monza, Interlagos), corrida volta a volta.
- **Corrida:** desgaste e "cliff" dos pneus por composto/era/pista, combustível (limite de consumo na era híbrida), clima dinâmico (chuva, pista secando, intermediários/chuva), tráfego e ar sujo, ultrapassagens (DRS a partir de 2011, KERS/ERS), Safety Car e **VSC (desde 2015)**, acidentes, toques, quebras por confiabilidade, penalidades (5/10 s ou drive-through conforme a era, limites de pista, liberação insegura), regra dos dois compostos, pontuação dobrada em 2014, ponto da volta mais rápida (2019+), penalidades de grid por unidades de potência.
- **Modo híbrido:** pausa automática em SC/VSC, chuva, danos e pneus no limite; ordens de ritmo, box com escolha de pneu, "engenheiro decide" ou manual; mapa (esquemático) com os carros; cronometragem ao vivo.
- **IA rival:** desenvolve conforme fraquezas e orçamento, reage ao jogador, investe em instalações, escolhe estratégias e reage a SC/chuva, renova funcionários, preenche vagas de pilotos.
- **Campeonatos** de pilotos e construtores com desempate por resultados, gráfico de pontos, calendário com resultados completos.
- **Progressão:** virada de temporada fiel à história (equipes que mudam de nome/saem, duplas históricas, chassis e motores do novo ano) com aproveitamento parcial do desenvolvimento; diretoria com objetivo e risco de demissão; mercado de trabalho quando é demitido ou a equipe fecha; histórico de temporadas e resumo final da era.
- **Driver Career (Modo Carreira de Piloto):** menu inicial → *Modo Carreira de Piloto*. Crie um piloto (nome, sobrenome, nacionalidade, idade, número, capacete e cinco atributos com orçamento de pontos), escolha uma equipe da F2/GP2 com vaga livre e dispute a temporada (treino livre, classificação em sessão única, corrida principal e sprint com grid invertido, ou o formato de três corridas de 2021). Os atributos evoluem aos poucos (limite por etapa e por temporada); estatísticas, histórico, evolução e resumo de temporada com duelo contra o companheiro. No fim do ano chegam propostas: renovar, outra equipe da F2 ou a **F1**, que só aparece com vaga real e desempenho suficiente. A F1 do modo é o mesmo motor e os mesmos dados do Team Management (`createCareer` num universo sem chefe de equipe) e anda junto com a F2. Saves próprios (espaços `dc1`–`dc5` no aparelho, backup em JSON), nunca misturados aos do Team Management. Código em `src/engine/driverCareer/` e `src/ui/driver/`; testes em `tests/driverCareer.test.ts`.
- **Pilotagem arcade 2D (beta, Etapas 1–3):** menu inicial → *Pilotagem arcade 2D*, ou no fim de semana de uma carreira → *Pilotar pessoalmente* (a simulação dos treinos continua disponível). Treino livre com um carro, sem adversários: escolha temporada, circuito, equipe/carro, piloto, pneus da seleção do GP, combustível, câmbio automático (padrão) ou manual e entrada nos boxes assistida ou manual. Visão de cima com câmera que segue o carro (ou fixa), sobre os **traçados reais** de `trackLayouts.ts` levados à escala do comprimento oficial, com zebras, grama, brita, barreiras/muros, linha de chegada, setores e pit lane com os boxes das equipes. Física arcade (potência, marchas, arrasto, aderência mecânica + aerodinâmica, transferência de peso, sub/sobre-esterço, travamento, patinação, derrapagem) a partir dos atributos do carro, do regulamento do ano (massa, potência, 7/8 marchas, DRS livre em 2011–2012 ou em zonas, KERS/ERS) e das avaliações do piloto. Cronometragem com setores, melhor volta, volta ideal e voltas anuladas por limites da pista; limitador automático e multa por excesso de velocidade nos boxes; troca de pneus e combustível no box; danos e desgaste por componente (11 peças, de leve a crítico) com perda de desempenho, alterações no desenho do carro, box obrigatório (bandeira preta e laranja) e abandono por falha mecânica justificada. HUD com mapa do circuito, personalizável (ligar/desligar, reordenar, restaurar; indicadores de segurança nunca somem). Pausa completa, reinício da volta ou da sessão com confirmação. Cada sessão é salva no histórico e nos recordes da pilotagem (chaves `f1m:arcade:*`), sem tocar nos saves de carreira. Controles: **W** acelera, **S** freia (parado: ré), **A/D** viram, **E/Q** sobem/reduzem marcha, **ESC** pausa, **P** pede box, **F** DRS, **R** KERS/poupar ERS, **C** câmera. **Versão 1.1:** câmera que mantém o tamanho do carro (afasta no máximo 14% com a velocidade), olha o traçado à frente e suaviza zoom, rotação e enquadramento; placas de 150/100/50 m antes das curvas de frenagem de todos os circuitos (calculadas pela geometria da pista, omitidas quando não há reta ou espaço); HUD distribuído em regiões (tempos no topo, alertas no canto superior direito, pneus/combustível/mapa à esquerda, danos à direita, velocidade e marcha no centro inferior, rádio em área própria), com a região de cada indicador escolhida pelo jogador e adaptado a telas pequenas; carros no formato de cada era (bico, largura, asas, barbatana, T-wing, Halo, corte no assoalho) com a pintura da equipe na temporada — nos carros de 2010 as cores são lidas dos sprites originais de `public/cars` — inclusive nos carros das outras equipes parados nos boxes. Código em `src/engine/arcade/` e `src/ui/arcade/`; testes em `tests/arcade.test.ts` e `tests/arcadeVisual.test.ts`.

## 8. Pendências / limitações conhecidas
- Traçados dos circuitos são **esquemáticos** (gerados), não os desenhos oficiais, exceto nos 19 circuitos com traçado real cadastrado (os únicos pilotáveis na pilotagem arcade).
- Formações históricas são as do **início** de cada temporada (trocas no meio do ano, como Verstappen/Kvyat em 2016, não são reproduzidas).
- Equipes técnicas são fictícias; avaliações de carros e pilotos são estimativas do jogo.
- Não há Pit Lane/undercut visual detalhado por setor, nem acerto manual de asa/suspensão (o acerto vem do programa de treinos).
- Sem login por e-mail: a sincronização usa o Código da Nuvem.
- Formato de classificação "eliminatória" do início de 2016 e regra dos 107% não implementados.
- Driver Career: a base histórica da F2/GP2 é parcial — equipes da época com força estimada pelo jogo, grids simulados (prospectos da base de dados + pilotos fictícios), calendário de apoio escolhido entre os GPs da F1 e datas estimadas. Saves de piloto ficam só no aparelho (sem nuvem). A carreira termina em 2021, último ano do jogo.
- Pilotagem arcade: só as Etapas 1–3 (treino livre, um carro). Ainda não há reparos/troca de peças, estoque, produção e logística (Etapa 4), rádio interativo com o engenheiro (Etapa 5), adversários com IA (Etapa 6) nem classificação/corrida valendo para o campeonato (Etapa 7). Larguras, zebras, áreas de escape e posição do pit lane são geradas sobre o traçado (não são medidas reais); setores dividem a volta em três partes iguais; 16 circuitos sem traçado real não são pilotáveis; sem chuva na pista.

Jogo de fã, sem afiliação com Formula 1, FIA ou equipes.
