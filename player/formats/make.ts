/**
 * Makes what comes from definitions.json:  node player/formats/make.ts
 * - types.ts, the same shapes as TypeScript types
 * - agents/paperplay_agents/definitions.json, a copy for the agent server, which ships without this folder
 * A test makes sure that both are up to date, so nobody changes them by hand.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

interface Definition {
  $ref?: string;
  description?: string;
  type?: string;
  const?: unknown;
  enum?: string[];
  required?: string[];
  properties?: Record<string, Definition>;
  additionalProperties?: boolean | Definition;
  items?: Definition;
}

const source = readFileSync(new URL("definitions.json", import.meta.url), "utf8");

const SIMPLE: Record<string, string> = { string: "string", number: "number", integer: "number", boolean: "boolean", object: "{ [name: string]: Json }" };

function typeOf(definition: Definition): string {
  if (definition.$ref) return definition.$ref.replace("#/$defs/", "");
  if ("const" in definition) return JSON.stringify(definition.const);
  if (definition.enum) return definition.enum.map((one) => JSON.stringify(one)).join(" | ");
  if (definition.items) return `${typeOf(definition.items)}[]`;
  if (typeof definition.additionalProperties === "object") return `{ [name: string]: ${typeOf(definition.additionalProperties)} }`;
  return SIMPLE[definition.type ?? ""] ?? "Json";
}

const comment = (text: string | undefined, indent = "") => (text ? `${indent}/** ${text} */\n` : "");

function declaration(name: string, definition: Definition): string {
  if (!definition.properties) return `${comment(definition.description)}export type ${name} = ${typeOf(definition)};\n`;
  const fields = Object.entries(definition.properties).map(
    ([field, inner]) => `${comment(inner.description, "  ")}  ${field}${definition.required?.includes(field) ? "" : "?"}: ${typeOf(inner)};\n`,
  );
  return `${comment(definition.description)}export interface ${name} {\n${fields.join("")}}\n`;
}

export function made(): { path: URL; text: string }[] {
  const { $defs }: { $defs: Record<string, Definition> } = JSON.parse(source);
  const types = `// Made from definitions.json by make.ts. Don't change it by hand.\nimport type { Json } from "./check.ts";\n\n${Object.entries($defs)
    .map(([name, definition]) => declaration(name, definition))
    .join("\n")}`;
  return [
    { path: new URL("types.ts", import.meta.url), text: types },
    { path: new URL("../../agents/paperplay_agents/definitions.json", import.meta.url), text: source },
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const { path, text } of made()) writeFileSync(path, text);
