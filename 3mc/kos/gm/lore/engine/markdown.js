// KOSGA Markdown renderer: small, no dependencies, safe (all HTML in the text is escaped).
// Supports: # headings, paragraphs, line breaks, **bold**, *italic*, ~~strike~~, `code`, ``` code blocks ```,
// > quotes, - / 1. lists (nested by indentation), --- rules, | tables |, [text](url), ![alt](media/x.png),
// [[id]] / [[id|label]] archive links, ||redaction||.
// Returns { html, toc: [{ level, text, id }] } (toc: # and ## headings).

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^(https?:|mailto:|#|media\/|\.\/|[a-z0-9_-]+\.[a-z]+$)/i.test(u) && !/^javascript:/i.test(u) ? u : '#');
export const slug = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, '')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';

// opts.link(id, label) -> html for [[id|label]]; opts.media(path) -> url for images
export function inline(text, opts = {}) {
  const keep = [];
  const hold = (html) => `\u0000${keep.push(html) - 1}\u0000`;
  let s = String(text);
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  s = s.replace(/\|\|([\s\S]*?)\|\|/g, (_, c) => hold(`<span class="redacted" title="REDACTED">${esc(c.replace(/\S/g, '█'))}</span>`));
  s = s.replace(/\[\[([a-z0-9-]+)(?:\|([^\]]*))?\]\]/g, (_, id, label) =>
    hold(opts.link ? opts.link(id, label) : esc(label || id)));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
    hold(`<img src="${esc(opts.media ? opts.media(src) : safeUrl(src))}" alt="${esc(alt)}" loading="lazy">`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const url = safeUrl(u), ext = /^https?:/.test(url);
    return hold(`<a href="${esc(url)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${inline(t, { ...opts, abbreviation: undefined })}</a>`);
  });
  if (opts.abbreviation) s = s.replace(/\b[A-Za-z][A-Za-z0-9]{1,7}\b/g, (word) => {
    const html = opts.abbreviation(word);
    return html ? hold(html) : word;
  });
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<b>$1</b>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>').replace(/(^|\W)_(?!\s)(.+?)_(?=\W|$)/g, '$1<i>$2</i>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/ {2,}\n|\\\n|\n/g, '<br>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}

export function renderMarkdown(md, opts = {}) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const toc = [], used = new Set();
  const out = [];
  let i = 0;
  const isBlank = (l) => !l.trim();
  const listRe = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const startsBlock = (l) => /^(#{1,6})\s|^```|^\s*>|^(\*\s*){3,}$|^(-\s*){3,}$|^\|/.test(l) || listRe.test(l);

  function list(baseIndent) {
    const first = listRe.exec(lines[i]);
    const ordered = /\d/.test(first[2]);
    const items = [];
    while (i < lines.length) {
      const m = listRe.exec(lines[i]);
      if (!m || m[1].length < baseIndent) break;
      if (m[1].length > baseIndent) { items[items.length - 1].sub.push(list(m[1].length)); continue; }
      if (/\d/.test(m[2]) !== ordered) break;
      const it = { text: [m[3]], sub: [] };
      items.push(it); i++;
      while (i < lines.length && !isBlank(lines[i]) && !listRe.test(lines[i]) && /^\s+\S/.test(lines[i])) it.text.push(lines[i++].trim());
    }
    const tag = ordered ? 'ol' : 'ul';
    return `<${tag}>${items.map((it) => `<li>${inline(it.text.join('\n'), opts)}${it.sub.join('')}</li>`).join('')}</${tag}>`;
  }

  while (i < lines.length) {
    const l = lines[i];
    if (isBlank(l)) { i++; continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l))) {
      const level = m[1].length, html = inline(m[2], opts);
      let id = slug(html), n = 2; while (used.has(id)) id = `${slug(html)}-${n++}`; used.add(id);
      if (level <= 2) toc.push({ level, text: html.replace(/<[^>]+>/g, ''), id });
      const h = Math.min(level + 1, 6);       // # in an article = h2 (the title is the h1)
      out.push(`<h${h} id="${id}">${html}</h${h}>`); i++;
    } else if (/^```/.test(l)) {
      const code = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++; out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (/^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/.test(l.trim())) {
      out.push('<hr>'); i++;
    } else if (/^\s*>/.test(l)) {
      const q = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${renderMarkdown(q.join('\n'), opts).html}</blockquote>`);
    } else if (listRe.test(l)) {
      out.push(list(listRe.exec(l)[1].length));
    } else if (/^\|/.test(l) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(l); i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(`<div class="tablewrap"><table><thead><tr>${head.map((c) => `<th>${inline(c, opts)}</th>`).join('')}</tr></thead><tbody>${
        rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c, opts)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else {
      const p = [];
      while (i < lines.length && !isBlank(lines[i]) && !(p.length && startsBlock(lines[i]))) p.push(lines[i++]);
      out.push(`<p>${inline(p.join('\n'), opts)}</p>`);
    }
  }
  return { html: out.join('\n'), toc };
}

// Plain text (for search and snippets).
export function plainText(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, '$1').replace(/\[\[([a-z0-9-]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\|\|[\s\S]*?\|\|/g, ' ')
    .replace(/[#>*_`~|-]+/g, ' ').replace(/\s+/g, ' ').trim();
}
