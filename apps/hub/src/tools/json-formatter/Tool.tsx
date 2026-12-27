import { SegmentedControl, TextArea } from "@hussmartinez/ui/react";
import { useState } from "react";
import { formatJson, type Indent } from "./logic.ts";

const INDENTS = [
  { value: "2", label: "2 spaces" },
  { value: "4", label: "4 spaces" },
  { value: "tab", label: "Tabs" },
  { value: "min", label: "Minify" },
] as const;

export default function JsonFormatter() {
  const [text, setText] = useState("");
  const [indent, setIndent] = useState<Indent>("2");
  const result = formatJson(text, indent);
  return (
    <div className="app-tool-form">
      <TextArea label="JSON" rows={8} spellCheck={false} value={text} onValueChange={setText} />
      <SegmentedControl label="Layout" value={indent} onValueChange={setIndent} options={INDENTS} />
      {result.ok ? (
        <TextArea label="Result" rows={8} readOnly spellCheck={false} value={result.text} />
      ) : (
        <p className="app-tool-error" role="alert">
          {result.error}
        </p>
      )}
    </div>
  );
}
