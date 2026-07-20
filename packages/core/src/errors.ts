/**
 * Programmer/configuration error thrown only from the composition root.
 */
export class ConfigurationError extends Error {
  override readonly name: string;

  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ConfigurationError";
  }
}
