// Pracovní část pdf.js nemá vlastní typy; potřebujeme jen to, že ji jde naimportovat.
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}
