declare module 'libheif-js/libheif-wasm/libheif.js' {
  type Photo = { get_width(): number; get_height(): number; is_primary?(): number | boolean; display(into: ImageData, done: (r: ImageData | null) => void): void };
  export default function engine(options: { wasmBinary: ArrayBuffer }): { HeifDecoder: new () => { decode(bytes: Uint8Array): Photo[] } };
}
