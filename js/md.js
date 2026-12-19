// Mini safe Markdown renderer (XSS-escaped before formatting)
(function (global) {
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function inline(text) {
    let s = esc(text);
    // Inline code first using placeholders
    const codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) {
      codes.push('<code class="inline">' + c + "</code>");
      return "\u0000CODE" + (codes.length - 1) + "\u0000";
    });
    // Bold
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Italic (single *)
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    // Links [label](url): allow only http(s) hyperlinks; render plain label otherwise
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      if (/^https?:\/\//i.test(url)) {
        return '<a href="' + url + '" target="_blank" rel="noopener">' + label + "</a>";
      }
      return label;
    });
    // Restore codes
    s = s.replace(/\u0000CODE(\d+)\u0000/g, function (_, idx) {
      return codes[Number(idx)];
    });
    return s;
  }

  function formatListItemText(raw) {
    const txt = raw.replace(/^(?:[-*]|\d+\.)\s+/, "");
    const cb = txt.match(/^\[([ xX])\]\s+(.*)$/);
    if (cb) {
      const checked = cb[1].toLowerCase() === "x" ? " checked" : "";
      return '<input type="checkbox" disabled' + checked + '> ' + inline(cb[2]);
    }
    return inline(txt);
  }

  function indentOf(line) {
    const m = line.match(/^(\s*)/);
    return m ? m[1].replace(/\t/g, "  ").length : 0;
  }

  function renderListBlock(listLines, rootTag) {
    if (!listLines.length) return "";
    const baseIndent = indentOf(listLines[0]);
    const items = [];
    let idx = 0;
    while (idx < listLines.length) {
      const cur = listLines[idx];
      const curIndent = indentOf(cur);
      const body = formatListItemText(cur.trim());
      idx++;
      // Collect deeper indented lines as nested sublist
      const subLines = [];
      while (idx < listLines.length && indentOf(listLines[idx]) > curIndent) {
        subLines.push(listLines[idx]);
        idx++;
      }
      if (subLines.length) {
        const subTag = /^\s*\d+\.\s+/.test(subLines[0]) ? "ol" : "ul";
        items.push("<li>" + body + renderListBlock(subLines, subTag) + "</li>");
      } else {
        items.push("<li>" + body + "</li>");
      }
      // Guard against unexpected dedent inside recursive call
      if (curIndent < baseIndent) break;
    }
    return "<" + rootTag + ">" + items.join("") + "</" + rootTag + ">";
  }

  function render(md) {
    if (!md) return "";
    const lines = String(md).replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let i = 0;

    function isTableSep(l) {
      const t = l.trim();
      if (!t.startsWith("|")) return false;
      const cells = t.replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); });
      return cells.length > 0 && cells.every(function (c) { return /^:?-{2,}:?$/.test(c); });
    }

    while (i < lines.length) {
      const line = lines[i];
      const trim = line.trim();

      if (!trim) {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^---+$/.test(trim)) {
        out.push("<hr>");
        i++;
        continue;
      }

      // Heading
      const mh = trim.match(/^(#{1,4})\s+(.+)$/);
      if (mh) {
        const lvl = mh[1].length;
        out.push("<h" + lvl + ">" + inline(mh[2]) + "</h" + lvl + ">");
        i++;
        continue;
      }

      // Table
      if (trim.startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const parseRow = function (r) {
          return r.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); });
        };
        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        let html = '<div class="table-wrap"><table><thead><tr>' + headers.map(function (h) { return "<th>" + inline(h) + "</th>"; }).join("") + "</tr></thead><tbody>";
        rows.forEach(function (r) {
          html += "<tr>" + r.map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>";
        });
        html += "</tbody></table></div>";
        out.push(html);
        continue;
      }

      // Blockquote
      if (trim.startsWith(">")) {
        const bq = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          bq.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        out.push("<blockquote>" + bq.map(inline).join("<br>") + "</blockquote>");
        continue;
      }

      // Unordered list (supports nested sub-lists including numbered children and - [ ] checkboxes)
      if (/^[-*]\s+/.test(trim)) {
        const listLines = [];
        const baseIndent = indentOf(line);
        while (
          i < lines.length &&
          (/^\s*[-*]\s+/.test(lines[i]) || (indentOf(lines[i]) > baseIndent && /^\s*\d+\.\s+/.test(lines[i])))
        ) {
          listLines.push(lines[i]);
          i++;
        }
        out.push(renderListBlock(listLines, "ul"));
        continue;
      }

      // Ordered list (supports nested sub-lists)
      if (/^\d+\.\s+/.test(trim)) {
        const listLines = [];
        while (i < lines.length && /^\s*(?:\d+\.|[-*])\s+/.test(lines[i])) {
          listLines.push(lines[i]);
          i++;
        }
        out.push(renderListBlock(listLines, "ol"));
        continue;
      }

      // Paragraph
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s+|[-*]\s+|\d+\.\s+|>|---+$)/.test(lines[i].trim()) &&
        !(lines[i].trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        pLines.push(inline(lines[i].trim()));
        i++;
      }
      out.push("<p>" + pLines.join("<br>") + "</p>");
    }

    return out.join("\n");
  }

  global.DIL_MD = { escape: esc, inline: inline, render: render };
})(window);
