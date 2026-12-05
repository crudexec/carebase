"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Search, Pill, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input, Badge, Button } from "@/components/ui";
import {
  MedicationSearchResult,
  MEDICATION_ROUTE_LABELS,
} from "@/lib/emar/types";

interface MedicationSearchProps {
  id?: string;
  onManualEntry?: (name: string) => void;
  onSelect: (medication: MedicationSearchResult) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function MedicationSearch({
  id,
  onManualEntry,
  onSelect,
  placeholder = "Search medications (e.g., Lipitor, Metformin)...",
  className,
  disabled = false,
}: MedicationSearchProps) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<MedicationSearchResult[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isOpen, setIsOpen] = React.useState(false);
  const [dropdownStyle, setDropdownStyle] = React.useState<React.CSSProperties>(
    {},
  );
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listId = React.useId();
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    const term = query.trim();
    setResults([]);
    setActiveIndex(-1);
    setIsOpen(false);
    setIsLoading(false);
    setFailed(false);
    if (term.length < 3 || disabled) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/medications/search?q=${encodeURIComponent(term)}&limit=15`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Medication lookup failed");
        const data = await response.json();
        if (!controller.signal.aborted) setResults(data.results);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsOpen(document.activeElement === inputRef.current);
        }
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, disabled]);

  // Calculate dropdown position based on input element
  const updateDropdownPosition = React.useCallback(() => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const openAbove = below < Math.min(328, rect.top);
      setDropdownStyle({
        position: "fixed",
        ...(openAbove
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        maxHeight: Math.min(
          320,
          Math.max(0, (openAbove ? rect.top : below) - 8),
        ),
        left: rect.left,
        width: rect.width,
        zIndex: 9999,
      });
    }
  }, []);

  // Update position when dropdown opens or on scroll/resize
  React.useEffect(() => {
    if (isOpen) {
      updateDropdownPosition();
      window.addEventListener("scroll", updateDropdownPosition, true);
      window.addEventListener("resize", updateDropdownPosition);
      return () => {
        window.removeEventListener("scroll", updateDropdownPosition, true);
        window.removeEventListener("resize", updateDropdownPosition);
      };
    }
  }, [isOpen, updateDropdownPosition]);

  const handleSelect = (result: MedicationSearchResult) => {
    inputRef.current?.focus();
    onSelect(result);
    setQuery("");
    setResults([]);
    setIsOpen(false);
  };

  // Render dropdown using portal to escape overflow:hidden containers
  const renderDropdown = () => {
    if (typeof document === "undefined") return null;
    if (!isOpen) return null;

    const dropdownContent = (
      <div id={listId} role="listbox" aria-label="Matching medications">
        {results.length > 0 && (
          <div
            style={dropdownStyle}
            className="bg-white border border-border rounded-md shadow-lg max-h-80 overflow-y-auto"
          >
            {results.map((result, index) => (
              <button
                key={result.rxcui}
                id={listId + "-" + index}
                role="option"
                aria-selected={index === activeIndex}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                type="button"
                onClick={() => handleSelect(result)}
                className="w-full flex flex-col px-3 py-2 text-left hover:bg-background-secondary aria-selected:bg-background-secondary transition-colors border-b border-border last:border-b-0"
              >
                <div className="flex items-center gap-2">
                  <Pill className="w-4 h-4 text-foreground-tertiary flex-shrink-0" />
                  <span className="text-sm font-medium text-foreground break-words flex-1">
                    {result.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1 ml-6">
                  <span className="text-xs text-foreground-secondary">
                    {result.genericName}
                  </span>
                  {result.strength && (
                    <Badge variant="default" className="text-xs py-0">
                      {result.strength}
                    </Badge>
                  )}
                  {result.form && (
                    <span className="text-xs text-foreground-tertiary">
                      {result.form}
                    </span>
                  )}
                  <span className="text-xs text-foreground-tertiary">
                    {MEDICATION_ROUTE_LABELS[result.route]}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {query.length >= 3 && results.length === 0 && !isLoading && (
          <div
            style={dropdownStyle}
            className="bg-white border border-border rounded-md shadow-lg p-4 text-center text-sm text-foreground-secondary"
          >
            {failed
              ? "Medication search is unavailable."
              : `No medications found for “${query}”`}
          </div>
        )}
      </div>
    );

    return createPortal(dropdownContent, document.body);
  };

  return (
    <div className={cn("relative", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-[1_1_12rem]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-tertiary" />
          <Input
            id={id}
            aria-label="Search medications"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            aria-activedescendant={
              isOpen && activeIndex >= 0
                ? listId + "-" + activeIndex
                : undefined
            }
            onBlur={() => setIsOpen(false)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setIsOpen(false);
              } else if (
                results.length &&
                (event.key === "ArrowDown" || event.key === "ArrowUp")
              ) {
                event.preventDefault();
                setIsOpen(true);
                const next =
                  event.key === "ArrowDown"
                    ? Math.min(activeIndex + 1, results.length - 1)
                    : activeIndex < 0
                      ? results.length - 1
                      : Math.max(activeIndex - 1, 0);
                setActiveIndex(next);
                document
                  .getElementById(listId + "-" + next)
                  ?.scrollIntoView?.({ block: "nearest" });
              } else if (event.key === "Enter") {
                event.preventDefault();
                if (isOpen && results[activeIndex])
                  handleSelect(results[activeIndex]);
              }
            }}
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="pl-9 pr-9"
            onFocus={() => results.length > 0 && setIsOpen(true)}
            disabled={disabled}
          />
          {isLoading && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-tertiary animate-spin" />
          )}
        </div>
        {onManualEntry && (
          <Button
            type="button"
            variant="secondary"
            disabled={disabled || !query.trim()}
            onClick={() => {
              onManualEntry(query.trim());
              setQuery("");
              setIsOpen(false);
              inputRef.current?.focus();
            }}
          >
            Add typed name
          </Button>
        )}
      </div>

      {renderDropdown()}
    </div>
  );
}
