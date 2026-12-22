/** Modelo pronto de check-up de viagem: 25 itens em 6 grupos.
 *  Herdado do app original (que já tinha essa lista), com textos genéricos. */

export const TRAVEL_GROUPS = ['Documentos', 'Roupas', 'Higiene', 'Saúde', 'Eletrônicos', 'Antes de sair'];

export const TRAVEL_TEMPLATE: Array<{ group: string; text: string }> = [
  { group: 'Documentos', text: 'RG ou passaporte' },
  { group: 'Documentos', text: 'Passagens e reservas' },
  { group: 'Documentos', text: 'Cartões e dinheiro' },
  { group: 'Documentos', text: 'Seguro viagem' },
  { group: 'Roupas', text: 'Camisetas' },
  { group: 'Roupas', text: 'Calças ou bermudas' },
  { group: 'Roupas', text: 'Roupa íntima e meias' },
  { group: 'Roupas', text: 'Pijama' },
  { group: 'Roupas', text: 'Casaco' },
  { group: 'Roupas', text: 'Calçados' },
  { group: 'Higiene', text: 'Escova e pasta de dente' },
  { group: 'Higiene', text: 'Desodorante' },
  { group: 'Higiene', text: 'Shampoo e sabonete' },
  { group: 'Higiene', text: 'Protetor solar' },
  { group: 'Saúde', text: 'Remédios de uso contínuo' },
  { group: 'Saúde', text: 'Kit de primeiros socorros' },
  { group: 'Eletrônicos', text: 'Celular e carregador' },
  { group: 'Eletrônicos', text: 'Power bank' },
  { group: 'Eletrônicos', text: 'Fones de ouvido' },
  { group: 'Eletrônicos', text: 'Adaptador de tomada' },
  { group: 'Antes de sair', text: 'Fechar gás e janelas' },
  { group: 'Antes de sair', text: 'Desligar aparelhos da tomada' },
  { group: 'Antes de sair', text: 'Tirar o lixo' },
  { group: 'Antes de sair', text: 'Check-in online' },
  { group: 'Antes de sair', text: 'Mala pesada e fechada' },
];
