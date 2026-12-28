import {
  Button,
  ButtonLink,
  DownloadIcon,
  FileDropZone,
  ProgressBar,
} from "@hussmartinez/ui/react";
import { type ReactNode, type Ref, useEffect, useRef } from "react";
import { appConfig } from "../../app.config.ts";
import { EDITOR_ICONS, FALLBACK_ICON, TOOL_ICONS } from "../../catalog/icons.tsx";
import { TOOLS, toolPath } from "../../catalog/tools.ts";
import { pageCountText } from "./pages.ts";
import type { OpenedPdf } from "./sdk.ts";
import { type PdfWork, rejectionText } from "./ui.tsx";

/**
 * The flow the four PDF tools share, on screen: choose files; then a grid
 * of the files' cards or pages beside a panel with the tool's options and
 * its one big button; then the result, with its download, the way back to
 * the options, and the other PDF tools to continue with.
 *
 * Nothing here touches the browser while rendering, so each tool renders to
 * HTML at build time and hydrates to the same markup. The SDK loads only
 * when a file is chosen.
 */

interface PdfFlowProps {
  /** The tool's slug, so that "continue with" leaves it out. */
  readonly slug: string;
  readonly work: PdfWork;
  /** Whether the tool takes several files, or one. */
  readonly multiple?: boolean;
  /** Whether a file has been chosen: the empty state, or the workspace. */
  readonly hasFiles: boolean;
  readonly onFiles: (files: File[]) => void;
  /** The grid of cards, on the left of the workspace. */
  readonly grid: ReactNode;
  /** The heading of the panel on its right. */
  readonly panelTitle: string;
  /** The panel's options and its button. */
  readonly panel: ReactNode;
}

export function PdfFlow({
  slug,
  work,
  multiple = false,
  hasFiles,
  onFiles,
  grid,
  panelTitle,
  panel,
}: PdfFlowProps) {
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const hadResult = useRef(false);
  const { result } = work;
  const showing = result !== undefined;

  // Focus follows the screen: to the result's heading when it appears, and
  // back to the panel when the person returns to the options.
  useEffect(() => {
    if (showing) resultHeading.current?.focus();
    else if (hadResult.current) panelHeading.current?.focus();
    hadResult.current = showing;
  }, [showing]);

  return (
    <div className="app-pdf-flow">
      <div role="status" className="hm-visually-hidden">
        {work.busy === "reading" && "Reading the PDF…"}
        {work.busy === "building" && "Making the new PDF…"}
        {result && `Done: ${pageCountText(result.pageCount)}. The new PDF is ready to download.`}
      </div>
      {result ? (
        <ResultScreen slug={slug} work={work} headingRef={resultHeading} />
      ) : hasFiles ? (
        <div className="app-pdf-workspace">
          <div className="app-pdf-grid-area">{grid}</div>
          <aside className="app-pdf-panel" aria-labelledby="app-pdf-panel-title">
            <h2
              id="app-pdf-panel-title"
              className="app-pdf-panel-title"
              ref={panelHeading}
              tabIndex={-1}
            >
              {panelTitle}
            </h2>
            {panel}
            <WorkProblems work={work} />
          </aside>
        </div>
      ) : (
        <>
          <PdfDropArea work={work} multiple={multiple} onFiles={onFiles} />
          <WorkProblems work={work} />
        </>
      )}
    </div>
  );
}

interface DropProps {
  readonly work: PdfWork;
  readonly multiple: boolean;
  readonly onFiles: (files: File[]) => void;
}

/** The empty state: the whole area takes dropped files, and one big button chooses them. */
function PdfDropArea({ work, multiple, onFiles }: DropProps) {
  return (
    <FileDropZone
      accept="application/pdf,.pdf"
      multiple={multiple}
      disabled={work.busy !== undefined}
      buttonLabel={multiple ? "Select PDF files" : "Select a PDF file"}
      hint={multiple ? "or drop PDFs here" : "or drop a PDF here"}
      classNames={{
        root: "app-pdf-drop",
        button: "app-pdf-drop-button",
        hint: "app-pdf-drop-hint",
      }}
      onFiles={onFiles}
      onFilesRejected={(rejections) => work.fail(rejectionText(rejections))}
    />
  );
}

/** In the panel: choose more files, or another file in place of the one chosen. */
export function PdfAddMore({ work, multiple, onFiles }: DropProps) {
  return (
    <FileDropZone
      accept="application/pdf,.pdf"
      multiple={multiple}
      disabled={work.busy !== undefined}
      buttonLabel={multiple ? "Add more PDFs" : "Choose another PDF"}
      buttonVariant="secondary"
      hint={multiple ? "or drop PDFs here" : "or drop a PDF here"}
      classNames={{ root: "app-pdf-add", hint: "app-pdf-drop-hint" }}
      onFiles={onFiles}
      onFilesRejected={(rejections) => work.fail(rejectionText(rejections))}
    />
  );
}

/** The tool's one big button. */
export function PdfPrimaryAction({
  children,
  disabled,
  onClick,
}: {
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) {
  return (
    <Button variant="primary" className="app-pdf-primary" disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

/** The work's progress, and its error. */
function WorkProblems({ work }: { readonly work: PdfWork }) {
  return (
    <>
      {work.busy && (
        <ProgressBar
          label={work.busy === "reading" ? "Reading the PDF" : "Making the new PDF"}
          {...(work.progress === undefined ? {} : { value: work.progress, max: 1 })}
        />
      )}
      {work.error && (
        <p className="app-tool-error" role="alert">
          {work.error}
        </p>
      )}
    </>
  );
}

const pdfEditor = appConfig.editors.find(({ name }) => name === "PDF Editor");
const EditorIcon = EDITOR_ICONS["PDF Editor"] ?? FALLBACK_ICON;

/** The result: the download, the way back, and the tools to go on with. */
function ResultScreen({
  slug,
  work,
  headingRef,
}: {
  readonly slug: string;
  readonly work: PdfWork;
  readonly headingRef: Ref<HTMLHeadingElement>;
}) {
  const { result } = work;
  if (!result) return null;
  const others = TOOLS.filter((tool) => tool.category === "pdf" && tool.slug !== slug);
  return (
    <div className="app-pdf-result">
      <h2 className="app-pdf-result-title" ref={headingRef} tabIndex={-1}>
        Your PDF is ready
      </h2>
      <p className="app-pdf-result-details">{pageCountText(result.pageCount)}</p>
      <div className="app-pdf-result-actions">
        <ButtonLink
          href={result.url}
          download={result.name}
          variant="primary"
          className="app-pdf-primary"
          startIcon={<DownloadIcon />}
        >
          Download {result.name}
        </ButtonLink>
        <Button variant="secondary" onClick={work.dismiss}>
          Back to editing
        </Button>
      </div>
      <h3 className="app-pdf-continue-title">Continue with</h3>
      <ul className="app-pdf-continue">
        {others.map((tool) => {
          const Icon = TOOL_ICONS[tool.slug] ?? FALLBACK_ICON;
          return (
            <li key={tool.slug}>
              <a className="app-pdf-continue-link" href={toolPath(tool.slug)}>
                <span className="app-tool-icon app-tool-icon-pdf">
                  <Icon />
                </span>
                <span className="app-tool-card-name">{tool.name}</span>
              </a>
            </li>
          );
        })}
        {pdfEditor && (
          <li>
            <a className="app-pdf-continue-link" href={pdfEditor.url}>
              <span className="app-tool-icon app-tool-icon-pdf">
                <EditorIcon />
              </span>
              <span className="app-tool-card-name">{pdfEditor.name}</span>
            </a>
          </li>
        )}
      </ul>
    </div>
  );
}

/** The single-file tools' chosen file: its name, shown only as text, and its pages. */
export function PdfFileLine({ pdf }: { readonly pdf: OpenedPdf }) {
  return (
    <p className="app-pdf-file">
      <span className="app-pdf-file-name">{pdf.file.name}</span>{" "}
      <span className="app-pdf-file-pages">{pageCountText(pdf.pageCount)}</span>
    </p>
  );
}
