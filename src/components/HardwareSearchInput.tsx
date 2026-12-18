import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';

export interface HardwareSearchOption {
  id: string;
  label: string;
  sublabel?: string;
  keywords?: string;
  groupKind: 'desktop_cpu' | 'laptop_cpu' | 'desktop_gpu' | 'laptop_gpu' | 'integrated_gpu';
}

export interface HardwareSearchGroup {
  label: string;
  options: HardwareSearchOption[];
}

interface HardwareSearchInputProps {
  label: string;
  placeholder: string;
  currentModel: string | null;
  selectedId: string | null;
  groups: HardwareSearchGroup[];
  onSelectOption: (option: HardwareSearchOption) => void;
  onSubmitCustom?: (customModel: string) => void;
  accent?: 'emerald' | 'violet' | 'cyan';
}

export const HardwareSearchInput: React.FC<HardwareSearchInputProps> = ({
  label,
  placeholder,
  currentModel,
  selectedId,
  groups,
  onSelectOption,
  onSubmitCustom,
  accent = 'emerald',
}) => {
  const [query, setQuery] = useState(currentModel ?? '');
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setQuery(currentModel ?? '');
    }
  }, [currentModel, isEditing]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsEditing(false);
        setQuery(currentModel ?? '');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [currentModel]);

  const totalCount = useMemo(
    () => groups.reduce((acc, g) => acc + g.options.length, 0),
    [groups]
  );

  const filteredGroups = useMemo(() => {
    const raw = isEditing ? query.trim().toLowerCase() : '';
    if (!raw) {
      return groups;
    }
    const terms = raw.split(/\s+/).filter(Boolean);
    return groups
      .map((group) => ({
        label: group.label,
        options: group.options.filter((opt) => {
          const hay = `${opt.label} ${opt.sublabel ?? ''} ${opt.keywords ?? ''}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        }),
      }))
      .filter((group) => group.options.length > 0);
  }, [groups, isEditing, query]);

  const firstOption = filteredGroups[0]?.options[0] ?? null;

  const focusRing =
    accent === 'violet'
      ? 'focus:border-violet-500'
      : accent === 'cyan'
        ? 'focus:border-cyan-500'
        : 'focus:border-emerald-500';

  const commitCustom = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || !onSubmitCustom) return;
    onSubmitCustom(cleaned);
    setQuery(cleaned);
    setIsEditing(false);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setIsEditing(false);
      setQuery(currentModel ?? '');
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (firstOption && filteredGroups.length === 1 && filteredGroups[0].options.length === 1) {
        onSelectOption(firstOption);
        setIsEditing(false);
        setIsOpen(false);
      } else if (query.trim() && onSubmitCustom) {
        commitCustom(query);
      } else if (firstOption) {
        onSelectOption(firstOption);
        setIsEditing(false);
        setIsOpen(false);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className="text-[10px] mono-telemetry text-slate-500">{totalCount} models</span>
      </div>

      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setIsOpen(true);
            setIsEditing(true);
            setQuery('');
          }}
          onChange={(e) => {
            setIsEditing(true);
            setIsOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full rounded-xl bg-slate-950/90 border border-slate-700 pl-8 pr-14 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none ${focusRing}`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {isEditing && query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setIsOpen(true);
              }}
              aria-label="Clear search"
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
                setIsEditing(false);
                setQuery(currentModel ?? '');
              } else {
                setIsOpen(true);
                setIsEditing(true);
                setQuery('');
              }
            }}
            aria-label="Toggle hardware list"
            className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-xl bg-slate-950 border border-slate-700 shadow-2xl divide-y divide-slate-800/80">
          {filteredGroups.map((group) => (
            <div key={group.label} className="py-1">
              <div className="px-3 py-1 text-[10px] mono-telemetry uppercase tracking-wider text-slate-400 bg-slate-900/70 sticky top-0">
                {group.label} ({group.options.length})
              </div>
              {group.options.map((opt) => {
                const isSelected = opt.id === selectedId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectOption(opt);
                      setIsEditing(false);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'text-slate-200 hover:bg-slate-800/90'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="text-[10px] text-slate-400 truncate">{opt.sublabel}</div>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ))}

          {query.trim() && onSubmitCustom && (
            <div className="p-1.5 bg-slate-900/90 sticky bottom-0">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitCustom(query);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {filteredGroups.length === 0
                    ? `Use custom name: "${query.trim()}"`
                    : `Or apply typed name: "${query.trim()}"`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
