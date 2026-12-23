import { Link } from "react-router-dom";
import { ArrowLeft, Command } from "lucide-react";

const shortcuts = [
  ["Ctrl / Cmd + K", "Open the command palette"],
  ["?", "Open this keyboard shortcut reference"],
  ["g, then d", "Go to Dashboard"],
  ["g, then j", "Go to Jobs"],
  ["g, then c", "Go to Candidates"],
  ["Esc", "Close the open drawer or dialog"],
];

export default function ShortcutsPage() {
  return (
    <div className="space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" />
        Dashboard
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Keyboard shortcuts</h1>
        <p className="text-sm text-muted mt-1">
          Move around OTech without leaving the keyboard.
        </p>
      </div>
      <section className="card max-w-2xl">
        <div className="flex items-center gap-2 mb-4">
          <Command className="w-4 h-4 text-muted" />
          <h2 className="font-semibold">Shortcuts</h2>
        </div>
        <div className="divide-y divide-hairline">
          {shortcuts.map(([key, action]) => (
            <div
              key={key}
              className="py-3 flex items-center justify-between gap-4"
            >
              <span className="text-sm">{action}</span>
              <kbd className="text-xs px-2 py-1 rounded border border-hairline bg-tint whitespace-nowrap">
                {key}
              </kbd>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted mt-4">
          Navigation chord shortcuts are supported when focus is not inside a
          text field.
        </p>
      </section>
    </div>
  );
}
