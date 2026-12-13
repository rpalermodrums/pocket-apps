/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();
const fileSelect = document.getElementById("file-select");
const checkBtn = document.getElementById("check-btn");
const player = document.getElementById("player");
const output = document.getElementById("output");
const errorBox = document.getElementById("error");

async function loadFiles() {
  const listing = await clasp.listFiles({ kind: "audio", maxDepth: 3 });
  fileSelect.replaceChildren();
  const entries = listing.entries || [];
  if (entries.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Add a .wav or .flac recording to your workspace";
    fileSelect.append(opt);
    checkBtn.disabled = true;
    return;
  }
  for (const item of entries) {
    const opt = document.createElement("option");
    opt.value = item.path;
    opt.textContent = item.path;
    fileSelect.append(opt);
  }
  checkBtn.disabled = false;
}

checkBtn.addEventListener("click", async () => {
  errorBox.hidden = true;
  const path = fileSelect.value;
  if (!path) return;
  try {
    const receipt = await clasp.call("identify_audio", { path });
    output.hidden = false;
    output.textContent = JSON.stringify(receipt, null, 2);
    player.src = clasp.mediaUrl(path);
    player.hidden = false;
  } catch (err) {
    errorBox.hidden = false;
    errorBox.textContent = err.hint ? `${err.message} — ${err.hint}` : err.message;
  }
});

loadFiles().catch((err) => {
  errorBox.hidden = false;
  errorBox.textContent = err.message;
});
