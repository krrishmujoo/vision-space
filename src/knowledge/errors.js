export class ImportError extends Error {
  constructor(code, message) { super(message); this.name = "ImportError"; this.code = code; }
}
export const isAbort = (error) => error?.name === "AbortError";
export function throwIfAborted(signal) {
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
}
