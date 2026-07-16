import _Error from 'isotropic-error';
import _later from 'isotropic-later';
import _make from 'isotropic-make';
import _TimeoutCancel from 'isotropic-timeout-cancel';

const _noop = () => {
    // Do nothing
};

export default _make('Throttle', {
    cancelAll ({
        reason,
        signal
    } = {}) {
        if (signal && !signal.aborted) {
            if (!this._signalListenerMap) {
                this._signalListenerMap = new Map();
            }

            if (!this._signalListenerMap.has(signal)) {
                const listener = () => {
                    this.cancelAll({
                        signal
                    });
                };

                signal.addEventListener('abort', listener, {
                    once: true
                });

                this._signalListenerMap.set(signal, listener);
            }

            return this;
        }

        if (this._timer) {
            this._timer.cancel();
            this._timer = null;
        }

        if (this._queue) {
            const queue = this._queue;

            this._queue = null;

            for (const request of queue) {
                request.cancel({
                    reason,
                    signal
                });
            }
        }

        return this;
    },
    get count () {
        return this._count;
    },
    get duration () {
        return this._duration;
    },
    get durationBuffer () {
        return this._durationBuffer;
    },
    hasRef () {
        return this._ref;
    },
    mark () {
        const now = performance.now();

        this._prune(now);
        this._times.push(now);

        return this;
    },
    ref () {
        this._ref = true;
        this._timer?.ref();

        return this;
    },
    tryWait () {
        if (this._queue) {
            return false;
        }

        const now = performance.now();

        if (this._times.length >= this._count) {
            this._prune(now);

            if (this._times.length >= this._count) {
                return false;
            }
        }

        this._times.push(now);

        return true;
    },
    unref () {
        this._ref = false;
        this._timer?.unref();

        return this;
    },
    wait ({
        signal,
        timeout
    } = {}) {
        const {
            promise,
            reject,
            resolve
        } = Promise.withResolvers();

        promise.cancel = _noop;

        if (signal?.aborted) {
            reject(_Error({
                error: signal.reason,
                message: 'Throttle wait aborted',
                name: 'AbortError'
            }));

            return promise;
        }

        if (this._queue) {
            promise.cancel = this._createPendingRequest({
                promise,
                reject,
                resolve,
                signal,
                timeout
            });

            return promise;
        }

        {
            const now = performance.now();

            if (this._times.length >= this._count) {
                this._prune(now);

                if (this._times.length >= this._count) {
                    this._queue = [];

                    promise.cancel = this._createPendingRequest({
                        promise,
                        reject,
                        resolve,
                        signal,
                        timeout
                    });

                    this._scheduleTimer(now);

                    return promise;
                }
            }

            this._times.push(now);
        }

        resolve(this);

        return promise;
    },
    _createPendingRequest ({
        promise,
        reject,
        resolve,
        signal,
        timeout
    }) {
        let request = null;

        const cancel = _TimeoutCancel({
            onCancel: ({
                error
            }) => {
                this._unregister(request);

                if (error) {
                    reject(error);
                }
            },
            subject: 'Throttle wait',
            timeout
        });

        request = {
            cancel: config => {
                cancel.cancel(config);

                return promise;
            },
            complete: () => {
                cancel.complete();
                resolve(this);
            }
        };

        this._queue.push(request);

        if (signal) {
            cancel.cancel({
                signal
            });
        }

        return request.cancel;
    },
    _init ({
        count = 1,
        duration = 1000,
        durationBuffer = 13
    } = {}) {
        if (!Number.isInteger(count) || count < 1) {
            throw _Error({
                details: {
                    count
                },
                message: 'count must be a positive integer',
                name: 'ArgumentError'
            });
        }

        if (!Number.isFinite(duration) || duration < 1) {
            throw _Error({
                details: {
                    duration
                },
                message: 'duration must be a finite positive number',
                name: 'ArgumentError'
            });
        }

        if (!Number.isFinite(durationBuffer) || durationBuffer < 0) {
            throw _Error({
                details: {
                    durationBuffer
                },
                message: 'durationBuffer must be a finite non-negative number',
                name: 'ArgumentError'
            });
        }

        this._count = count;
        this._duration = duration;
        this._durationBuffer = durationBuffer;
        this._queue = null;
        this._ref = true;
        this._signalListenerMap = null;
        this._timer = null;
        this._times = [];

        return this;
    },
    _processQueue () {
        this._timer = null;

        const now = performance.now();

        this._prune(now);

        while (this._queue && this._times.length < this._count) {
            const request = this._queue.shift();

            if (!this._queue.length) {
                this._queue = null;
            }

            this._times.push(now);
            request.complete();
        }

        if (this._queue) {
            this._scheduleTimer(now);
        }

        return this;
    },
    _prune (now) {
        const minimumTime = now - this._duration,
            times = this._times;

        let removeCount = 0;

        while (removeCount < times.length && times[removeCount] < minimumTime) {
            removeCount += 1;
        }

        if (removeCount) {
            times.splice(0, removeCount);
        }

        return this;
    },
    _scheduleTimer (now) {
        this._timer = _later(Math.max(this._duration + this._durationBuffer - (now - this._times[0]), this._durationBuffer), () => {
            this._processQueue();
        });

        if (!this._ref) {
            this._timer.unref();
        }

        return this;
    },
    _unregister (request) {
        if (!this._queue) {
            return;
        }

        this._queue.splice(this._queue.indexOf(request), 1);

        if (!this._queue.length) {
            this._queue = null;
            this._timer.cancel();
            this._timer = null;
        }

        return this;
    },
    [Symbol.dispose] () {
        this.cancelAll({
            reason: _Error({
                message: 'Throttle disposed',
                name: 'DisposedError'
            })
        });
    }
});
