// Builds a small synthetic workbook shaped like the client sheet and checks the importer.
import ExcelJS from "exceljs";
import assert from "node:assert/strict";
import { parsePhones, readWorkbook, buildContractors, toSql } from "../scripts/import-contractors.mjs";
import { writeFileSync } from "node:fs";

assert.deepEqual(parsePhones("+91 97000 00001").phones, ["+919700000001"]);
assert.deepEqual(parsePhones("9700000002").phones, ["+919700000002"]);
assert.deepEqual(parsePhones("09700000003").phones, ["+919700000003"]);
assert.deepEqual(parsePhones("+91 821-6644359").phones, ["+918216644359"]);
assert.deepEqual(parsePhones("‎ 97000 00004").phones, ["+919700000004"]);
assert.deepEqual(parsePhones("97000 00005 / 97000 00006").phones, ["+919700000005", "+919700000006"]);
assert.equal(parsePhones("12345").phones.length, 0);
assert.equal(parsePhones("").phones.length, 0);

const wb = new ExcelJS.Workbook();
const tab = (name, rows) => {
  const ws = wb.addWorksheet(name);
  ws.addRow(["", String(rows.length), name]);
  ws.addRow(["Sl no.", "Description of work", "Vendor Name", "Contact Number", "Site Assigned", "Remarks", "Alternate Number"]);
  rows.forEach((r, i) => ws.addRow([String(i + 1), name, ...r]));
};
wb.addWorksheet("INDEX").addRow(["SN", "Trade Category", "Count"]);
tab("Shuttering", [["A Centering", "+91 97000 00001", "", "busy"], ["B Works", "9700000002"], ["Bad Number Co", "12345"]]);
tab("barbender ", [["A Centering (Mr. A)", "09700000001"], ["C Steel", "+91 97000 00007", "", "", "97000 00008"]]);
tab("Mystery Tab", [["X", "9700000009"]]);
const path = "/tmp/import_test.xlsx";
await wb.xlsx.writeFile(path);

const { rows, skippedTabs } = await readWorkbook(path);
assert.equal(rows.length, 5);
assert.deepEqual(skippedTabs, ["Mystery Tab"]);
const { contractors, report } = buildContractors(rows);
assert.equal(contractors.length, 3, "A merged across tabs, bad number dropped");
const a = contractors.find((c) => c.primary === "+919700000001");
assert.deepEqual([...a.trades].sort(), ["bar_bending", "shuttering"]);
assert.equal(report.filter((r) => r.result === "invalid_phone").length, 1);
writeFileSync("/tmp/import_test.sql", toSql("00000000-0000-0000-0000-0000000000a1", "test", contractors, rows));
console.log("import tests passed");
