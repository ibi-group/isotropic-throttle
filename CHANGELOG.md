# isotropic-throttle Changelog

## 0.1.2 - 2026-12-29

### Fixed

**Disposing a throttle removes its abort listeners.** The listeners stayed attached to every signal that was given to `cancelAll`, so a signal that outlived the throttle kept it in memory.

**The `timeout` of `wait` works with long and calendar durations.** A `timeout` over 24.8 days elapsed immediately, and a `Temporal.Duration` with weeks, months, or years threw a `RangeError`. The fix comes from `isotropic-timeout-cancel` `~0.1.2`.

### Changed

- Depends on `isotropic-cancel`, which keeps track of the abort listeners.
- The README has badges now, and its license link is fixed.
- Recommends `node ^26.15.1` / `npm ^11.21.3`.

### Internal

- The `lint` script includes `package.json`.

## 0.1.1 - 2026-08-23

### Changed

- Recommends `node ^26.7.0` / `npm ^11.19.0`.
- `repository` now uses npm's preferred object form with explicit `type` and `url` properties rather than the `github:` shorthand. This is package metadata only.

No runtime behavior changed in this release.

## 0.1.0 - 2026-07-15

Initial release. A sliding-window rate limiter for asynchronous operations.

### What it does

Caps how many operations may run within any rolling window of time. `await throttle.wait()` resolves as soon as a slot is available, consuming it at that moment.

### Features

- **Sliding window**, not fixed buckets. Activity expires continuously, so a burst at the end of one window does not immediately get a fresh allowance at an arbitrary boundary.
- **Configuration**: `count` (slots per window, default `1`), `duration` (window length in milliseconds, default `1000`), and `durationBuffer` (default `13` ms).
- **Fair ordering.** Queued waits resolve in the order requested.
- **Cancelable.** A pending wait can be aborted with an `AbortSignal`, a `timeout`, or the returned promise's own `cancel({ reason, signal })`. Rejections are `isotropic-error` instances named `AbortError`, `CanceledError`, `DisposedError`, or `TimeoutError`. A canceled wait consumes no slot.
- **`tryWait()`** consumes a slot immediately and synchronously, or reports that none is free, without queueing.
- **`mark()`** records consumption that happened outside the throttle, so local accounting can be reconciled with a remote limit.
- **`using` support** via `Symbol.dispose`, which releases the timer and settles any pending waits.
- Invalid options throw an `isotropic-error` named `ArgumentError`.
- Ships as native ES modules. There is no CommonJS entry point.
- Recommends `node ^26.5.0` / `npm ^11.17.0`. Uses the global `Temporal` object, so it may not work with older engines without a polyfill.

### Dependencies

`isotropic-error`, `isotropic-later`, `isotropic-make`, `isotropic-timeout-cancel`.
