import { Callout } from "../ui/Callout";
import { ExternalLink } from "../ui/ExternalLink";
import { RefName } from "../ui/RefName";
import { Separator } from "../ui/Separator";
import { tip } from "../ui/tooltip";
import { openSettings } from "./controller";
import { ResultSection } from "./ResultSection";
import { TEXT_LINES_TITLE, type ResultView } from "./view";

export function Totals({
  result,
  idPrefix = "",
}: {
  result: Pick<
    ResultView,
    | "codeTotal"
    | "codeTitle"
    | "fileTotal"
    | "fileLabel"
    | "fileTitle"
    | "stats"
  >;
  idPrefix?: string;
}) {
  return (
    <div className="rise-in border-divider bg-raised mt-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <p
          id={`${idPrefix}code-lines`}
          {...tip(result.codeTitle)}
          className="m-0 flex flex-col"
        >
          <span
            className={`text-accent-text font-mono leading-none font-semibold ${result.codeTotal.length > 7 ? "text-[2rem] tracking-tight" : "text-display"}`}
          >
            {result.codeTotal}
          </span>{" "}
          <span className="text-muted mt-1 text-xs">code lines</span>
        </p>
        <p
          id={`${idPrefix}file-count`}
          {...tip(result.fileTitle, { align: "end" })}
          className="m-0 ml-auto flex flex-col items-end"
        >
          <span className="font-mono text-2xl leading-none font-semibold tracking-tight">
            {result.fileTotal}
          </span>{" "}
          <span className="text-muted mt-1 text-xs">{result.fileLabel}</span>
        </p>
      </div>
      <dl
        id={`${idPrefix}metrics`}
        className="border-divider mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3"
      >
        {result.stats.map((stat, index) => (
          <div
            key={stat.label}
            {...tip(stat.title, { align: index % 2 ? "end" : "start" })}
            className="flex flex-col"
          >
            <dt className="text-muted text-2xs">{stat.label}</dt>{" "}
            <dd
              id={stat.id ? `${idPrefix}${stat.id}` : undefined}
              className="m-0 font-mono text-sm font-semibold"
            >
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Sizes({
  result,
  idPrefix = "",
}: {
  result: Pick<ResultView, "snapshotSize" | "sizeTitle">;
  idPrefix?: string;
}) {
  return (
    <dl id={`${idPrefix}sizes`} className="mt-3 grid gap-1 text-xs">
      <div className="flex justify-between gap-3">
        <dt className="text-muted break-words">Size</dt>
        <dd
          id={`${idPrefix}snapshot-size`}
          {...tip(result.sizeTitle, { align: "end" })}
          className="m-0 font-mono font-medium whitespace-nowrap"
        >
          {result.snapshotSize}
        </dd>
      </div>
    </dl>
  );
}

export function OversizedFiles({ result }: { result: ResultView }) {
  const list = (
    <ul aria-label="Files too large to count" className="mt-1.5 grid gap-1">
      {result.oversizedFiles.map((file) => (
        <li key={file.path} className="flex items-baseline gap-2 text-xs">
          <ExternalLink
            href={file.url}
            className="min-w-0 font-mono wrap-anywhere underline"
          >
            {file.path}
          </ExternalLink>{" "}
          <span
            {...tip(file.sizeTitle, { align: "end" })}
            className="text-muted ml-auto font-mono whitespace-nowrap"
          >
            {file.size}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Callout tone="warning" id="oversized-files" className="mt-3">
      <p className="m-0 font-medium">{result.warning}</p>
      {result.oversizedFiles.length === 1 && list}
      {result.oversizedFiles.length > 1 && (
        <details id="oversized-file-list" className="disclosure mt-1.5">
          <summary className="text-xs">Show files</summary>
          {list}
        </details>
      )}
      {result.oversizedNote && (
        <p className="text-muted m-0 mt-1.5 text-xs">{result.oversizedNote}</p>
      )}
    </Callout>
  );
}

export function Details({
  result,
  waited,
  open,
  onToggle,
}: {
  result?: ResultView;
  waited?: string;
  open: boolean;
  onToggle: (open: boolean) => void;
}) {
  return (
    <details
      id="details"
      hidden={!result}
      open={open}
      className="disclosure border-divider mt-4 border-t pt-3"
      onToggle={(event) => onToggle(event.currentTarget.open)}
    >
      <summary className="text-sm">Analysis details</summary>
      <div id="detail-content" className="pt-1">
        {result && (
          <p
            id="revision"
            className="text-muted m-0 mt-1.5 flex items-baseline text-xs"
          >
            {result.revision.commit ? (
              <RefName
                view={{
                  name: `commit ${result.commit}`,
                  note: result.revision.note,
                }}
              />
            ) : (
              <>
                <RefName view={result.revision} />
                <Separator />
                <span className="shrink-0 whitespace-nowrap">
                  commit {result.commit}
                </span>
              </>
            )}
          </p>
        )}
        {result?.cloneSize && (
          <p
            id="clone-size"
            {...tip(result.cloneTitle, { side: "top" })}
            className="text-muted m-0 mt-1.5 text-xs"
          >
            Estimated clone size {result.cloneSize}
          </p>
        )}
        {result && waited && (
          <p id="count-waits" className="text-muted m-0 mt-1.5 text-xs">
            {waited}
          </p>
        )}
        {result && result.codeRows.length > 0 && (
          <ResultSection
            title="Code"
            titleTip="Lines of source code, not counting comments or blank lines. Code blocks in Markdown count toward their language."
            summary={result.codeSummary}
            summaryTitle={result.codeSummaryTitle}
            summaryId="code-summary"
            rows={result.codeRows}
            label="Languages by code lines"
            moreLabel="More languages by code lines"
            id="more-code-languages"
            kind="code"
          ></ResultSection>
        )}
        {result && result.textRows.length > 0 && (
          <ResultSection
            title="Text"
            titleTip={TEXT_LINES_TITLE}
            summary={result.textSummary}
            summaryTitle={result.textSummaryTitle}
            summaryId="text-summary"
            rows={result.textRows}
            label="Text formats by text lines"
            moreLabel="More text formats by text lines"
            id="more-text-formats"
            kind="text"
          ></ResultSection>
        )}
        {result && result.otherRows.length > 0 && (
          <ResultSection
            title="Other files"
            titleTip="Not recognized as a programming or text language. Their lines aren't included in code or text lines."
            summary={result.otherSummary}
            summaryTitle={result.otherSummaryTitle}
            summaryId="other-summary"
            rows={result.otherRows}
            label="Other files by lines"
            moreLabel="More other files by lines"
            id="more-other-files"
            kind="other"
          ></ResultSection>
        )}
        {result && result.mediaRows.length > 0 && (
          <ResultSection
            title="Media"
            titleTip="Images, video, audio, and fonts, recognized by extension. SVG files are listed here and aren't included in code lines."
            summary={result.mediaSummary}
            summaryTitle={result.mediaSummaryTitle}
            summaryId="media-summary"
            rows={result.mediaRows}
            label="Media by files"
            moreLabel="More media by files"
            id="more-media"
            kind="media"
          ></ResultSection>
        )}
        {result?.noLanguages && (
          <p className="text-muted m-0 mt-3 text-xs">{result.noLanguages}</p>
        )}
        {result && (
          <p
            id="coverage"
            className="text-muted border-divider m-0 mt-4 border-t pt-3 text-2xs whitespace-pre-line"
          >
            {result.coverage}
            {result.notCounted && "\n"}
            {result.notCounted?.map((part) =>
              part.link ? (
                <a
                  href={`settings.html#${part.link}`}
                  className="underline"
                  onClick={(event) => {
                    event.preventDefault();
                    openSettings(part.link);
                  }}
                >
                  {part.text}
                </a>
              ) : (
                part.text
              ),
            )}
          </p>
        )}
      </div>
    </details>
  );
}
