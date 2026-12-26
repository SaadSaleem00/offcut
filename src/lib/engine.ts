export type Engine = {
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  postMessage(data: unknown): void;
  terminate(): void;
};
type Handler = (data: any, post: (reply: unknown) => void) => Promise<void>;

function lendCanvas() {
  (globalThis as Record<string, unknown>).OffscreenCanvas = function (width: number, height: number) {
    const canvas = Object.assign(document.createElement('canvas'), { width, height }) as HTMLCanvasElement & { convertToBlob: (o?: ImageEncodeOptions) => Promise<Blob> };
    canvas.convertToBlob = (o) => new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('too large'))), o?.type, o?.quality));
    return canvas;
  };
}

// iOS before 16.4 cannot draw inside a worker
const old = typeof document !== 'undefined' && typeof OffscreenCanvas === 'undefined';

export function makeEngine(worker: () => Worker, load: () => Promise<{ handle: Handler }>): Engine {
  if (!old) return worker();
  if (typeof OffscreenCanvas === 'undefined') lendCanvas();
  const engine: Engine = {
    onmessage: null, onerror: null, terminate() {},
    postMessage(data) {
      load().then(({ handle }) => handle(data, (reply) => engine.onmessage?.({ data: reply } as MessageEvent)))
        .catch(() => engine.onerror?.(new ErrorEvent('error')));
    },
  };
  return engine;
}
