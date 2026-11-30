import { Injectable } from '@nestjs/common';
import { SlidingWindowCounter } from './sliding-window-counter';

/**
 * In-process sliding-window counters that the alert evaluator reads. They are fed from the HTTP layer
 * (every response, including guard rejections), rate limiters, circuit breakers and background jobs.
 */
@Injectable()
export class OperationalSignals {
  private readonly http = new SlidingWindowCounter();
  private readonly http5xx = new SlidingWindowCounter();
  private readonly rateLimited = new SlidingWindowCounter();
  private readonly backgroundErrors = new SlidingWindowCounter();
  private readonly rateLimitedByTier = new Map<string, number>();

  recordHttp(status: number): void {
    this.http.add();
    if (status >= 500) this.http5xx.add();
  }

  recordRateLimited(tier: string): void {
    this.rateLimited.add();
    this.rateLimitedByTier.set(tier, (this.rateLimitedByTier.get(tier) ?? 0) + 1);
  }

  recordBackgroundError(): void {
    this.backgroundErrors.add();
  }

  /** HTTP volume and 5xx count over the trailing window, used to compute an error rate. */
  httpStats(windowSeconds: number): { total: number; errors5xx: number; rate5xx: number } {
    const total = this.http.sum(windowSeconds);
    const errors5xx = this.http5xx.sum(windowSeconds);
    return { total, errors5xx, rate5xx: total === 0 ? 0 : errors5xx / total };
  }

  rateLimitedCount(windowSeconds: number): number {
    return this.rateLimited.sum(windowSeconds);
  }

  backgroundErrorCount(windowSeconds: number): number {
    return this.backgroundErrors.sum(windowSeconds);
  }

  snapshot() {
    return {
      http5xxLast5m: this.http5xx.sum(300),
      httpLast5m: this.http.sum(300),
      rateLimitedLast5m: this.rateLimited.sum(300),
      rateLimitedByTier: Object.fromEntries(this.rateLimitedByTier),
      backgroundErrorsLast5m: this.backgroundErrors.sum(300),
    };
  }
}
