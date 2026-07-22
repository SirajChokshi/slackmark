import type { ReactElement, ReactNode } from "react";
import { PACKAGE_CHANGELOGS } from "../content/changelogs.js";
import type { ChangelogItem } from "../lib/parse-changelog.js";

function renderInlineMarkdown(text: string): ReactNode {
  const nodes: ReactNode[] = [];
  const pattern =
    /\[([^\]]+)\]\((https?:\/\/[^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~/g;
  let lastIndex = 0;
  let match = pattern.exec(text);
  let key = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      nodes.push(
        <a
          className="text-ink underline decoration-soft underline-offset-2 hover:decoration-ink"
          href={match[2]}
          key={`link-${String(key)}`}
          rel="noreferrer"
          target="_blank"
        >
          {match[1]}
        </a>,
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <code
          className="rounded bg-panel px-1 py-0.5 font-mono text-[0.9em] text-ink"
          key={`code-${String(key)}`}
        >
          {match[3]}
        </code>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(<strong key={`strong-${String(key)}`}>{match[4]}</strong>);
    } else if (match[5] !== undefined) {
      nodes.push(
        <span className="line-through text-muted" key={`strike-${String(key)}`}>
          {match[5]}
        </span>,
      );
    }
    key += 1;
    lastIndex = pattern.lastIndex;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function ChangelogBullet({ item }: { readonly item: ChangelogItem }): ReactElement {
  return <li className="leading-relaxed text-[15px] text-ink/90">{renderInlineMarkdown(item.text)}</li>;
}

export function ChangelogView(): ReactElement {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-4">
      <header className="mb-10 border-b border-soft pb-6">
        <h1 className="font-display m-0 text-[clamp(2rem,4vw,2.75rem)] font-[850] tracking-tight text-ink">
          Changelog
        </h1>
        <p className="mt-2 mb-0 text-[15px] text-muted">
          Release notes for both packages. They version independently.
        </p>
        <nav aria-label="Packages on this page" className="mt-4 flex flex-wrap gap-3 text-[13px]">
          {PACKAGE_CHANGELOGS.map((entry) => (
            <a
              className="text-muted underline decoration-soft underline-offset-2 hover:text-ink hover:decoration-ink"
              href={`#${entry.packageName}`}
              key={entry.packageName}
            >
              {entry.packageName}
            </a>
          ))}
        </nav>
      </header>

      <div className="grid gap-14">
        {PACKAGE_CHANGELOGS.map((entry) => (
          <section aria-labelledby={`${entry.packageName}-title`} id={entry.packageName} key={entry.packageName}>
            <h2
              className="font-display m-0 text-[1.75rem] font-[850] tracking-tight text-ink"
              id={`${entry.packageName}-title`}
            >
              {entry.packageName}
            </h2>
            <div className="mt-6 grid gap-8">
              {entry.parsed.releases.map((release) => (
                <article key={`${entry.packageName}-${release.version}`}>
                  <h3 className="m-0 text-[1.125rem] font-bold tracking-tight text-ink">
                    {release.version}
                  </h3>
                  <div className="mt-3 grid gap-5">
                    {release.sections.map((section) => (
                      <div key={`${entry.packageName}-${release.version}-${section.title}`}>
                        <h4 className="m-0 text-[13px] font-bold tracking-wide text-muted uppercase">
                          {section.title}
                        </h4>
                        <ul className="mt-2 mb-0 grid list-disc gap-2 pl-5">
                          {section.items.map((item, index) => (
                            <ChangelogBullet
                              item={item}
                              key={`${entry.packageName}-${release.version}-${section.title}-${String(index)}`}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
