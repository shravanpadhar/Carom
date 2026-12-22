import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const FIXTURES = resolve(__dirname, '../../fixtures');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const loadFixture = (name: string): any => JSON.parse(readFileSync(resolve(FIXTURES, name), 'utf8'));
