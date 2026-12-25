// A test reporter for scripts/node-test.mjs: Node's spec report and, in the same output, the lines of
// node-test-signals.mjs. One reporter does both because the runner has room for only one beside the JUnit
// one: see the header of node-test.mjs.
import { Readable } from "node:stream";
import { spec } from "node:test/reporters";
import signalReporter from "./node-test-signals.mjs";

// @implements_req SwRS-MDOKFSTUDIO-DELIV-048
export default async function* specWithSignalsReporter(events) {
  const report = spec();
  async function* withSignalLines() {
    for await (const event of events) {
      for await (const line of signalReporter([event])) report.push(line);
      yield event;
    }
  }
  // The end of the events ends the spec report, which then prints the failing tests.
  yield* Readable.from(withSignalLines()).pipe(report);
}
