/* Портик: Promise.withResolvers есть в Safari только с 17.4, а воркер pdf.js его зовет. Ставим замену и только потом грузим сам воркер (import с await, чтобы порядок был именно такой). */
if (typeof Promise.withResolvers !== 'function') Promise.withResolvers = function(){ let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
await import('./pdf.worker.min.mjs');
