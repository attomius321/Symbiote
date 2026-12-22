// How a page says a finding (V119). Pure, and imports nothing: the Overview says findings too.

/**
 * A finding's sentence as a page says it: core's, which `symbiote diff` and a posted review print too,
 * naming the only symbol it is about uncounted ("still used by render", not "by 1 symbol: render"), and
 * with a semicolon for each middot.
 */
export const findingMessage = (message: string): string =>
  message
    .replace(' still used by 1 symbol: ', ' still used by ')
    .replace(
      /, but 1 symbol still uses the old (name|place): (.+)$/,
      ', but $2 still uses the old $1',
    )
    .replaceAll(' · ', '; ');
