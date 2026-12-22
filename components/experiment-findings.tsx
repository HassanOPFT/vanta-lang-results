"use client";

import type {
  ExperimentFindings,
  ExperimentFindingsTable,
} from "@/lib/experiments";

function FindingsTable({ table }: { table: ExperimentFindingsTable }) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold text-foreground">{table.title}</h4>
      <div className="overflow-x-auto rounded-md border border-separator">
        <table className="min-w-full border-collapse text-left text-sm">
          <caption className="absolute h-px w-px overflow-hidden whitespace-nowrap border-0 p-0 [clip:rect(0,0,0,0)]">
            {table.title}
          </caption>
          <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
            <tr>
              {table.columns.map((column) => (
                <th key={column} className="px-3 py-2 font-medium" scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-separator/60">
            {table.rows.map((row, rowIndex) => {
              const isLast = rowIndex === table.rows.length - 1;
              const emphasize = Boolean(table.emphasizeLastRow && isLast);
              return (
                <tr key={`${table.title}-${row[0]}`}>
                  {row.map((cell, cellIndex) => (
                    <td
                      key={`${table.title}-${rowIndex}-${cellIndex}`}
                      className={
                        emphasize
                          ? "px-3 py-2 font-semibold tabular-nums text-foreground"
                          : "px-3 py-2 tabular-nums text-foreground"
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ExperimentFindingsView({
  findings,
}: {
  findings: ExperimentFindings;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-lg border border-separator bg-surface/40 p-4">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-foreground">Findings</h2>
        <p className="max-w-3xl text-sm text-foreground">{findings.tldr}</p>
      </div>

      {findings.tables.map((table) => (
        <FindingsTable key={table.title} table={table} />
      ))}

      {findings.sections.map((section) => (
        <div key={section.title} className="flex flex-col gap-3">
          <h3 className="text-base font-semibold text-foreground">
            {section.title}
          </h3>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph} className="max-w-3xl text-sm text-foreground">
              {paragraph}
            </p>
          ))}
          {section.tables?.map((table) => (
            <FindingsTable key={table.title} table={table} />
          ))}
        </div>
      ))}
    </section>
  );
}
