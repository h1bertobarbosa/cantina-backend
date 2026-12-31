// Sem style: 'currency', que separa o "R$" com um espaco especial e atrapalha a busca por texto
export const formatBRL = (value: number | string): string =>
  `R$ ${Number(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
