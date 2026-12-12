import * as gullible from "./gullible.js";
import * as headcount from "./headcount.js";
import * as latest from "./latest.js";
import * as provenance from "./provenance.js";

const modules = Object.entries({ gullible, latest, headcount, provenance });
export const judges = Object.freeze(Object.fromEntries(modules.map(([id, module]) => [id, module[id]])));
export const judgeInfo = Object.freeze(Object.fromEntries(modules.map(([id, module]) => [id, module.meta])));
