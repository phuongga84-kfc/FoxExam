import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Printer, List } from "lucide-react";
import { Logo } from "../components/ui";
import { versions, revisions } from "../../../backend/src/legalVersions";
import { LegalLinks } from "./Consent";

const sources = import.meta.glob<string>("./*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const titles = { terms: "Điều khoản dịch vụ", privacy: "Chính sách bảo mật" };

// Only the Markdown subset in the versioned documents. Never render raw HTML.
function inline(text: string) {
  return text
    .replaceAll("mailto\\:", "mailto:")
    .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/)
    .map((s, i) => {
      if (s.startsWith("**")) return <strong key={i}>{s.slice(2, -2)}</strong>;
      const link = s.match(/^\[([^\]]+)\]\(((?:https:\/\/|mailto:)[^)]+)\)$/);
      return link ? (
        <a key={i} href={link[2]} rel="noreferrer">
          {link[1]}
        </a>
      ) : (
        s
      );
    });
}

function content(lines: string[]) {
  const result = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i++],
      key = i;
    const article = line.match(/^## Điều (\d+)\./);
    if (article)
      result.push(
        <h2 tabIndex={-1} key={key} id={"dieu-" + article[1]}>
          {line.slice(3)}
        </h2>,
      );
    else if (line.startsWith("### "))
      result.push(<h3 key={key}>{line.slice(4)}</h3>);
    else if (line.startsWith("|")) {
      const cells = (s: string) =>
        s
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());
      const rows = [];
      i++;
      while (lines[i]?.startsWith("|")) rows.push(cells(lines[i++]));
      result.push(
        <table key={key}>
          <thead>
            <tr>
              {cells(line).map((c) => (
                <th scope="col" key={c}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, j) => (
              <tr key={j}>
                {row.map((c, k) => (
                  <td key={k}>{inline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
    } else if (/^(-|\d+\.) /.test(line)) {
      const ordered = !line.startsWith("-");
      const prefix = ordered ? /^\d+\. / : /^- /;
      const items = [line];
      while (prefix.test(lines[i])) items.push(lines[i++]);
      const children = items.map((s, j) => (
        <li key={j}>{inline(s.replace(prefix, ""))}</li>
      ));
      result.push(
        ordered ? (
          <ol key={key} start={parseInt(line)}>
            {children}
          </ol>
        ) : (
          <ul key={key}>{children}</ul>
        ),
      );
    } else result.push(<p key={key}>{inline(line)}</p>);
  }
  return result;
}

export default function LegalPage({ kind }: { kind: keyof typeof titles }) {
  const { search, hash } = useLocation();
  const [open, setOpen] = useState(false);
  const version =
    new URLSearchParams(search).get("version") ??
    versions[kind === "privacy" ? "privacyVersion" : "termsVersion"];
  const source = revisions[kind].some((r) => r.version === version)
    ? sources["./" + kind + "-" + version + ".md"]
    : undefined;
  const lines =
    source
      ?.split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean) ?? [];
  const sections = lines.filter((l) => l.startsWith("## Điều "));
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    )!;
    const previous = [document.title, meta.content];
    document.title = titles[kind] + " · FoxExam | FoxLabs";
    meta.content =
      titles[kind] +
      " FoxExam · FoxLabs. " +
      lines.slice(2, 4).join(". ").replaceAll("**", "");
    return () => {
      [document.title, meta.content] = previous;
    };
  }, [kind, version]);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, kind, version]);
  if (!source)
    return (
      <main className="standalone">
        <Logo reload />
        <h1>Không tìm thấy phiên bản</h1>
        <LegalLinks />
      </main>
    );
  return (
    <div className="legal-page">
      <header>
        <Logo reload />
        <button onClick={() => window.print()}>
          <Printer aria-hidden size={18} />
          In văn bản
        </button>
      </header>
      <main>
        <nav aria-label="Mục lục" data-open={open}>
          <button
            aria-expanded={open}
            aria-controls="legal-index"
            onClick={() => setOpen(!open)}
          >
            <List size={18} />
            Mục lục
          </button>
          <strong>Mục lục</strong>
          <div id="legal-index">
            {sections.map((line, i) => {
              const target = "#dieu-" + (i + 1);
              return (
                <a
                  key={target}
                  href={target}
                  aria-current={hash === target ? "location" : undefined}
                  onClick={() => {
                    setOpen(false);
                    requestAnimationFrame(() => {
                      const el = document.getElementById(target.slice(1));
                      el?.focus({ preventScroll: true });
                      el?.scrollIntoView();
                    });
                  }}
                >
                  {line.slice(3)}
                </a>
              );
            })}
          </div>
        </nav>
        <article>
          <header>
            <small>{lines[1].slice(3)}</small>
            <h1>{lines[0].slice(2)}</h1>
            {content(lines.slice(2, 6))}
          </header>
          {content(lines.slice(6))}
        </article>
      </main>
      <footer>
        <LegalLinks />
      </footer>
    </div>
  );
}
