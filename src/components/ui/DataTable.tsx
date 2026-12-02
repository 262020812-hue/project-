import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortKey?: string;
  className?: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  sortBy,
  sortDir,
  onSort,
  empty,
}: {
  columns: Array<TableColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  empty?: React.ReactNode;
}) {
  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#0B192C]/12 bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-[#0B192C]/60">
            {columns.map((col) => {
              const sortable = Boolean(col.sortKey && onSort);
              const active = sortable && sortBy === col.sortKey;
              return (
                <th
                  key={col.key}
                  className={`py-3 px-4 whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  } ${col.className || ''}`}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort?.(col.sortKey!)}
                      className={`inline-flex items-center gap-1 hover:text-[#0B192C] cursor-pointer ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      {active ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-[#D95D16]" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-[#D95D16]" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-40" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#0B192C]/10">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-[#FAF9F6]/80 transition-colors">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`py-3.5 px-4 ${col.align === 'right' ? 'text-right' : 'text-left'} ${
                    col.className || ''
                  }`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
