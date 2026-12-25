// A test reporter, which node-test-spec.mjs calls with each event of the run of scripts/node-test.mjs: when
// a signal ends the process of a test file, names the file and the signal, which the spec report leaves
// out ("test failed").
export default async function* signalReporter(events) {
  for await (const { type, data } of events) {
    const signal = type === "test:fail" ? data.details?.error?.signal : undefined;
    // @implements_req SwRS-MDOKFSTUDIO-DELIV-048
    if (signal) yield `node-test: ${data.name} was ended by the signal ${signal}\n`;
  }
}
