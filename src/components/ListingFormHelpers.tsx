import { ChevronDown, Lock, Plus, Sparkles, Star, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

export function AiFieldBadge({ label = 'Used by AI copy generator' }: { label?: string }) {
  return (
    <span
      title={label}
      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-600 align-middle"
      aria-label={label}
    >
      <Sparkles className="w-3 h-3 fill-emerald-500/20 text-emerald-600" />
    </span>
  );
}

export function FieldLabel({
  htmlFor,
  children,
  required = false,
  ai = false,
}: {
  htmlFor?: string;
  children: string;
  required?: boolean;
  ai?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1"
    >
      <span>{children}</span>
      {required && <span className="text-red-500 font-semibold">*</span>}
      {ai && <AiFieldBadge />}
    </label>
  );
}

export function SectionHeading({
  title,
  subtitle,
  staffOnly = false,
}: {
  title: string;
  subtitle?: string;
  staffOnly?: boolean;
}) {
  return (
    <div className="pb-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-start gap-2.5">
        <span
          className="w-1 h-4 rounded-full bg-emerald-600 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {staffOnly && (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-md">
          <Lock className="w-3 h-3 text-emerald-700" />
          Staff Only · Private
        </span>
      )}
    </div>
  );
}

interface TagMultiSelectProps {
  id?: string;
  values: string[];
  suggestions: readonly string[];
  placeholder?: string;
  maxTags?: number;
  disabled?: boolean;
  onChange: (next: string[]) => void;
}

export function TagMultiSelect({
  id,
  values,
  suggestions,
  placeholder = 'Type to select tags',
  maxTags = 12,
  disabled = false,
  onChange,
}: TagMultiSelectProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const normalizedExisting = new Set(values.map((v) => v.toLowerCase()));
  const filteredSuggestions = suggestions.filter(
    (s) =>
      !normalizedExisting.has(s.toLowerCase()) &&
      (!query.trim() || s.toLowerCase().includes(query.trim().toLowerCase())),
  );

  const addTag = (raw: string) => {
    const cleaned = raw.trim().slice(0, 50);
    if (!cleaned || values.length >= maxTags) return;
    if (normalizedExisting.has(cleaned.toLowerCase())) {
      setQuery('');
      return;
    }
    onChange([...values, cleaned]);
    setQuery('');
  };

  const removeTag = (tag: string) => {
    onChange(values.filter((v) => v !== tag));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (query.trim()) {
        addTag(query);
      }
    } else if (e.key === 'Backspace' && !query && values.length > 0) {
      removeTag(values[values.length - 1]);
    }
  };

  return (
    <div className="relative">
      <div className="min-h-9 px-2 py-1 border border-slate-200 rounded-lg bg-white flex flex-wrap items-center gap-1.5 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15">
        {values.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 text-xs font-medium bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded-md"
          >
            {tag}
            {!disabled && (
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove ${tag}`}
                className="text-emerald-600 hover:text-emerald-950"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </span>
        ))}
        <input
          id={id}
          type="text"
          disabled={disabled}
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 160);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={values.length === 0 ? placeholder : 'Add tag...'}
          className="flex-1 min-w-[110px] h-6 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-label="Toggle tag suggestions"
          className="p-1 text-slate-400 hover:text-emerald-700 shrink-0"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {open && !disabled && (filteredSuggestions.length > 0 || query.trim()) && (
        <div className="absolute z-30 mt-1 left-0 right-0 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg p-1.5 space-y-0.5">
          {filteredSuggestions.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addTag(item);
              }}
              className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 rounded flex items-center justify-between"
            >
              <span>{item}</span>
              <Plus className="w-3 h-3 text-emerald-600" />
            </button>
          ))}
          {query.trim() &&
            !suggestions.some((s) => s.toLowerCase() === query.trim().toLowerCase()) &&
            !normalizedExisting.has(query.trim().toLowerCase()) && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addTag(query);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded flex items-center gap-1.5"
              >
                <Plus className="w-3 h-3 text-emerald-700" />
                Add &ldquo;{query.trim()}&rdquo;
              </button>
            )}
        </div>
      )}
    </div>
  );
}

interface StarRatingInputProps {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (rating: number) => void;
}

export function StarRatingInput({
  label,
  value,
  disabled = false,
  onChange,
}: StarRatingInputProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <div className="flex items-center gap-1" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              onClick={() => onChange(value === star ? 0 : star)}
              aria-label={`${label}: ${star} out of 5 stars`}
              aria-pressed={active}
              className="p-0.5 rounded hover:scale-110 transition-transform disabled:opacity-50"
            >
              <Star
                className={`w-4 h-4 ${
                  active
                    ? 'fill-emerald-500 text-emerald-600'
                    : 'fill-slate-200 text-slate-300'
                }`}
              />
            </button>
          );
        })}
        {value > 0 && (
          <span className="ml-1.5 text-[11px] font-mono text-emerald-800 font-medium tabular-nums w-6 text-right">
            {value}/5
          </span>
        )}
      </div>
    </div>
  );
}
