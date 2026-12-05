"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Input, Label, Textarea } from "@/components/ui";
import {
  formatMedicationList,
  medicationKeys,
  medicationLabels,
  readMedicationList,
  writeMedicationList,
  type MedicationEntry,
} from "@/lib/medications/medication-list";
import { MedicationSearch } from "./medication-search";

interface MedicationListFieldProps {
  id: string;
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
  error?: boolean;
}

function loadList(value: string) {
  const parsed = readMedicationList(value);
  return { value, ...parsed, showNotes: !!parsed.notes };
}

export function MedicationListField({
  id,
  value,
  onChange,
  disabled,
  error,
}: MedicationListFieldProps) {
  const [list, setList] = useState(() => loadList(value));
  if (value !== list.value) setList(loadList(value));
  const { entries, notes } = list;

  function update(nextEntries: MedicationEntry[], nextNotes: string) {
    const nextValue = writeMedicationList(nextEntries, nextNotes);
    setList({
      value: nextValue,
      entries: nextEntries,
      notes: nextNotes,
      showNotes: list.showNotes,
    });
    onChange(nextValue);
  }

  function add(name: string) {
    const entry = { name, dose: "", frequency: "", route: "", changes: "" };
    update([...entries, entry], notes);
  }

  function edit(index: number, key: keyof MedicationEntry, text: string) {
    update(
      entries.map((entry, i) =>
        i === index ? { ...entry, [key]: text } : entry,
      ),
      notes,
    );
  }

  if (disabled) {
    return (
      <p className="whitespace-pre-wrap break-words text-sm">
        {formatMedicationList(value) || "No medications recorded."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <MedicationSearch
        id={id}
        placeholder={
          entries.length
            ? "Search for another medication"
            : "Search medications by name (3 or more letters)"
        }
        onSelect={(medication) => add(medication.name)}
        onManualEntry={add}
      />
      {entries.map((entry, i) => (
        <fieldset key={i} className="rounded-md border border-border px-3 pb-3">
          <legend className="px-1 text-sm font-medium">
            Medication {i + 1}
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {medicationKeys.map((key) => (
              <div
                key={key}
                className={
                  key === "name" || key === "changes" ? "sm:col-span-3" : ""
                }
              >
                <Label htmlFor={id + "-" + i + "-" + key}>
                  {medicationLabels[key]}
                </Label>
                <Input
                  id={id + "-" + i + "-" + key}
                  value={entry[key]}
                  onChange={(event) => edit(i, key, event.target.value)}
                />
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove medication ${i + 1}`}
            onClick={() =>
              update(
                entries.filter((_, j) => i !== j),
                notes,
              )
            }
          >
            <Trash2 className="mr-1.5 h-4 w-4" /> Remove
          </Button>
        </fieldset>
      ))}
      {list.showNotes && (
        <div className="space-y-1">
          <Label htmlFor={id + "-notes"}>Medication notes</Label>
          <Textarea
            id={id + "-notes"}
            rows={3}
            value={notes}
            error={error}
            onChange={(event) => update(entries, event.target.value)}
          />
        </div>
      )}
    </div>
  );
}
