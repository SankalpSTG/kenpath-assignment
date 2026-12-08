/**
 * Prints a sample document PNG to stdout, for testing uploads by hand:
 *   pnpm --filter api exec ts-node --transpile-only src/seed/render-cli.ts testReport '{"component":"ROTAVATOR_6FT_35_40"}' > tr.png
 */
import { renderSample, type SampleOptions } from "../samples/samples";

const [kind, json] = process.argv.slice(2);
renderSample(kind ?? "", JSON.parse(json ?? "{}") as SampleOptions)
  .then((png) => process.stdout.write(png))
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
