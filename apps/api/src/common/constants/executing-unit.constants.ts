export const FALLBACK_EXECUTING_CNES = '2606712';

export function getDefaultExecutingCnes(): string {
  return (process.env.DEFAULT_EXECUTING_CNES || FALLBACK_EXECUTING_CNES).replace(/\D/g, '');
}
