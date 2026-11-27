// Shared color-code logic for contact cards (outline + call button background).
// Outline:  Red=Lost/Not Interested, Black=Not a Good Fit, Amber=Comm Error, Blue=in a pipeline.
// Call btn:  Red=Bad#/CommErr/NGF/NI/Lost, Blue=in pipeline (not lost), Green=standard.

const OUTLINE_HEX = { red: "#EF4444", black: "#000000", amber: "#F59E0B", blue: "#38BDF8", green: "#22C55E" };
const CALL_HEX = { green: "#16a34a", red: "#EF4444", blue: "#38BDF8" };

// demoState ("upcoming" | "passed") always wins the outline: green while a
// demo is ahead, red once it has passed.
export function getContactCardColors({ contact, opportunities = [], demoState = null }) {
  const tags = contact?.tags || [];
  const hasLostOpp = (opportunities || []).some(o => o.status === "lost" || (o.pipeline_stage || "").toLowerCase() === "lost");
  const hasOpp = (opportunities || []).length > 0;
  const notInterested = tags.includes("Not Interested");
  const notGoodFit = tags.includes("Not a Good Fit");
  const commError = tags.includes("Comm Error") || tags.includes("Bad #");
  const lost = hasLostOpp || notInterested;
  const inPipeline = hasOpp && !hasLostOpp;

  // Outline — priority: red (lost/NI) > black (NGF) > amber (commError) > blue (pipeline) > none
  let outline = null;
  if (lost) outline = "red";
  else if (notGoodFit) outline = "black";
  else if (commError) outline = "amber";
  else if (inPipeline) outline = "blue";
  if (demoState === "upcoming") outline = "green";
  else if (demoState === "passed") outline = "red";
  const outlineStyle = outline ? { borderColor: OUTLINE_HEX[outline], borderWidth: "2px", borderStyle: "solid" } : null;

  // Call button — red covers any bad/lost state, blue for active pipeline, else green
  let callBtn = "green";
  if (lost || notGoodFit || commError) callBtn = "red";
  else if (inPipeline) callBtn = "blue";

  return { outline, outlineStyle, callBtn, callHex: CALL_HEX[callBtn] };
}