// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseLastJson(output: string): any {
  const lastJsonStart = output.lastIndexOf("\n{");
  const jsonStr = lastJsonStart >= 0
    ? output.slice(lastJsonStart)
    : output;
  return JSON.parse(jsonStr.trim());
}
