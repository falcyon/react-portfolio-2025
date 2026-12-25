import type { ComponentType } from "react";

export interface PlaygroundMeta {
  id: string;
  name: string;
  label: string;
  component: ComponentType;
}

// Static imports — 4 small components, no need for lazy loading yet
import ExplosionPlayground from "./explosion/ExplosionPlayground";
import DictionaryPlayground from "./dictionary/DictionaryPlayground";
import TerminalPlayground from "./terminal/TerminalPlayground";
import PhysicsPlayground from "./physics/PhysicsPlayground";
import WordSearchPlayground from "./wordsearch/WordSearchPlayground";

// The order they are shown in. The site opens on the first, and the corner button steps to the next.
export const playgroundRegistry: PlaygroundMeta[] = [
  {
    id: "dictionary",
    name: "Dictionary",
    label: "Dictionary definition of Leffin",
    component: DictionaryPlayground,
  },
  {
    id: "physics",
    name: "2D Bodies",
    label: "Physics word drop",
    component: PhysicsPlayground,
  },
  {
    id: "wordsearch",
    name: "Word Search",
    label: "Word search puzzle with identity words",
    component: WordSearchPlayground,
  },
  {
    id: "explosion",
    name: "Explosion",
    label: "Animated rectangles forming LEFFIN",
    component: ExplosionPlayground,
  },
  {
    id: "terminal",
    name: "Terminal",
    label: "Terminal CLI typing Leffin",
    component: TerminalPlayground,
  },
];
