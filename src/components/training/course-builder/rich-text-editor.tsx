"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  RemoveFormatting,
  Underline,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isValidUrl } from "./shared";

const ALLOWED_TAGS = new Set([
  "P", "BR", "STRONG", "B", "EM", "I", "U", "H2", "H3", "H4",
  "UL", "OL", "LI", "BLOCKQUOTE", "A",
]);
const DROPPED_TAGS = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "HEAD", "IFRAME", "OBJECT"]);

/** Keeps structure (headings, lists, links) from pasted content and drops styling and scripts. */
function sanitizeHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");

  const clean = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent ?? "");
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const element = node as HTMLElement;
    let tag = element.tagName;
    if (DROPPED_TAGS.has(tag)) return null;
    if (tag === "H1") tag = "H2";
    if (tag === "DIV") tag = "P";

    const children = document.createDocumentFragment();
    element.childNodes.forEach((child) => {
      const cleaned = clean(child);
      if (cleaned) children.appendChild(cleaned);
    });

    if (!ALLOWED_TAGS.has(tag)) return children;

    const result = document.createElement(tag.toLowerCase());
    if (tag === "A") {
      const href = element.getAttribute("href") ?? "";
      if (!isValidUrl(href)) return children;
      result.setAttribute("href", href);
      result.setAttribute("target", "_blank");
      result.setAttribute("rel", "noopener noreferrer");
    }
    result.appendChild(children);
    return result;
  };

  const container = document.createElement("div");
  doc.body.childNodes.forEach((child) => {
    const cleaned = clean(child);
    if (cleaned) container.appendChild(cleaned);
  });
  return container.innerHTML;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type ToolbarButton = {
  label: string;
  icon: typeof Bold;
  command: string;
  value?: string;
  state?: string;
};

const TOOLBAR: ToolbarButton[][] = [
  [
    { label: "Heading", icon: Heading2, command: "formatBlock", value: "h2" },
    { label: "Subheading", icon: Heading3, command: "formatBlock", value: "h3" },
    { label: "Normal text", icon: Pilcrow, command: "formatBlock", value: "p" },
  ],
  [
    { label: "Bold", icon: Bold, command: "bold", state: "bold" },
    { label: "Italic", icon: Italic, command: "italic", state: "italic" },
    { label: "Underline", icon: Underline, command: "underline", state: "underline" },
  ],
  [
    { label: "Bulleted list", icon: List, command: "insertUnorderedList", state: "insertUnorderedList" },
    { label: "Numbered list", icon: ListOrdered, command: "insertOrderedList", state: "insertOrderedList" },
    { label: "Callout", icon: Quote, command: "formatBlock", value: "blockquote" },
  ],
];

export function RichTextEditor({
  initialValue,
  onChange,
  placeholder = "Write the lesson here…",
}: {
  /** Read once on mount. Remount the editor (change its key) to load different content. */
  initialValue: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialValue;
      document.execCommand("defaultParagraphSeparator", false, "p");
    }
    // Only on mount: the editor owns its DOM after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = useCallback(() => {
    const element = editorRef.current;
    if (!element) return;
    // A cleared editor is left holding a lone <br>; treat that as empty.
    if (!element.textContent?.trim() && !element.querySelector("img,li")) {
      if (element.innerHTML !== "") element.innerHTML = "";
      onChange("");
      return;
    }
    onChange(element.innerHTML);
  }, [onChange]);

  const refreshActive = useCallback(() => {
    const element = editorRef.current;
    const selection = window.getSelection();
    if (!element || !selection?.anchorNode || !element.contains(selection.anchorNode)) return;
    const next: Record<string, boolean> = {};
    for (const group of TOOLBAR) {
      for (const button of group) {
        if (button.state) next[button.state] = document.queryCommandState(button.state);
      }
    }
    setActive(next);
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refreshActive);
    return () => document.removeEventListener("selectionchange", refreshActive);
  }, [refreshActive]);

  function run(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    emit();
    refreshActive();
  }

  function openLink() {
    const selection = window.getSelection();
    savedRange.current = selection && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : null;
    setLinkUrl("");
    setLinkOpen(true);
  }

  function applyLink() {
    const url = /^https?:\/\//i.test(linkUrl.trim()) ? linkUrl.trim() : `https://${linkUrl.trim()}`;
    setLinkOpen(false);
    if (!isValidUrl(url)) return;

    const element = editorRef.current;
    if (!element) return;
    element.focus();
    const selection = window.getSelection();
    if (savedRange.current && selection) {
      selection.removeAllRanges();
      selection.addRange(savedRange.current);
    }
    if (selection && selection.isCollapsed) {
      document.execCommand(
        "insertHTML",
        false,
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`
      );
    } else {
      document.execCommand("createLink", false, url);
      element.querySelectorAll("a").forEach((anchor) => {
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer");
      });
    }
    emit();
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    if (html) {
      document.execCommand("insertHTML", false, sanitizeHtml(html));
    } else {
      const text = event.clipboardData.getData("text/plain");
      const paragraphs = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
      if (paragraphs.length > 1) {
        document.execCommand(
          "insertHTML",
          false,
          paragraphs.map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`).join("")
        );
      } else {
        document.execCommand("insertText", false, text);
      }
    }
    emit();
  }

  return (
    <div className="rounded-lg border bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
      <div className="flex flex-wrap items-center gap-1 border-b bg-background-secondary/60 px-2 py-1.5 rounded-t-lg">
        {TOOLBAR.map((group, groupIndex) => (
          <div key={groupIndex} className="flex items-center gap-0.5 pr-1.5 mr-0.5 border-r last:border-r-0">
            {group.map((button) => (
              <button
                key={button.label}
                type="button"
                title={button.label}
                aria-label={button.label}
                aria-pressed={button.state ? !!active[button.state] : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => run(button.command, button.value)}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded text-foreground-secondary hover:bg-white hover:text-foreground transition-colors",
                  button.state && active[button.state] && "bg-white text-primary shadow-sm"
                )}
              >
                <button.icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        ))}
        <div className="relative flex items-center gap-0.5">
          <button
            type="button"
            title="Add link"
            aria-label="Add link"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openLink}
            className="flex h-8 w-8 items-center justify-center rounded text-foreground-secondary hover:bg-white hover:text-foreground transition-colors"
          >
            <Link2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Clear formatting"
            aria-label="Clear formatting"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => run("removeFormat")}
            className="flex h-8 w-8 items-center justify-center rounded text-foreground-secondary hover:bg-white hover:text-foreground transition-colors"
          >
            <RemoveFormatting className="h-4 w-4" />
          </button>
          {linkOpen && (
            <div className="absolute left-0 top-full z-20 mt-1 flex w-72 items-center gap-2 rounded-lg border bg-white p-2 shadow-lg">
              <input
                autoFocus
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyLink();
                  }
                  if (event.key === "Escape") setLinkOpen(false);
                }}
                placeholder="Paste a link and press Enter"
                className="h-8 flex-1 rounded border px-2 text-sm focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={applyLink}
                className="h-8 rounded bg-primary px-3 text-xs font-medium text-white hover:bg-primary-hover"
              >
                Add
              </button>
            </div>
          )}
        </div>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Lesson content"
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onPaste={handlePaste}
        className="lesson-content lesson-editor min-h-[320px] px-5 py-4 focus:outline-none"
      />
    </div>
  );
}
