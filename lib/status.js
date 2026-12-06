import { axiomQuery } from "./axiom";
import { FEATURE, readSettings } from "./settings";

export const STATUSES = ["停止", "復旧", "不具合", "調査中", "メンテナンス"];

export function configuredStatus(settings) {
  return Object.entries(FEATURE).map(([key, feature]) => ({
    key,
    feature,
    status: settings[key] === false || settings.server_enabled === false ? "停止" : "稼働中",
  }));
}

export async function loadStatus(days = 90, settingsPromise = readSettings()) {
  const ds = (process.env.AXIOM_DATASET || "chanpro").replace(/[^\w-]/g, "");
  const [settings, history] = await Promise.all([settingsPromise,
    axiomQuery(`['${ds}'] | where _time > ago(${Math.max(1, Math.min(365, days))}d) | where tostring(column_ifexists("type", "")) == "feature_status" | sort by _time desc | take 300`)
      .then((events) => ({ events })).catch(() => ({ events: [], historyError: "Axiomからステータス履歴を取得できませんでした" })),
  ]);
  const { events, historyError } = history;
  const seen = new Set(), current = [];
  for (const e of events) { if (e.feature && !seen.has(e.feature)) { seen.add(e.feature); current.push(e); } } // 新しい順なので最初が最新
  return { events, current, configured: configuredStatus(settings), historyError };
}
