// ATC over abaplint (backs the ADT routes of ZCL_OSD_ADT_ATC).
//
// A4H's ATC runs the system's check variant: SLIN, the code inspector, and
// the cloud readiness checks. Here the checks are this tree's own abaplint
// rules (abaplint.jsonc): the same registry a CHECK uses, read rule by
// rule, so a finding names its rule and keeps the rule's severity. An Error
// is priority 1, a Warning 2, an Info 3, which is how A4H numbers them.
//
// What the host answers (store command ATC): per object, its package and
// its findings, each with the rule's key and short description, the
// message, and where it is. The routes turn that into A4H's documents.
import {TYPES} from "./osd-store-types.mjs";

const PRIORITY = {Error: 1, Warning: 2, Info: 3};
const CLASS_INCLUDES = {"locals_def": "definitions", "locals_imp": "implementations", "macros": "macros", "testclasses": "testclasses"};

const uriOf = (type, name) => TYPES[type]?.adt === undefined ? undefined
  : `/sap/bc/adt/${TYPES[type].adt}/${encodeURIComponent(String(name).toLowerCase())}`;

// where a finding is: the source (a class include by its file) and the line.
// A4H gives the line alone (start=7, inside the method); so does this, in
// the whole source, because a column is 0-based in ADT and 1-based here
function locationOf(type, name, file, line) {
  const base = uriOf(type, name) ?? "";
  const include = /\.clas\.([a-z_]+)\.abap$/.exec(file ?? "")?.[1];
  const part = include !== undefined && CLASS_INCLUDES[include] !== undefined ? `/includes/${CLASS_INCLUDES[include]}` : "/source/main";
  return `${base}${part}#start=${line}`;
}

export function atcFindings(store, objects) {
  const registry = store.registry();
  return objects.map(({type, name}) => {
    const upper = String(name).toUpperCase();
    const entry = store.find(type, upper);
    const object = registry.getObject(type, upper);
    if (entry === undefined || object === undefined) return {type, name: upper, found: false, findings: []};
    const rules = new Map(registry.getConfig().getEnabledRules().map((rule) => [rule.getMetadata().key, rule.getMetadata()]));
    const findings = registry.findIssuesObject(object).map((issue) => {
      const meta = rules.get(issue.getKey());
      const line = issue.getStart().getRow();
      const column = issue.getStart().getCol();
      return {
        rule: issue.getKey(),
        title: meta?.title ?? issue.getKey(),
        priority: PRIORITY[issue.getSeverity()] ?? 2,
        message: issue.getMessage(),
        line, column,
        location: locationOf(type, upper, issue.getFilename(), line),
      };
    });
    findings.sort((a, b) => a.priority - b.priority || a.location.localeCompare(b.location, "en", {numeric: true}));
    return {type, name: upper, found: true, package: entry.package ?? "", findings};
  });
}
