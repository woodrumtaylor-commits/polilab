/** "82%" or a dash when there is nothing to average. */
export const formatPercent = (value: number | null): string => (value === null ? "—" : `${Math.round(value)}%`);

/** Points without floating-point tails: 7, 7.5, 6.67. */
export const formatPoints = (value: number): string => String(Math.round(value * 100) / 100);

export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
