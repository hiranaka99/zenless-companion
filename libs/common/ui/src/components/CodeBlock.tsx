import { CopyIcon } from 'lucide-react'

export function CodeBlock({ text }: { text: string }) {
  const lines = text.split(/\r\n|\r|\n/)

  return (
    <div className="relative px-2 pb-2">
      <button
        type="button"
        aria-label="Copy"
        className="absolute top-1 right-3 rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        onClick={() => navigator.clipboard.writeText(text)}
      >
        <CopyIcon className="size-4" aria-hidden />
      </button>
      <code
        spellCheck="false"
        className="block w-full overflow-auto rounded-md bg-background p-3 pr-12 font-mono text-[0.8125rem] leading-snug whitespace-pre-wrap [counter-reset:line]"
      >
        {lines.map((line, index) => {
          // Wrapped lines start as far in as their first character
          const indent = `${line.search(/\S/) * 7.5 + 20}px`
          return (
            <span
              key={index}
              className="block [counter-increment:line] before:inline-block before:w-[2.5em] before:pr-[1em] before:text-right before:text-muted-foreground before:content-[counter(line)]"
              style={{ paddingLeft: indent, textIndent: `-${indent}` }}
            >
              {line}
            </span>
          )
        })}
      </code>
    </div>
  )
}
