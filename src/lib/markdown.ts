function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function renderMarkdown(text: string): string {
  let html = text

  // Code blocks: ```lang\n...\n```
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_match, _lang, code) => {
    const escaped = escapeHtml(code.trimEnd())
    return `<pre><code>${escaped}</code></pre>`
  })

  // Process line by line
  const lines = html.split("\n")
  const result: string[] = []
  let inPre = false

  for (const line of lines) {
    if (line.includes("<pre>")) inPre = true
    if (inPre) {
      result.push(line)
      if (line.includes("</pre>")) inPre = false
      continue
    }

    let processed = line

    // Headings
    if (processed.startsWith("### ")) {
      processed = `<h3>${processed.slice(4)}</h3>`
      result.push(processed)
      continue
    }
    if (processed.startsWith("## ")) {
      processed = `<h2>${processed.slice(3)}</h2>`
      result.push(processed)
      continue
    }
    if (processed.startsWith("# ")) {
      processed = `<h1>${processed.slice(2)}</h1>`
      result.push(processed)
      continue
    }

    // Unordered list
    if (/^[-*] /.test(processed)) {
      processed = `<li>${processed.slice(2)}</li>`
    }
    // Ordered list
    else if (/^\d+\. /.test(processed)) {
      processed = `<li>${processed.replace(/^\d+\. /, "")}</li>`
    }
    // Empty line → break
    else if (processed.trim() === "") {
      result.push("")
      continue
    }
    // Regular paragraph
    else {
      processed = `<p>${processed}</p>`
    }

    // Inline formatting
    processed = processed.replace(/`([^`]+)`/g, "<code>$1</code>")
    processed = processed.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    processed = processed.replace(/\*([^*]+)\*/g, "<em>$1</em>")

    result.push(processed)
  }

  return result.join("\n")
}
