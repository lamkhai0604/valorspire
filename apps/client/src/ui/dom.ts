import { STRINGS } from "./strings.ts";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function press(className: string, content: string | Node[], action: () => void): HTMLButtonElement {
  const button = el("button", className);
  button.type = "button";
  if (typeof content === "string") button.textContent = content;
  else button.append(...content);
  button.addEventListener("click", action);
  return button;
}

export function picture(className: string, src: string): HTMLImageElement {
  const img = el("img", className);
  img.src = src;
  img.alt = "";
  return img;
}

/** A hero's face with the level in the corner. */
export function portrait(face: HTMLImageElement, level: number): HTMLElement {
  const frame = el("span", "portrait");
  frame.append(face, el("span", "portrait-level", STRINGS.level(level)));
  return frame;
}

/** Text that is only touched when it changes, so screen readers and layout stay quiet. */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
