declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfData {
    numpages: number;
    text: string;
  }
  const pdfParse: (dataBuffer: Buffer) => Promise<PdfData>;
  export default pdfParse;
}
