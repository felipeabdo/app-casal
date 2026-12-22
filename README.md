# Nossa Agenda — tarefas e calendário a dois

PWA (Progressive Web App) de agenda e tarefas para duas pessoas. Um único código web que roda no **Android e no iPhone** pelo navegador e instala na tela inicial — **sem App Store, sem conta Apple Developer de US$ 99/ano, sem EAS**.

> **Mudança de rumo:** o projeto começou como app Expo/React Native, mas o Felipe decidiu virar para PWA: instalar é só “Adicionar à Tela de Início”, não há loja no caminho e o mesmo build serve aos dois celulares. Nada do plano Expo foi aproveitado como código — o PWA foi escrito do zero, reaproveitando só as ideias e as regras do app Android original (Santo Pecado Tarefas).

Genérico por desenho: **nada do Bloco Santo Pecado aqui** — sem tridente, sem laranja/azul do bloco, sem categoria “Bloco”, sem sons de frevo/sino. Tema neutro: sálvia/teal + neutros quentes, com claro/escuro e dois destaques (Sálvia e Terracota).

## O que o app faz

- **Hoje:** saudação, anel de progresso do dia, tarefas vencidas em destaque no topo até confirmar, importantes, pendentes, feitas e gráfico dos últimos 7 dias.
- **Tarefas:** título, data, hora (ou sem hora), tarefa ou compromisso, ★ importante, categoria personalizável (padrão: Casa, Trabalho, Pessoal, Saúde, Finanças), repetição (não / todo dia / dias úteis / toda semana / todo mês, com as próximas 2 semanas materializadas), observações, local, dono (**eu / ela / nós dois**) e compartilhada ou não.
- **Calendário:** grade mensal com bolinhas por categoria, toque no dia para ver/criar tarefas.
- **Lembretes do dia:** rotinas periódicas com janela de horário e intervalo (ex.: beber água a cada 90 min, das 8h às 20h), com contador “feito hoje X de Y”.
- **Listas:** compras e check-up de viagem — a de viagem já vem com o **modelo pronto de 25 itens em 6 grupos** (Documentos, Roupas, Higiene, Saúde, Eletrônicos, Antes de sair).
- **Números:** taxa de conclusão de 7 e 30 dias, sequência de dias com tudo feito, melhor/pior dia da semana, desempenho por categoria e análise offline por regras. E “Por que ficou sem fazer?” com os motivos (Esqueci, Sem tempo, Sem energia/foco, Era difícil começar, Não era prioridade, Imprevisto).
- **Comando por voz ou texto:** digite ou fale em português — “Comprar pão amanhã às 9h”, “Já fiz a tarefa do banco”, “Adicionar leite e pão na lista”, “Lembrar de beber água a cada 90 minutos”, “O que tenho hoje?”. Funciona offline com o interpretador simples; com a sua chave do Gemini (opcional, em Ajustes), a IA entende frases mais livres.
- **Backup:** exportar tudo em JSON e importar de volta. O app original não tinha backup — aqui isso foi corrigido de propósito.
- **Sincronização (opcional, desligada por padrão):** Supabase gratuito. Sem configurar nada, tudo fica só no aparelho.

## Como instalar

### Android (Chrome)

1. Abra o endereço do app no Chrome.
2. Toque em ⋮ → **Adicionar à tela inicial** (ou **Instalar app**, se aparecer o banner).
3. O ícone “Nossa Agenda” aparece na tela inicial e abre em tela cheia, como app.

### iPhone (Safari)

1. Abra o endereço do app no **Safari** (tem que ser o Safari — outros navegadores não instalam PWA no iOS).
2. Toque em **Compartilhar** (o quadrado com a seta para cima) → **Adicionar à Tela de Início**.
3. Toque em **Adicionar**. O ícone aparece na tela inicial e abre em tela cheia.

## Notificações no iPhone — leia com atenção

O iPhone **não** deixa nenhum site ou app tocar alarme em tela cheia, tocar som em loop, nem passar por cima do silencioso. Não prometemos isso em lugar nenhum do app — seria mentira. O que existe são três camadas, da mais fraca para a mais confiável:

### 1. Lembrete com o app aberto (funciona nos dois)

Com o app aberto, ele verifica a cada 30 segundos o que está vencendo dentro da antecedência configurada em Ajustes e mostra a notificação. Simples e igual no Android e no iPhone.

### 2. Web Push — o lembrete com o app fechado

O **push** faz o aviso chegar com o app fechado, inclusive no iPhone, **se os 3 requisitos estiverem cumpridos**:

1. **iOS 16.4 ou mais novo** (o push de PWA não existia antes);
2. **App instalado na Tela de Início** (pelo Safari, como acima — abrir só no navegador não basta);
3. **Permissão de notificações concedida** (o app pede; dá para testar em Ajustes → “Testar uma notificação”).

Sem qualquer um dos três, o push não chega no iPhone. No Android funciona bem, com o app instalado e a permissão concedida.

Para ligar: gere as chaves VAPID (`npx web-push generate-vapid-keys`), coloque a pública em `VITE_VAPID_PUBLIC_KEY` no deploy, configure o projeto Supabase (abaixo) e ative em Ajustes → Push → “Ativar push neste aparelho”. A inscrição do aparelho é guardada na tabela `push_subscriptions`.

**Push por pessoa:** cada tarefa tem dono (Felipe, Jéssica ou nós dois) e cada aparelho declara de quem é em Ajustes → “Este aparelho é de”. O servidor só envia o push para os aparelhos da pessoa dona da tarefa (de “nós dois”, para os dois); o lembrete local com o app aberto segue a mesma regra. Sem marcar de quem é o aparelho, ele conta como da primeira pessoa. Na tela Hoje dá para filtrar as tarefas por pessoa (Todos / Felipe / Jéssica / Nós dois).

### 3. Cobrança por repetição no servidor

Como não há alarme insistente no iOS, o servidor repete o push: a Edge Function `supabase/functions/remind` roda **a cada 10 minutos**, procura tarefas de hoje com lembrete, não feitas e com a hora já passada, e reenvia o push para os aparelhos da casa até a tarefa ser confirmada ou até o fim do dia. No app, a tarefa vencida fica em destaque no topo de **Hoje** até confirmar, com botões Feito / Soneca / Calendário.

Para ligar (Supabase CLI):

```bash
supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:voce@exemplo.com
supabase functions deploy remind
```

E agende a cada 10 minutos (Dashboard → Edge Functions → `remind` → Cron). A função usa `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, que já são segredos padrão. Detalhe: a comparação de hora usa UTC; se a casa estiver em outro fuso, ajuste o cálculo em `supabase/functions/remind/index.ts`.

### 4. Fallback Calendário — a saída mais confiável no iPhone

Os alertas do **Apple Calendar / Google Calendar são do sistema**: aparecem na tela bloqueada, tocam e funcionam com o app fechado. Por isso, ao salvar uma tarefa, o app oferece:

- **Baixar .ics (Apple):** baixa um arquivo `.ics` com alarme 10 minutos antes — o iPhone abre no Calendário e pronto.
- **Google Agenda:** abre o Google Agenda com o evento pré-preenchido.

Para a esposa (iPhone), a combinação prática é: **instalar o PWA + ativar o push + jogar as tarefas com hora marcada no calendário**. É o que chega mais perto do alarme insistente do Android, sem prometer o que o iOS não faz.

### Resumo honesto por sistema

| Recurso | Android | iPhone |
| --- | --- | --- |
| App instalável sem loja | Sim | Sim (só pelo Safari) |
| Lembrete com app aberto | Sim | Sim |
| Push com app fechado | Sim | Sim, só com iOS 16.4+, instalado e permissão |
| Cobrança a cada 10 min (servidor) | Sim | Sim (via push) |
| Alarme em tela cheia / som em loop / passar por cima do silencioso | Não | Não |
| Alerta confiável na tela bloqueada | Push + calendário | **Calendário (.ics)** |

## Sincronização (Supabase, opcional)

Desligada por padrão. Para ligar, entre os dois celulares:

1. Crie um projeto gratuito em https://supabase.com.
2. No SQL Editor, rode `supabase/schema.sql` (cria `households`, `household_members`, `tasks`, `routines`, `lists`, `list_items` e `push_subscriptions`, com RLS).
3. Configure no deploy: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (veja `.env.example`).
4. Nos dois celulares, em Ajustes → Sincronização: ligue, digite o e-mail e faça login pelo link mágico. Usem o mesmo login — ou a mesma casa — para compartilhar.
5. Toque em “Sincronizar agora”. Conflito resolve por “última escrita vence” (`updated_at`); exclusão usa `deleted_at`.

Nenhuma chave ou segredo fica no repositório. A chave do Gemini e as chaves do Supabase ficam no aparelho / nas variáveis do deploy.

## Como rodar

```bash
npm install
npm run dev        # desenvolvimento
npm run build      # typecheck (tsc --noEmit) + build de produção em dist/
npm run preview    # serve o build
```

Publicação gratuita do `dist/` estático: **Vercel**, **Netlify** ou **GitHub Pages** (o `dist/` é só arquivos estáticos; o service worker e o manifest já saem no build).

## Estrutura

```
src/
  App.tsx                 abas, tema, lembretes com app aberto, ações vindas do push (?task=&action=)
  main.tsx                bootstrap + registro do service worker
  theme.css               tema sálvia/teal + neutros quentes (claro/escuro, 2 destaques)
  sw.ts                   service worker: cache offline + push + ações Feito/Soneca
  lib/
    types.ts              modelos (UUIDs, dono eu/ela/nós, repetição D/U/W/M)
    dates.ts              datas em pt-BR
    travel.ts             modelo de viagem: 25 itens em 6 grupos
    stats.ts              taxas 7/30 dias, sequência, por categoria, análise offline
    store.tsx             estado + persistência localStorage (com cópia de segurança)
    command.ts            comando por voz/texto: interpretador offline + Gemini opcional
    notifications.ts      notificações locais com o app aberto
    push.ts               Web Push: inscrição, VAPID, teste
    calendar.ts           exportação .ics + link do Google Agenda
    supabase.ts           cliente Supabase + sincronização (off por padrão)
  components/
    ui.tsx                cartões, selos, anel de progresso, linha de tarefa
    TaskForm.tsx          criar/editar tarefa (com botões de calendário)
  screens/
    Hoje.tsx              vencidas em destaque, hoje, amanhã, 7 dias
    Calendario.tsx        grade mensal
    Lembretes.tsx         rotinas periódicas
    Listas.tsx            compras + viagem
    Estatisticas.tsx      números + motivos
    Comando.tsx           voz/texto
    Ajustes.tsx           tema, nomes, lembretes, iPhone, push, Gemini, Supabase, backup
supabase/
  schema.sql              tabelas + RLS + push_subscriptions
  functions/remind/       Edge Function: reenvia o push a cada 10 min até confirmar
public/                   manifest, ícones (SVG + PNG 192/512 + maskable)
```

## O que foi deliberadamente NÃO portado do app Android original — e por quê

- **Alarme insistente em tela cheia** (`setAlarmClock` + foreground service + overlay + vibração em loop): não existe no iOS e, num PWA, também não existe no Android. Substituído por: lembrete com app aberto + Web Push + cobrança por repetição no servidor + fallback de calendário.
- **Widgets (Glance), tile de configurações rápidas e atalhos de launcher:** são Android nativo; num PWA não existem. O PWA instalado cobre o atalho na tela inicial.
- **Compartilhar texto/link de mapa para dentro do app e deep link `bsp://comando`:** dependiam de intents do Android. O Comando por voz/texto continua existindo dentro do app.
- **Sons sintetizados (frevo/sino/fanfarra) e foto/vídeo no alarme:** eram identidade do bloco e mídia local do Android; fora do escopo genérico e sem equivalente confiável no iOS. Os lembretes usam o som padrão de notificação do sistema.
- **Mapas (Google Places/Photon) e Uber/99:** dependiam de chaves e de apps instalados; o campo “local” continua existindo como texto, e o .ics leva o local para o calendário.
- **“Planejar o dia” insistente e “Por quê?” às 20h30:** as notificações repetidas a cada 5 minutos eram desenho do original; no PWA, a cobrança vive nas vencidas em destaque e no push repetido — sem insistência que o iOS bloquearia.

## Desenvolvimento

```bash
npx tsc --noEmit   # typecheck
npm run build      # build de produção (também roda o typecheck)
```

CI (`.github/workflows/ci.yml`): a cada push na `main`, roda `npm ci`, `tsc --noEmit` e `npm run build`.
