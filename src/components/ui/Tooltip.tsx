import React, { useId, useState } from 'react';
import { HelpCircle } from 'lucide-react';

export const Tooltip: React.FC<{
  content: string;
  children?: React.ReactNode;
  label?: string;
}> = ({ content, children, label = 'More information' }) => {
  const [open, setOpen] = useState(false);
  const tipId = useId();

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? tipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center justify-center text-[#0B192C]/45 hover:text-[#D95D16] transition-colors cursor-pointer"
      >
        {children ?? <HelpCircle className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2.5 rounded-lg bg-[#0B192C] text-white text-[11px] leading-relaxed shadow-lg z-50 pointer-events-none font-normal text-left"
        >
          {content}
        </span>
      )}
    </span>
  );
};
