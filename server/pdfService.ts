import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  wordCount: number;
  needsOcr: boolean;
  pages: Array<{ pageNumber: number; text: string }>;
  warnings: string[];
}

export async function extractTextFromPdfBuffer(pdfBuffer: Buffer): Promise<PdfExtractionResult> {
  const uint8 = new Uint8Array(pdfBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const pages: Array<{ pageNumber: number; text: string }> = [];
  const warnings: string[] = [];

  try {
    const maxPagesToExtract = Math.min(pageCount, 40);
    if (pageCount > 40) {
      warnings.push(
        `This PDF has ${pageCount} pages. The first 40 pages were extracted for responsive reading.`,
      );
    }

    for (let pageNum = 1; pageNum <= maxPagesToExtract; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const strings: string[] = [];
      let lastY: number | null = null;

      for (const item of textContent.items) {
        if ('str' in item) {
          const currentY = Array.isArray(item.transform) ? item.transform[5] : null;
          if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 5) {
            strings.push('\n');
          } else if (strings.length > 0 && !strings[strings.length - 1].endsWith(' ')) {
            strings.push(' ');
          }
          strings.push(item.str);
          lastY = currentY;
        }
      }

      const pageText = strings
        .join('')
        .replace(/[ \t]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      pages.push({ pageNumber: pageNum, text: pageText });
    }

    const combinedText = pages
      .map((p) => (pageCount > 1 && p.text ? `Page ${p.pageNumber}\n${p.text}` : p.text))
      .filter(Boolean)
      .join('\n\n')
      .trim();

    const wordCount = combinedText ? combinedText.split(/\s+/).filter(Boolean).length : 0;
    const needsOcr = wordCount < 5;

    if (needsOcr) {
      warnings.push(
        'No embedded text layer was found in this PDF. It appears to be a scanned document—VisionVoice will run OCR on the rendered pages.',
      );
    }

    return {
      text: combinedText,
      pageCount,
      wordCount,
      needsOcr,
      pages,
      warnings,
    };
  } finally {
    await loadingTask.destroy();
  }
}
