#!/usr/bin/env node
/**
 * Contractor import from the Jain Housing contractor workbook (.xlsx export of the Google Sheet).
 *
 *   node scripts/import-contractors.mjs <workbook.xlsx> --org <org uuid> [--out import.sql] [--report report.csv]
 *
 * What it does
 * - Reads every trade tab (skips INDEX and Backup tabs), finds the header row
 *   ("Sl no. | Description of work | Vendor Name | Contact Number ..."), and reads the rows under it.
 * - Normalises phone numbers to E.164 (+91...). Rows with no valid number are kept in the report, not imported.
 * - De-duplicates by phone across all tabs: one contractor per number, with every trade they appear under.
 * - Writes ONE SQL file that loads raw rows into contractor_import_rows (nothing is lost) and
 *   upserts contractors + contractor_trades. Run it in the Supabase SQL editor or with psql.
 * - Writes a CSV report of every source row and what happened to it.
 *
 * No secrets are needed: the SQL is reviewed and run by an admin.
 */
import ExcelJS from "exceljs";
import { writeFileSync } from "node:fs";

// Sheet tab (lower-cased, trimmed) -> platform trade code (see migrations 0003 and 0005).
export const TAB_TRADE = {
  "shoring": "shoring", "earth movers": "earth_movers", "excavation": "excavation", "pile": "piling",
  "pile chipping": "pile_chipping", "unskilled": "helpers", "shuttering": "shuttering", "barbender": "bar_bending",
  "barbender & shuttering": "barbender_shuttering", "waterproofing": "waterproofing", "texture": "texture",
  "conventional & mivan": "alu_formwork", "dewatering system": "dewatering", "demolition": "demolition",
  "mason team": "mason_team", "paver block": "paver_block", "paver blocks": "paver_block", "granite mason": "granite_marble",
  "woodpolishin": "wood_polish", "steel fitter": "steel_fitter", "carpenters": "carpentry", "scaffolding": "scaffolding",
  "pmc": "pmc", "painter": "painting", "gypsum": "gypsum", "mep": "mep", "all rounder": "all_rounder",
  "flooring": "flooring", "structural rectification": "structural_rectification", "plinth area": "plinth",
  "plumbing": "plumbing", "structural": "steel_structural", "tower crane": "tower_crane", "electrical": "electrical",
  "civil contractor": "civil_contractor", "pest control": "pest_control", "roofing": "roofing",
  "structural glazing": "structural_glazing", "false ceiling": "false_ceiling", "ro water": "ro_water",
  "interior contractor": "interior_contractor", "interior designer": "interior_designer",
  "container office": "container_office", "landscape": "landscape",
};
const SKIP_TABS = /^(index|backup\b)/i;

/** Returns every valid E.164 number found in a cell, plus the parts that could not be read. */
export function parsePhones(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return { phones: [], bad: [] };
  const phones = [], bad = [];
  for (const part of text.split(/[\/,;|&]|\bor\b/i)) {
    let d = part.replace(/\D/g, "");
    if (!d) continue;
    if (d.startsWith("0091")) d = d.slice(4);
    else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    // Indian numbers are 10 digits after the country code: mobiles start 6-9, landlines start with an STD code 2-8.
    if (d.length === 10 && /^[2-9]/.test(d)) phones.push("+91" + d);
    else bad.push(part.trim());
  }
  return { phones: [...new Set(phones)], bad };
}

function cellText(v) {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
  }
  return String(v);
}

/** Reads all trade tabs into flat source rows. */
export async function readWorkbook(path) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const rows = [], skippedTabs = [];
  for (const ws of wb.worksheets) {
    const tab = ws.name.trim();
    if (SKIP_TABS.test(tab)) continue;
    const trade = TAB_TRADE[tab.toLowerCase()];
    if (!trade) { skippedTabs.push(tab); continue; }
    let header = null;
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const vals = row.values.slice(1).map(cellText);
      if (!header) {
        const lower = vals.map((v) => v.trim().toLowerCase());
        if (lower.includes("vendor name") && lower.some((v) => v.startsWith("contact number"))) {
          header = Object.fromEntries(lower.map((h, i) => [h, i]));
        }
        return;
      }
      const get = (name) => { const i = header[name]; return i == null ? "" : (vals[i] ?? "").trim(); };
      const name = get("vendor name");
      const phone = get("contact number");
      if (!name && !phone) return;
      rows.push({
        tab, row: n, trade, name, phone,
        alt: get("alternate number"), remarks: [get("remarks"), get("email / remarks")].filter(Boolean).join(" · "),
        site: get("site assigned"), work: get("description of work"),
      });
    });
    if (!header) skippedTabs.push(tab + " (no header row)");
  }
  return { rows, skippedTabs };
}

/** De-duplicates source rows into contractors keyed by primary phone. */
export function buildContractors(rows) {
  const byPhone = new Map(), report = [];
  for (const r of rows) {
    const { phones, bad } = parsePhones([r.phone, r.alt].filter(Boolean).join(" / "));
    if (phones.length === 0) { report.push({ ...r, result: "invalid_phone", detail: bad.join(" | ") || "no number" }); continue; }
    // A row joins an existing contractor if ANY of its numbers is already known.
    const existing = phones.map((p) => byPhone.get(p)).find(Boolean);
    if (existing) {
      existing.trades.add(r.trade);
      phones.forEach((p) => { existing.phones.add(p); byPhone.set(p, existing); });
      existing.sources.push(r);
      report.push({ ...r, result: "merged", detail: existing.primary });
      continue;
    }
    const c = { primary: phones[0], name: r.name || "(no name)", phones: new Set(phones), trades: new Set([r.trade]), sources: [r], remarks: r.remarks };
    phones.forEach((p) => byPhone.set(p, c));
    report.push({ ...r, result: "inserted", detail: c.primary });
  }
  return { contractors: [...new Set(byPhone.values())], report };
}

const q = (s) => (s == null || s === "" ? "null" : "'" + String(s).replace(/'/g, "''") + "'");

export function toSql(orgId, batch, contractors, rows) {
  const out = [
    "-- Generated by scripts/import-contractors.mjs. Review, then run once as an admin (service role).",
    "begin;",
  ];
  // Raw rows first, so the original data is always kept.
  for (let i = 0; i < rows.length; i += 500) {
    out.push("insert into contractor_import_rows (org_id, batch_label, raw) values");
    out.push(rows.slice(i, i + 500).map((r) => `(${q(orgId)}, ${q(batch)}, ${q(JSON.stringify(r))}::jsonb)`).join(",\n") + ";");
  }
  for (const c of contractors) {
    const [primary, alt] = [c.primary, [...c.phones].find((p) => p !== c.primary)];
    const src = c.sources.map((s) => `${s.tab}#${s.row}`).join(", ").slice(0, 500);
    out.push(
      `with c as (insert into contractors (org_id, contact_name, phone_e164, alt_phone_e164, status, source, source_ref, notes)` +
      ` values (${q(orgId)}, ${q(c.name)}, ${q(primary)}, ${q(alt)}, 'new', 'client_sheet', ${q(src)}, ${q(c.remarks)})` +
      ` on conflict (org_id, phone_e164) where phone_e164 is not null do update set alt_phone_e164 = coalesce(contractors.alt_phone_e164, excluded.alt_phone_e164)` +
      ` returning id)` +
      ` insert into contractor_trades (contractor_id, trade_id, is_primary)` +
      ` select c.id, t.id, t.code = ${q([...c.trades][0])} from c, trades t where t.code in (${[...c.trades].map(q).join(", ")})` +
      ` on conflict do nothing;`,
    );
  }
  out.push("commit;");
  return out.join("\n");
}

function toCsv(report) {
  const cols = ["tab", "row", "name", "phone", "alt", "result", "detail"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [cols.join(","), ...report.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const file = args[0];
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const orgId = opt("--org");
  if (!file || !/^[0-9a-f-]{36}$/i.test(orgId ?? "")) {
    console.error("usage: node scripts/import-contractors.mjs <workbook.xlsx> --org <org uuid> [--out import.sql] [--report report.csv]");
    process.exit(1);
  }
  const batch = opt("--batch", "sheet-" + new Date().toISOString().slice(0, 10));
  const { rows, skippedTabs } = await readWorkbook(file);
  const { contractors, report } = buildContractors(rows);
  writeFileSync(opt("--out", "import.sql"), toSql(orgId, batch, contractors, rows));
  writeFileSync(opt("--report", "import-report.csv"), toCsv(report));
  const count = (k) => report.filter((r) => r.result === k).length;
  console.log(JSON.stringify({
    source_rows: rows.length, contractors: contractors.length,
    merged_duplicates: count("merged"), invalid_phone: count("invalid_phone"),
    multi_trade_contractors: contractors.filter((c) => c.trades.size > 1).length,
    skipped_tabs: skippedTabs,
  }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
