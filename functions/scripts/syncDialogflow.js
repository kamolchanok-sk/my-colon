/* eslint-disable */
// ซิงก์ QA_ENTRIES (qaData.js) -> Dialogflow intents แล้วสั่ง train
// รันจากโฟลเดอร์ functions:  node scripts/syncDialogflow.js
const dialogflow = require("@google-cloud/dialogflow");
const { QA_ENTRIES } = require("../qaData");

const PROJECT_ID = "test-98110";
const LANG = "th";

async function main() {
  const intentsClient = new dialogflow.IntentsClient();
  const agentsClient = new dialogflow.AgentsClient();
  const parent = intentsClient.projectAgentPath(PROJECT_ID);

  const ids = QA_ENTRIES.map((e) => e.id);
  if (ids.some((id) => !id)) throw new Error("มี entry ที่ยังไม่มี id");
  if (new Set(ids).size !== ids.length) throw new Error("มี id ซ้ำกันใน qaData.js");

  const [existing] = await intentsClient.listIntents({ parent, languageCode: LANG });
  const byName = new Map(existing.map((i) => [i.displayName, i]));

  for (const entry of QA_ENTRIES) {
    const phrases = [...new Set(entry.questions.map((q) => q.trim()).filter(Boolean))];
    const trainingPhrases = phrases.map((q) => ({ type: "EXAMPLE", parts: [{ text: q }] }));
    const old = byName.get(entry.id);
    if (old) {
      await intentsClient.updateIntent({ intent: { ...old, trainingPhrases }, languageCode: LANG });
      console.log(`อัปเดต ${entry.id} (${phrases.length} ประโยค)`);
    } else {
      await intentsClient.createIntent({
        parent,
        intent: { displayName: entry.id, trainingPhrases },
        languageCode: LANG,
      });
      console.log(`สร้าง ${entry.id} (${phrases.length} ประโยค)`);
    }
  }

  console.log("กำลัง train agent...");
  const [op] = await agentsClient.trainAgent({ parent: agentsClient.projectPath(PROJECT_ID) });
  await op.promise();
  console.log("✅ เสร็จแล้ว");
}

main().catch((e) => { console.error(e); process.exit(1); });
