import { FEATURES } from "./features";

export const GROUPS = {
  dashboard: ["ダッシュボード", { stats: "概要・集計・直近の管理ログイン" }],
  analytics: ["分析", { analytics: "アクセス・エラー分析" }],
  users: ["ユーザー", { users: "一覧・検索", "user-ips": "IP履歴", "user-devices": "登録端末の詳細", posthog: "個人別アクセス履歴", "user-role": "Gatherロール変更", "user-badge": "公式バッジ変更", "account-ban": "アカウントBAN", "account-unban": "アカウントBAN解除" }],
  post: ["投稿", { post: "投稿アカウント・履歴", "POST post": "投稿作成", "post-limited": "限定投稿", "post-notify": "フォロワー通知", "DELETE post": "投稿削除" }],
  bans: ["BAN管理", { "ip-bans": "BAN一覧", "POST ip-bans": "IP BAN", "DELETE ip-bans": "個別BAN・管理ロック解除", "ban-preview": "一括BANの対象確認", "POST user-ban": "一括BAN実行", "ban-ip": "一括BANにIPを含める", "ban-device": "一括BANに端末を含める", "ban-cascade": "関連アカウントもBAN（端末BANの許可が必要）", "DELETE user-ban": "一括BAN解除" }],
  reports: ["報告・通報", { reports: "報告一覧", "report-resolved": "報告を対応済みにする", "report-dismissed": "報告を却下", "report-open": "報告を未対応に戻す", "user-reports": "通報一覧", "PATCH user-reports": "通報を対応済みにする" }],
  geo: ["アクセスマップ", { geo: "国・地域別アクセス" }],
  logs: ["アクセスログ", { axiom: "ログ閲覧（管理ログを含む）" }],
  ai: ["AIアシスタント", { "POST ai": "AIに質問", "POST ai/execute": "AIの操作提案を承認" }],
  images: ["アップロード画像", { images: "画像一覧" }],
  audit: ["管理ログ", { whoami: "自分の接続情報" }],
  status: ["機能ステータス", { "status-log": "ステータス閲覧", "POST status-log": "ステータス記録" }],
  settings: ["停止設定", { settings: "設定閲覧" }],
  permissions: ["管理サイト権限", { "management-permissions": "ユーザー別権限の閲覧", "PUT management-permissions": "ユーザー別権限の変更" }],
};

for (const [key, label] of [
  ["login", "ログイン"], ["register", "新規アカウント作成"],
  ["admin_login", "管理者ログイン"], ["server", "サーバー全体"],
  ...FEATURES.map(({ key, label }) => ["feature_" + key, label]),
]) {
  GROUPS.settings[1]["setting:" + (key.startsWith("feature_") ? key : key + "_enabled")] = label + "の停止・再開";
  GROUPS.settings[1]["setting:" + (key.startsWith("feature_") ? key : key + "_disabled") + "_message"] = label + "の停止メッセージ変更";
}

export const PERMISSION_KEYS = Object.values(GROUPS).flatMap(([, entries]) => Object.keys(entries));
export const PERMISSION_PREFIX = "management_permissions:";

export function banPermissions(body) {
  return [
    ...(body.withIp !== false ? ["ban-ip"] : []),
    ...((body.withDevice !== false || body.cascade !== false) ? ["ban-device"] : []),
    ...(body.cascade !== false ? ["ban-cascade"] : []),
  ];
}

const PAGE_PERMISSIONS = {
  dashboard: ["stats"], analytics: ["analytics"], users: ["users"], post: ["post"],
  bans: ["ip-bans", "POST ip-bans", "ban-preview", "POST user-ban", "DELETE user-ban"],
  reports: ["reports", "user-reports"], geo: ["geo"], logs: ["axiom"],
  ai: ["POST ai"], images: ["images"], audit: ["axiom"],
  status: ["status-log", "POST status-log"], settings: ["settings"],
};

export function canOpenPage(allows, page) {
  return PAGE_PERMISSIONS[page]?.some(allows) ?? false;
}
