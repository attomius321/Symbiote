// The times in the tools' answers (decision 1379): as the machine's clock says them, with their
// offset. In UTC, as Symbiote keeps them, an agent told the person an hour that was not theirs.

/** An instant as Symbiote writes it, and nothing else in the text. */
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

const two = (n: number) => String(n).padStart(2, '0');

/** `iso` by the machine's clock, to the second: `2026-12-30T07:20:10+02:00`; as it is if no time. */
export function localTime(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(two).join('-');
  const time = [at.getHours(), at.getMinutes(), at.getSeconds()].map(two).join(':');
  const offset = -at.getTimezoneOffset();
  const [hours, minutes] = [Math.floor(Math.abs(offset) / 60), Math.abs(offset) % 60];
  return `${day}T${time}${offset < 0 ? '-' : '+'}${two(hours)}:${two(minutes)}`;
}

/** `JSON.stringify`'s replacer: a value that is an instant by the machine's clock, the rest as is. */
export const localTimes = (_key: string, value: unknown): unknown =>
  typeof value === 'string' && INSTANT.test(value) ? localTime(value) : value;
