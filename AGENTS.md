# app-casal — PWA (Vite + React + TypeScript)

Este projeto **não é mais Expo/React Native**. A pedido do Felipe, o rumo mudou
para **PWA**: um único código web instalável no Android e no iPhone, sem App Store,
sem conta Apple Developer e sem EAS.

## Regras da casa

- Stack: Vite + React + TypeScript, build estático em `dist/`.
- Offline-first: os dados vivem no aparelho (localStorage). Nada sai do celular
  sem a pessoa ligar a sincronização.
- Genérico: **nada** do Bloco Santo Pecado aqui — sem tridente, sem laranja/azul
  do bloco, sem categoria "Bloco", sem sons de frevo/sino.
- Tema: sálvia/teal + neutros quentes (ver `src/theme.css`).
- Nada de alarme "insistente" em tela cheia: no iOS isso não existe. Usamos
  notificações locais (ver `src/lib/notifications.ts` e o README).
- Antes de declarar pronto: `npx tsc --noEmit` e `npm run build` têm que passar.
- **APK carrega o site ao vivo (2026-12-22):** `capacitor.config.ts` tem `server.url = https://app-casal-felipeabdos-projects.vercel.app`. Cada deploy na Vercel atualiza o PWA e o APK juntos, sem reinstalar. Contrapartidas: sem internet o APK não abre; a origem do WebView mudou de `https://localhost` para o domínio da Vercel, então o localStorage do APK antigo (tarefas locais) não migra sozinho — exportar o backup JSON antes de trocar de APK e importar depois. Mudanças só na web não exigem novo APK; só mudanças nativas/plugins exigem.
- **Push por pessoa (2026-12-22):** os dois aparelhos usam o MESMO login (mesmo auth.uid), então "quem é quem" vem de `settings.devicePerson` ('a' = nameA, 'b' = nameB, Ajustes → "Este aparelho é de"), não do user_id. A inscrição de push grava `person` em `push_subscriptions`; a função `remind` filtra por ela conforme o `owner_label` da tarefa ('eu' → 'a', 'ela' → 'b', 'nos' → todas). O lembrete local (`dueTasks`) usa a mesma regra. A policy `"usuario entra na casa"` só deixa entrar na casa vazia (criação) ou por convite de quem já é membro — via funções SECURITY DEFINER, porque um `NOT EXISTS` direto na policy seria avaliado com RLS ligado e não enxergaria os membros existentes.
