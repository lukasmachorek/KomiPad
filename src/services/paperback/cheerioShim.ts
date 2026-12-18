import * as CSSselect from 'css-select';
import type { AnyNode, ChildNode, Document, Element } from 'domhandler';
import { isTag } from 'domhandler';
import * as DomUtils from 'domutils';
import { parseDocument } from 'htmlparser2';

export interface CheerioSelection {
  length: number;
  [index: number]: AnyNode;
  find(selector: string): CheerioSelection;
  children(selector?: string): CheerioSelection;
  parent(selector?: string): CheerioSelection;
  closest(selector: string): CheerioSelection;
  next(selector?: string): CheerioSelection;
  prev(selector?: string): CheerioSelection;
  siblings(selector?: string): CheerioSelection;
  filter(selectorOrFn: string | ((index: number, el: AnyNode) => boolean)): CheerioSelection;
  not(selector: string): CheerioSelection;
  first(): CheerioSelection;
  last(): CheerioSelection;
  eq(index: number): CheerioSelection;
  slice(start: number, end?: number): CheerioSelection;
  toArray(): AnyNode[];
  get(index?: number): AnyNode | AnyNode[] | undefined;
  each(fn: (index: number, el: AnyNode) => unknown): CheerioSelection;
  map<T>(fn: (index: number, el: AnyNode) => T): { get(): T[]; toArray(): T[] };
  text(): string;
  html(): string | null;
  attr(name: string): string | undefined;
  attr(name: string, value: string): CheerioSelection;
  prop(name: string): string | boolean | undefined;
  data(name?: string): unknown;
  val(): string | undefined;
  hasClass(className: string): boolean;
  is(selector: string): boolean;
  remove(): CheerioSelection;
}

export interface CheerioAPI {
  (selector: string | AnyNode | AnyNode[] | CheerioSelection | null | undefined, context?: string | AnyNode | CheerioSelection): CheerioSelection;
  root(): CheerioSelection;
  html(node?: AnyNode | CheerioSelection): string;
  text(nodes?: CheerioSelection): string;
}

export interface CheerioStatic {
  load(html: string): CheerioAPI;
}

function uniqueNodes(nodes: AnyNode[]): AnyNode[] {
  const seen = new Set<AnyNode>();
  const out: AnyNode[] = [];
  for (const n of nodes) {
    if (!seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

function asElements(nodes: AnyNode[]): Element[] {
  return nodes.filter(isTag);
}

function safeSelectAll(selector: string, context: AnyNode | AnyNode[]): Element[] {
  const trimmed = selector.trim();
  if (!trimmed) return [];
  try {
    return CSSselect.selectAll(trimmed, context) as Element[];
  } catch {
    return [];
  }
}

function safeMatches(node: AnyNode, selector: string): boolean {
  if (!isTag(node)) return false;
  try {
    return CSSselect.is(node, selector);
  } catch {
    return false;
  }
}

function createSelection(nodes: AnyNode[], rootDoc: Document): CheerioSelection {
  const list = uniqueNodes(nodes);

  const selection: CheerioSelection = {
    length: list.length,

    find(selector: string) {
      const found: AnyNode[] = [];
      for (const n of list) {
        if ('children' in n && Array.isArray(n.children)) {
          found.push(...safeSelectAll(selector, n.children));
        }
      }
      return createSelection(found, rootDoc);
    },

    children(selector?: string) {
      const kids: Element[] = [];
      for (const n of list) {
        if ('children' in n && Array.isArray(n.children)) {
          for (const c of n.children) {
            if (isTag(c) && (!selector || safeMatches(c, selector))) {
              kids.push(c);
            }
          }
        }
      }
      return createSelection(kids, rootDoc);
    },

    parent(selector?: string) {
      const parents: AnyNode[] = [];
      for (const n of list) {
        const p = n.parent;
        if (p && isTag(p) && (!selector || safeMatches(p, selector))) {
          parents.push(p);
        }
      }
      return createSelection(parents, rootDoc);
    },

    closest(selector: string) {
      const matches: AnyNode[] = [];
      for (const n of list) {
        let curr: AnyNode | null = n;
        while (curr) {
          if (isTag(curr) && safeMatches(curr, selector)) {
            matches.push(curr);
            break;
          }
          curr = curr.parent;
        }
      }
      return createSelection(matches, rootDoc);
    },

    next(selector?: string) {
      const out: Element[] = [];
      for (const n of list) {
        let sib = n.next;
        while (sib && !isTag(sib)) sib = sib.next;
        if (sib && isTag(sib) && (!selector || safeMatches(sib, selector))) {
          out.push(sib);
        }
      }
      return createSelection(out, rootDoc);
    },

    prev(selector?: string) {
      const out: Element[] = [];
      for (const n of list) {
        let sib = n.prev;
        while (sib && !isTag(sib)) sib = sib.prev;
        if (sib && isTag(sib) && (!selector || safeMatches(sib, selector))) {
          out.push(sib);
        }
      }
      return createSelection(out, rootDoc);
    },

    siblings(selector?: string) {
      const out: Element[] = [];
      for (const n of list) {
        const parent = n.parent;
        if (parent && 'children' in parent && Array.isArray(parent.children)) {
          for (const c of parent.children) {
            if (c !== n && isTag(c) && (!selector || safeMatches(c, selector))) {
              out.push(c);
            }
          }
        }
      }
      return createSelection(out, rootDoc);
    },

    filter(selectorOrFn) {
      if (typeof selectorOrFn === 'function') {
        return createSelection(
          list.filter((el, idx) => selectorOrFn(idx, el)),
          rootDoc
        );
      }
      return createSelection(
        list.filter((el) => safeMatches(el, selectorOrFn)),
        rootDoc
      );
    },

    not(selector: string) {
      return createSelection(
        list.filter((el) => !safeMatches(el, selector)),
        rootDoc
      );
    },

    first() {
      return createSelection(list.length > 0 ? [list[0]] : [], rootDoc);
    },

    last() {
      return createSelection(list.length > 0 ? [list[list.length - 1]] : [], rootDoc);
    },

    eq(index: number) {
      const idx = index < 0 ? list.length + index : index;
      return createSelection(idx >= 0 && idx < list.length ? [list[idx]] : [], rootDoc);
    },

    slice(start: number, end?: number) {
      return createSelection(list.slice(start, end), rootDoc);
    },

    toArray() {
      return [...list];
    },

    get(index?: number) {
      if (index === undefined) return [...list];
      const idx = index < 0 ? list.length + index : index;
      return list[idx];
    },

    each(fn) {
      for (let i = 0; i < list.length; i++) {
        if (fn(i, list[i]) === false) break;
      }
      return selection;
    },

    map<T>(fn: (index: number, el: AnyNode) => T) {
      const mapped: T[] = [];
      for (let i = 0; i < list.length; i++) {
        const res = fn(i, list[i]);
        if (res !== null && res !== undefined) {
          mapped.push(res);
        }
      }
      return {
        get: () => mapped,
        toArray: () => mapped,
      };
    },

    text() {
      return DomUtils.textContent(list);
    },

    html() {
      if (list.length === 0) return null;
      return DomUtils.getInnerHTML(list[0]);
    },

    attr(name: string, value?: string): any {
      if (value !== undefined) {
        for (const el of asElements(list)) {
          el.attribs[name] = value;
        }
        return selection;
      }
      const first = list[0];
      if (!first || !isTag(first)) return undefined;
      return first.attribs?.[name];
    },

    prop(name: string) {
      const first = list[0];
      if (!first || !isTag(first)) return undefined;
      if (name === 'tagName') return first.name.toUpperCase();
      return first.attribs?.[name];
    },

    data(name?: string) {
      const first = list[0];
      if (!first || !isTag(first)) return undefined;
      if (name) {
        return first.attribs?.[`data-${name}`];
      }
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(first.attribs ?? {})) {
        if (k.startsWith('data-')) {
          out[k.slice(5)] = v;
        }
      }
      return out;
    },

    val() {
      const first = list[0];
      if (!first || !isTag(first)) return undefined;
      return first.attribs?.value ?? DomUtils.textContent(first);
    },

    hasClass(className: string) {
      const first = list[0];
      if (!first || !isTag(first)) return false;
      const cls = first.attribs?.class ?? '';
      return cls.split(/\s+/).includes(className);
    },

    is(selector: string) {
      return list.some((el) => safeMatches(el, selector));
    },

    remove() {
      for (const n of list) {
        DomUtils.removeElement(n as ChildNode);
      }
      return selection;
    },
  };

  for (let i = 0; i < list.length; i++) {
    selection[i] = list[i];
  }

  return selection;
}

export const cheerioShim: CheerioStatic = {
  load(html: string): CheerioAPI {
    const doc = parseDocument(typeof html === 'string' ? html : String(html ?? ''));

    const $: CheerioAPI = Object.assign(
      (
        selector: string | AnyNode | AnyNode[] | CheerioSelection | null | undefined,
        context?: string | AnyNode | CheerioSelection
      ): CheerioSelection => {
        if (!selector) return createSelection([], doc);
        if (typeof selector === 'string') {
          const trimmed = selector.trim();
          if (trimmed.startsWith('<') && trimmed.endsWith('>')) {
            const frag = parseDocument(trimmed);
            return createSelection(frag.children, doc);
          }
          if (context) {
            if (typeof context === 'string') {
              const ctxNodes = safeSelectAll(context, doc);
              return createSelection(ctxNodes, doc).find(trimmed);
            }
            if ('toArray' in context && typeof context.toArray === 'function') {
              return createSelection(context.toArray(), doc).find(trimmed);
            }
            return createSelection([context as AnyNode], doc).find(trimmed);
          }
          return createSelection(safeSelectAll(trimmed, doc), doc);
        }

        if (Array.isArray(selector)) {
          return createSelection(selector, doc);
        }

        if ('toArray' in selector && typeof selector.toArray === 'function') {
          return createSelection(selector.toArray(), doc);
        }

        return createSelection([selector as AnyNode], doc);
      },
      {
        root: () => createSelection([doc], doc),
        html: (node?: AnyNode | CheerioSelection) => {
          if (!node) return DomUtils.getOuterHTML(doc);
          if ('toArray' in node && typeof node.toArray === 'function') {
            return node
              .toArray()
              .map((n) => DomUtils.getOuterHTML(n))
              .join('');
          }
          return DomUtils.getOuterHTML(node as AnyNode);
        },
        text: (nodes?: CheerioSelection) => {
          if (!nodes) return DomUtils.textContent(doc);
          return nodes.text();
        },
      }
    );

    return $;
  },
};
