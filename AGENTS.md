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
