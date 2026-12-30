import _chai from 'isotropic-dev-dependencies/lib/chai.js';
import _Error from 'isotropic-error';
import _events from 'node:events';
import _later from 'isotropic-later';
import _test from 'node:test';
import _Throttle from '../lib/throttle.js';

const _captureThrow = callbackFunction => {
        try {
            callbackFunction();
        } catch (error) {
            return error;
        }

        return null;
    },
    _rejection = promise => promise.then(() => {
        throw _Error({
            message: 'Expected the promise to reject',
            name: 'AssertionError'
        });
    }, error => error);

_test.describe('throttle', () => {
    _test.it('should construct throttle instances', () => {
        _chai.expect(_Throttle).to.be.a('function');
        _chai.expect(_Throttle).to.have.property('name').that.equals('Throttle');

        const throttle = new _Throttle();

        _chai.expect(throttle).to.be.a('Throttle');
        _chai.expect(throttle).to.be.an.instanceOf(_Throttle);
        _chai.expect(throttle).to.have.property('count', 1);
        _chai.expect(throttle).to.have.property('duration', 1000);
        _chai.expect(throttle).to.have.property('durationBuffer', 13);
        _chai.expect(throttle.wait).to.be.a('function');
        _chai.expect(throttle.mark).to.be.a('function');
        _chai.expect(throttle.tryWait).to.be.a('function');
        _chai.expect(throttle.ref).to.be.a('function');
        _chai.expect(throttle.unref).to.be.a('function');
        _chai.expect(throttle[Symbol.dispose]).to.be.a('function');
    });

    _test.it('should be a throttle object factory', () => {
        const throttle = _Throttle();

        _chai.expect(throttle).to.be.an.instanceOf(_Throttle);
        _chai.expect(throttle).to.have.property('count', 1);
        _chai.expect(throttle).to.have.property('duration', 1000);
        _chai.expect(throttle).to.have.property('durationBuffer', 13);
        _chai.expect(throttle.wait).to.be.a('function');
        _chai.expect(throttle.mark).to.be.a('function');
        _chai.expect(throttle.tryWait).to.be.a('function');
        _chai.expect(throttle.ref).to.be.a('function');
        _chai.expect(throttle.unref).to.be.a('function');
        _chai.expect(throttle[Symbol.dispose]).to.be.a('function');
    });

    _test.it('should construct with explicit options', () => {
        const throttle = _Throttle({
            count: 5,
            duration: 233,
            durationBuffer: 21
        });

        _chai.expect(throttle).to.have.property('_count', 5);
        _chai.expect(throttle).to.have.property('_duration', 233);
        _chai.expect(throttle).to.have.property('_durationBuffer', 21);
    });

    _test.it('should reject construction when count is not a positive integer', () => {
        [
            _captureThrow(() => _Throttle({
                count: 0
            })),
            _captureThrow(() => _Throttle({
                count: 1.5
            })),
            _captureThrow(() => _Throttle({
                count: 'pizza'
            }))
        ].forEach(error => {
            _chai.expect(error).to.be.an.instanceof(_Error);
            _chai.expect(error).to.have.property('name', 'ArgumentError');
        });
    });

    _test.it('should reject construction when duration is not a finite positive number', () => {
        [
            _captureThrow(() => _Throttle({
                duration: -100
            })),
            _captureThrow(() => _Throttle({
                duration: Infinity
            })),
            _captureThrow(() => _Throttle({
                duration: 'fifty'
            }))
        ].forEach(error => {
            _chai.expect(error).to.be.an.instanceof(_Error);
            _chai.expect(error).to.have.property('name', 'ArgumentError');
        });
    });

    _test.it('should reject construction when durationBuffer is not a finite non-negative number', () => {
        [
            _captureThrow(() => _Throttle({
                durationBuffer: -1
            })),
            _captureThrow(() => _Throttle({
                durationBuffer: NaN
            })),
            _captureThrow(() => _Throttle({
                durationBuffer: 'engine'
            }))
        ].forEach(error => {
            _chai.expect(error).to.be.an.instanceof(_Error);
            _chai.expect(error).to.have.property('name', 'ArgumentError');
        });
    });

    _test.it('should resolve a wait with the throttle instance', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        _chai.expect(await throttle.wait()).to.equal(throttle);
    });

    _test.it('should resolve a queued wait with the throttle instance', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 55
        });

        await throttle.wait();

        _chai.expect(await throttle.wait()).to.equal(throttle);
    });

    _test.it('should resolve multiple waits simultaneously while under the count', async () => {
        const throttle = _Throttle({
            count: 3,
            duration: 5000
        });

        await Promise.all([
            throttle.wait(),
            throttle.wait(),
            throttle.wait()
        ]);

        _chai.expect(throttle._times.length).to.equal(3);
    });

    _test.it('should delay waits that exceed the count until the window passes', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
                count: 2,
                duration: 55
            }),
            times = [];

        for (let index = 0; index < 4; index += 1) {
            await throttle.wait();

            times.push(performance.now());
        }

        _chai.expect(times.length).to.equal(4);
        _chai.expect(times[1] - times[0]).to.be.lessThan(55);
        _chai.expect(times[2] - times[1]).to.be.greaterThan(55);
        _chai.expect(times[3] - times[2]).to.be.lessThan(55);
    });

    _test.it('should resolve queued waits in order across windows', {
        timeout: 987
    }, async () => {
        const order = [],
            throttle = _Throttle({
                count: 1,
                duration: 21
            });

        await Promise.all([
            0,
            1,
            2,
            3,
            4,
            5
        ].map(async index => {
            await throttle.wait();

            order.push(index);
        }));

        _chai.expect(order).to.deep.equal([
            0,
            1,
            2,
            3,
            4,
            5
        ]);
    });

    _test.it('should prune expired timestamps', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 21
        });

        await throttle.wait();
        await _later(55);
        await throttle.wait();

        _chai.expect(throttle._times.length).to.equal(1);
    });

    _test.it('should count slots consumed by mark', {
        timeout: 987
    }, async () => {
        const start = performance.now(),
            throttle = _Throttle({
                count: 1,
                duration: 34
            });

        throttle.mark();

        await throttle.wait();

        _chai.expect(performance.now() - start).to.be.at.least(34);
    });

    _test.it('should allow mark + wait to share the same window up to the count', async () => {
        const throttle = _Throttle({
            count: 2,
            duration: 5000
        });

        throttle.mark();

        await throttle.wait();

        _chai.expect(throttle._times.length).to.equal(2);
    });

    _test.it('should return the throttle instance from mark', () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        _chai.expect(throttle.mark()).to.equal(throttle);
    });

    _test.it('should not allow mark to grow memory unbounded', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1000,
            duration: 21
        });

        for (let index = 0; index < 100; index += 1) {
            throttle.mark();
        }

        _chai.expect(throttle._times.length).to.equal(100);

        await _later(55);

        throttle.mark();

        _chai.expect(throttle._times.length).to.equal(1);
    });

    _test.it('should return false from tryWait while a wait is queued', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        {
            const promise = throttle.wait();

            _chai.expect(throttle.tryWait()).to.be.false;

            promise.cancel();

            await _rejection(promise);
        }
    });

    _test.it('should gate synchronous attempts with tryWait', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 2,
            duration: 21
        });

        _chai.expect(throttle.tryWait()).to.be.true;
        _chai.expect(throttle.tryWait()).to.be.true;
        _chai.expect(throttle.tryWait()).to.be.false;

        await _later(55);

        _chai.expect(throttle.tryWait()).to.be.true;
    });

    _test.it('should reject a wait made with an already aborted signal', async () => {
        await _rejection(_Throttle({
            count: 1,
            duration: 5000
        }).wait({
            signal: AbortSignal.abort()
        })).then(error => {
            _chai.expect(error).to.be.an.instanceof(_Error);
            _chai.expect(error).to.have.property('name', 'AbortError');
        });
    });

    _test.it('should reject a queued wait when its signal aborts', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        {
            const controller = new AbortController(),
                promise = throttle.wait({
                    signal: controller.signal
                });

            controller.abort();

            await _rejection(promise).then(error => {
                _chai.expect(error).to.be.an.instanceof(_Error);
                _chai.expect(error).to.have.property('name', 'AbortError');
            });
        }
    });

    _test.it('should reject a queued wait that times out', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        await _rejection(throttle.wait({
            timeout: 21
        })).then(error => {
            _chai.expect(error).to.be.an.instanceof(_Error);
            _chai.expect(error).to.have.property('name', 'TimeoutError');
        });
    });

    _test.it('should grant a queued wait before its timeout elapses', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 21
        });

        await throttle.wait();
        await throttle.wait({
            timeout: 34
        });

        await _later(55);

        // Nothing asserted, just making sure we're beyond the timeout and there are no exceptions
    });

    _test.it('should grant a queued wait whose signal never aborts', {
        timeout: 987
    }, async () => {
        const controller = new AbortController(),
            throttle = _Throttle({
                count: 1,
                duration: 21
            });

        await throttle.wait();
        await throttle.wait({
            signal: controller.signal
        });

        _chai.expect(controller.signal.aborted).to.be.false;
    });

    _test.it('should reject a queued wait canceled through the returned promise', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        {
            const promise = throttle.wait();

            promise.cancel();

            await _rejection(promise).then(error => {
                _chai.expect(error).to.be.an.instanceof(_Error);
                _chai.expect(error).to.have.property('name', 'CanceledError');
            });
        }
    });

    _test.it('should reject a canceled wait with a provided error', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        {
            const customError = _Error({
                    message: 'custom',
                    name: 'CustomError'
                }),
                promise = throttle.wait();

            promise.cancel({
                reason: customError
            });

            await _rejection(promise).then(error => {
                _chai.expect(error).to.equal(customError);
            });
        }
    });

    _test.it('should accept a signal supplied to the returned cancel', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        {
            const controller = new AbortController(),
                promise = throttle.wait();

            promise.cancel({
                signal: controller.signal
            });
            controller.abort();

            await _rejection(promise).then(error => {
                _chai.expect(error).to.be.an.instanceof(_Error);
                _chai.expect(error).to.have.property('name', 'AbortError');
            });
        }
    });

    _test.it('should accept signals supplied to both wait and cancel', async () => {
        const controllerA = new AbortController(),
            controllerB = new AbortController(),
            throttleA = _Throttle({
                count: 1,
                duration: 5000
            }),
            throttleB = _Throttle({
                count: 1,
                duration: 5000
            });

        await Promise.all([
            throttleA.wait(),
            throttleB.wait()
        ]);

        {
            const promiseA = throttleA.wait({
                    signal: controllerA.signal
                }),
                promiseB = throttleB.wait({
                    signal: controllerB.signal
                });

            promiseA.cancel({
                signal: controllerB.signal
            });
            promiseB.cancel({
                signal: controllerA.signal
            });

            controllerA.abort();

            await Promise.all([
                promiseA,
                promiseB
            ].map(promise => _rejection(promise).then(error => {
                _chai.expect(error).to.be.an.instanceof(_Error);
                _chai.expect(error).to.have.property('name', 'AbortError');
            })));
        }
    });

    _test.it('should ignore cancellation after a wait is granted', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
                count: 1,
                duration: 21
            }),

            promiseA = throttle.wait(),
            promiseB = throttle.wait();

        await Promise.all([
            promiseA,
            promiseB
        ]);

        promiseB.cancel();

        await throttle.wait();

        // Nothing asserted, just making sure there are no exceptions
    });

    _test.it('should expose a no-op cancel on an immediately granted wait', async () => {
        const throttle = _Throttle({
                count: 2,
                duration: 5000
            }),

            promise = throttle.wait();

        promise.cancel();

        await promise;

        await throttle.wait();

        // Nothing asserted, just making sure there are no exceptions
    });

    _test.it('should cancel one queued wait without disturbing the others', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 34
        });

        await throttle.wait();

        {
            const promiseA = throttle.wait(),
                promiseB = throttle.wait();

            _chai.expect(promiseA).to.be.a('promise');
            _chai.expect(promiseB).to.be.a('promise');

            promiseA.cancel();

            await _rejection(promiseA);

            await promiseB;

            // Nothing asserted, just making sure there are no exceptions
        }
    });

    _test.it('should allow cancellation of all pending waits', {
        timeout: 987
    }, async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 34
        });

        await throttle.wait();

        {
            const promises = [];

            for (let index = 0; index < 12; index += 1) {
                promises.push(throttle.wait());
            }

            throttle.cancelAll();

            await Promise.all(promises.map(promise => _rejection(promise).then(error => {
                _chai.expect(error).to.be.an.instanceof(_Error);
                _chai.expect(error).to.have.property('name', 'CanceledError');
            })));
        }
    });

    _test.it('should allow cancellation of all pending waits with an abort signal', {
        timeout: 987
    }, async () => {
        const controller = new AbortController(),
            throttle = _Throttle({
                count: 1,
                duration: 34
            });

        await throttle.wait();

        {
            const promises = [];

            for (let index = 0; index < 12; index += 1) {
                promises.push(throttle.wait());
            }

            throttle.cancelAll({
                signal: controller.signal
            });

            controller.abort();

            await Promise.all(promises.map(promise => _rejection(promise).then(error => {
                _chai.expect(error).to.be.an.instanceof(_Error);
                _chai.expect(error).to.have.property('name', 'AbortError');
            })));
        }
    });

    _test.it('should reject pending waits and free the timer on dispose', async () => {
        let promise;

        {
            using throttle = _Throttle({
                count: 1,
                duration: 5000
            });

            await throttle.wait();

            promise = throttle.wait();
        }

        await _rejection(promise).then(error => {
            _chai.expect(error).to.be.an.instanceof(_Error);
            _chai.expect(error).to.have.property('name', 'DisposedError');
        });
    });

    _test.it('should stop listening to abort signals on dispose', () => {
        const abortController = new AbortController();

        {
            using throttle = _Throttle();

            throttle.cancelAll({
                signal: abortController.signal
            });

            _chai.expect(_events.getEventListeners(abortController.signal, 'abort')).to.have.lengthOf(1);
        }

        _chai.expect(_events.getEventListeners(abortController.signal, 'abort')).to.have.lengthOf(0);
    });

    _test.it('should be a no-op to dispose an idle throttle', () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        throttle[Symbol.dispose]();

        _chai.expect(throttle.tryWait()).to.be.true;
    });

    _test.it('should return the throttle instance from ref and unref when idle', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 21
        });

        _chai.expect(throttle.hasRef()).to.be.true;
        _chai.expect(throttle.ref()).to.equal(throttle);
        _chai.expect(throttle.hasRef()).to.be.true;
        _chai.expect(throttle.unref()).to.equal(throttle);
        _chai.expect(throttle.hasRef()).to.be.false;

        await Promise.all([
            throttle.wait(),
            throttle.wait()
        ]);
    });

    _test.it('should return the throttle instance from ref and unref with a pending wait', async () => {
        const throttle = _Throttle({
            count: 1,
            duration: 5000
        });

        await throttle.wait();

        {
            const promise = throttle.wait();

            _chai.expect(throttle.ref()).to.equal(throttle);
            _chai.expect(throttle.unref()).to.equal(throttle);

            promise.cancel();

            await _rejection(promise);
        }
    });
});
