import { QuotaErrorCode, QuotaSnapshot } from '../types/quota';

export interface QuotaProvider {
  readonly id: 'agy-cli' | 'demo';
  isAvailable(): Promise<boolean>;
  fetchQuota(signal?: AbortSignal): Promise<QuotaSnapshot>;
}

export class QuotaFetchError extends Error {
  public readonly code: QuotaErrorCode;
  public readonly details?: string;

  constructor(code: QuotaErrorCode, message: string, details?: string) {
    super(message);
    this.name = 'QuotaFetchError';
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, QuotaFetchError.prototype);
  }
}
