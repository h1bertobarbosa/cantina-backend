import { formatBRL } from './format-brl';

describe('formatBRL', () => {
  it.each([
    [5, 'R$ 5,00'],
    [5.5, 'R$ 5,50'],
    ['5.50', 'R$ 5,50'],
    [1234.5, 'R$ 1.234,50'],
  ])('formats %s with a plain space', (value, expected) => {
    expect(formatBRL(value)).toBe(expected);
  });
});
