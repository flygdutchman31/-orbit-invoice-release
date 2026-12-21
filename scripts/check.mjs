import { readFile } from 'node:fs/promises';
import { checkDemo, proofLink } from '../dist/evidence.mjs';
const data = JSON.parse(await readFile(new URL('../dist/demo.json', import.meta.url)));
for (const row of await checkDemo(data))
  console.log(row.amount, 'XLM', row.reason || 'Matched', proofLink(row.hash));
