import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, Download, FileWarning } from "lucide-react";
import { Button } from "@/components/ui";
import { findEvidenceItems } from "@/lib/pdfEvidence";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type TextPosition = {
  key: string;
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
  rotate: number;
  highlighted: boolean;
};
type Props = {
  sourceUrl: string;
  fileName: string;
  evidence: string[];
  onDownload: () => void;
};

export default function PdfEvidenceViewer({
  sourceUrl,
  fileName,
  evidence,
  onDownload,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [positions, setPositions] = useState<TextPosition[]>([]);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    let documentProxy: PDFDocumentProxy | null = null;
    let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    let renderTask: RenderTask | null = null;
    const canvas = canvasRef.current;

    const render = async () => {
      if (!canvas) return;
      setLoading(true);
      setError("");
      try {
        loadingTask = pdfjsLib.getDocument({ url: sourceUrl });
        documentProxy = await loadingTask.promise;
        if (disposed) return;
        setPageCount(documentProxy.numPages);
        const safePage = Math.min(pageNumber, documentProxy.numPages);
        if (safePage !== pageNumber) setPageNumber(safePage);
        const page = await documentProxy.getPage(safePage);
        if (disposed) return;
        const hostWidth = canvas.parentElement?.clientWidth ?? 720;
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.max(
          0.65,
          Math.min(1.5, (hostWidth - 24) / baseViewport.width),
        );
        const viewport = page.getViewport({ scale });
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        setPageSize({ width: viewport.width, height: viewport.height });
        const context = canvas.getContext("2d");
        if (!context)
          throw new Error(
            "Your browser cannot render this PDF. Download the original file instead.",
          );
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform:
            outputScale === 1
              ? undefined
              : [outputScale, 0, 0, outputScale, 0, 0],
        });
        await renderTask.promise;
        if (disposed) return;

        const content = await page.getTextContent();
        if (disposed) return;
        const textPositions: TextPosition[] = [];
        const itemTexts = content.items.map((item) =>
          "str" in item ? item.str : "",
        );
        const highlightedItems = findEvidenceItems(itemTexts, evidence);
        content.items.forEach((item, index) => {
          if (!("str" in item) || !("transform" in item) || !item.str.trim())
            return;
          const transform = pdfjsLib.Util.transform(
            viewport.transform,
            item.transform,
          );
          const fontHeight = Math.max(
            5,
            Math.hypot(transform[2], transform[3]),
          );
          const angle = Math.atan2(transform[1], transform[0]);
          textPositions.push({
            key: `${safePage}-${index}`,
            text: item.str,
            left: transform[4],
            top: transform[5] - fontHeight,
            width: Math.max(2, item.width * scale),
            height: fontHeight,
            rotate: angle,
            highlighted: highlightedItems.has(index),
          });
        });
        setPositions(textPositions);
      } catch (cause) {
        if (!disposed)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not render this PDF.",
          );
      } finally {
        if (!disposed) setLoading(false);
      }
    };

    void render();
    return () => {
      disposed = true;
      renderTask?.cancel();
      void loadingTask?.destroy();
      void documentProxy;
    };
  }, [sourceUrl, pageNumber, evidence]);

  return (
    <section
      className="overflow-hidden rounded-md border border-hairline bg-tint"
      aria-label={`PDF preview for ${fileName}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-white px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium">{fileName}</p>
          <p className="text-[11px] text-muted">
            Page {pageCount ? pageNumber : "—"} of {pageCount || "—"} ·
            highlighted text runs match the evaluation evidence
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous PDF page"
            disabled={pageNumber <= 1 || loading}
            onClick={() => setPageNumber((page) => Math.max(1, page - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next PDF page"
            disabled={!pageCount || pageNumber >= pageCount || loading}
            onClick={() =>
              setPageNumber((page) => Math.min(pageCount, page + 1))
            }
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={onDownload}>
            <Download className="h-4 w-4" />
            Download
          </Button>
        </div>
      </header>
      <div
        className="relative max-h-[620px] overflow-auto p-3"
        aria-busy={loading}
      >
        {loading && (
          <p
            className="sticky top-0 z-10 mb-2 rounded bg-white/90 px-2 py-1 text-xs text-muted"
            role="status"
          >
            Rendering PDF page…
          </p>
        )}
        {error ? (
          <div className="grid min-h-56 place-items-center p-6 text-center">
            <div>
              <FileWarning className="mx-auto mb-2 h-8 w-8 text-muted" />
              <p className="text-sm text-ink">PDF preview unavailable</p>
              <p className="mt-1 max-w-md text-xs text-muted">{error}</p>
              <Button
                className="mt-3"
                variant="outline"
                size="sm"
                onClick={onDownload}
              >
                Download original
              </Button>
            </div>
          </div>
        ) : (
          <div
            className="relative mx-auto w-fit bg-white shadow-sm"
            style={{
              width: pageSize.width || "100%",
              height: pageSize.height || 480,
            }}
          >
            <canvas ref={canvasRef} className="block max-w-none" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              {positions.map((position) => (
                <span
                  key={position.key}
                  className={
                    position.highlighted
                      ? "absolute block overflow-visible whitespace-pre bg-yellow-300/55 text-transparent"
                      : "absolute block overflow-visible whitespace-pre text-transparent"
                  }
                  style={{
                    left: position.left,
                    top: position.top,
                    width: position.width,
                    height: Math.max(position.height, 3),
                    transform: `rotate(${position.rotate}rad)`,
                    transformOrigin: "left top",
                    fontSize: position.height,
                    lineHeight: 1,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-white px-3 py-2 text-[11px] text-muted">
        <span>
          {evidence.length} evidence excerpt(s) from the selected evaluation ·
          highlights follow the PDF text layer
        </span>
        <span>Scores support human review. They do not decide outcomes.</span>
      </footer>
    </section>
  );
}
