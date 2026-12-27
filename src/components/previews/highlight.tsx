import type { Element, ElementContent, Root, RootContent } from "hast";
import { common, createLowlight } from "lowlight";
import { Fragment, type ReactNode } from "react";

const lowlight = createLowlight(common);
/** Coloring very long code would block the window, so it is shown plain. */
const maxHighlighted = 50_000;

/** Returns React elements, never an HTML string, so copied code cannot become markup. */
export function highlight(code: string, language: string | null): ReactNode {
  if (!language || code.length > maxHighlighted || !lowlight.registered(language)) return code;
  return renderNodes((lowlight.highlight(language, code) as Root).children);
}

function renderNodes(nodes: (RootContent | ElementContent)[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "text") return <Fragment key={index}>{node.value}</Fragment>;
    if (node.type !== "element") return null;
    const names = (node as Element).properties.className;
    return (
      <span key={index} className={Array.isArray(names) ? names.join(" ") : undefined}>
        {renderNodes(node.children)}
      </span>
    );
  });
}
