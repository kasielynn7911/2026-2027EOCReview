import { readFileSync } from 'node:fs';

// The keyed bank is injected on the server. Never commit it to the public
// repository or expose it as a browser asset.
const json=process.env.EOC_ASSESSMENT_BANK||
  (process.env.EOC_ASSESSMENT_BANK_PATH?readFileSync(process.env.EOC_ASSESSMENT_BANK_PATH,'utf8'):'');
export const assessments=json?JSON.parse(json):{};
